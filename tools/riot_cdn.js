// 251차: Riot 공식 패치 서버(CDN)에서 게임 파일 하나를 통째로 받지 않고, 필요한 WAD 항목만 꺼낸다.
// - sieve.services.riotcdn.net: 지금 배포 중인 게임 본편(lol-standalone-client-content) manifest 주소
// - lol.secure.dyn.riotcdn.net: RMAN manifest(파일 → 조각 목록)
// - lol.dyn.riotcdn.net: 조각 묶음(.bundle) - HTTP Range로 필요한 조각만 받는다
// WAD 경로 해시 = xxHash64(소문자 경로, seed 0). 압축 해제는 Node 내장 zstd(zlib.zstdDecompressSync).
const zlib = require('zlib');
const https = require('https');

function get(url, range, tries = 4) {
  return new Promise((resolve, reject) => {
    const headers = { 'User-Agent': 'lol-test-tools' };
    if (range) headers.Range = `bytes=${range[0]}-${range[1] - 1}`;
    https.get(url, { headers }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return resolve(get(res.headers.location, range, tries)); }
      if (res.statusCode !== 200 && res.statusCode !== 206) { res.resume(); return reject(new Error(res.statusCode + ' ' + url)); }
      const bufs = []; res.on('data', (d) => bufs.push(d)); res.on('end', () => resolve(Buffer.concat(bufs))); res.on('error', reject);
    }).on('error', (e) => (tries > 1 ? setTimeout(() => get(url, range, tries - 1).then(resolve, reject), 1500) : reject(e)));
  });
}

// zstd 프레임 여러 개가 이어진 버퍼(RMAN 본문 등) - Node 내장 해제는 첫 프레임만 풀어서, 프레임 시작(28 b5 2f fd)마다 나눠 푼다.
const ZSTD_MAGIC = Buffer.from('28b52ffd', 'hex');
function zstdAll(buf) {
  const starts = []; let p = 0; while ((p = buf.indexOf(ZSTD_MAGIC, p)) >= 0) { starts.push(p); p += 4; }
  if (!starts.length || starts[0] !== 0) return zlib.zstdDecompressSync(buf);
  const out = []; let i = 0;
  while (i < starts.length) {
    let j = i + 1, ok = null;
    for (; j <= starts.length; j++) { // 압축 데이터 안에 우연히 같은 바이트가 있으면 다음 시작까지 넓혀 본다
      try { ok = zlib.zstdDecompressSync(buf.subarray(starts[i], j < starts.length ? starts[j] : buf.length)); break; } catch (e) { /* 다음 후보 */ }
    }
    if (!ok) throw new Error('zstd 해제 실패');
    out.push(ok); i = j;
  }
  return Buffer.concat(out);
}

// ---- xxHash64 (BigInt) ----
const M64 = (1n << 64n) - 1n;
const P1 = 11400714785074694791n, P2 = 14029467366897019727n, P3 = 1609587929392839161n, P4 = 9650029242287828579n, P5 = 2870177450012600261n;
const rotl = (x, r) => ((x << BigInt(r)) | (x >> BigInt(64 - r))) & M64;
const round = (acc, v) => (rotl((acc + v * P2) & M64, 31) * P1) & M64;
const merge = (acc, v) => (((acc ^ round(0n, v)) * P1 + P4) & M64);
function xxh64(buf, seed = 0n) {
  let p = 0; const n = buf.length; let h;
  const u64 = (i) => buf.readBigUInt64LE(i), u32 = (i) => BigInt(buf.readUInt32LE(i));
  if (n >= 32) {
    let v1 = (seed + P1 + P2) & M64, v2 = (seed + P2) & M64, v3 = seed, v4 = (seed - P1) & M64;
    for (; p + 32 <= n; p += 32) { v1 = round(v1, u64(p)); v2 = round(v2, u64(p + 8)); v3 = round(v3, u64(p + 16)); v4 = round(v4, u64(p + 24)); }
    h = (rotl(v1, 1) + rotl(v2, 7) + rotl(v3, 12) + rotl(v4, 18)) & M64;
    h = merge(h, v1); h = merge(h, v2); h = merge(h, v3); h = merge(h, v4);
  } else h = (seed + P5) & M64;
  h = (h + BigInt(n)) & M64;
  for (; p + 8 <= n; p += 8) { h ^= round(0n, u64(p)); h = (rotl(h, 27) * P1 + P4) & M64; }
  if (p + 4 <= n) { h ^= (u32(p) * P1) & M64; h = (rotl(h, 23) * P2 + P3) & M64; p += 4; }
  for (; p < n; p++) { h ^= (BigInt(buf[p]) * P5) & M64; h = (rotl(h, 11) * P1) & M64; }
  h ^= h >> 33n; h = (h * P2) & M64; h ^= h >> 29n; h = (h * P3) & M64; h ^= h >> 32n;
  return h;
}
const wadHash = (path) => xxh64(Buffer.from(path.toLowerCase(), 'utf8'));

// ---- flatbuffer 읽기(RMAN 본문) ----
function fbTable(b, pos) {
  const vt = pos - b.readInt32LE(pos), vlen = b.readUInt16LE(vt);
  const off = (i) => (4 + i * 2 < vlen ? b.readUInt16LE(vt + 4 + i * 2) : 0);
  const at = (i) => { const o = off(i); return o ? pos + o : 0; };
  return {
    u8: (i, d = 0) => (at(i) ? b.readUInt8(at(i)) : d),
    u32: (i, d = 0) => (at(i) ? b.readUInt32LE(at(i)) : d),
    u64: (i, d = 0n) => (at(i) ? b.readBigUInt64LE(at(i)) : d),
    str: (i) => { const a = at(i); if (!a) return ''; const s = a + b.readUInt32LE(a); return b.toString('utf8', s + 4, s + 4 + b.readUInt32LE(s)); },
    vec: (i) => { const a = at(i); if (!a) return { n: 0, base: 0 }; const s = a + b.readUInt32LE(a); return { n: b.readUInt32LE(s), base: s + 4 }; },
    tables: (i) => { const v = fbTableVec(b, at(i)); return v; },
  };
}
function fbTableVec(b, a) {
  if (!a) return [];
  const s = a + b.readUInt32LE(a), n = b.readUInt32LE(s), out = [];
  for (let k = 0; k < n; k++) { const e = s + 4 + k * 4; out.push(fbTable(b, e + b.readUInt32LE(e))); }
  return out;
}
function parseManifest(raw) {
  if (raw.toString('latin1', 0, 4) !== 'RMAN') throw new Error('RMAN 아님');
  const offset = raw.readUInt32LE(8), length = raw.readUInt32LE(12);
  const body = zstdAll(raw.subarray(offset, offset + length));
  const root = fbTable(body, body.readUInt32LE(0));
  const chunks = new Map(); // chunkId -> {bundle, off, csize, usize}
  for (const bt of root.tables(0)) {
    const bid = bt.u64(0); let off = 0;
    for (const ct of bt.tables(1)) {
      const cid = ct.u64(0), cs = ct.u32(1), us = ct.u32(2);
      chunks.set(cid, { bundle: bid, off, csize: cs, usize: us }); off += cs;
    }
  }
  const dirs = new Map();
  for (const dt of root.tables(3)) dirs.set(dt.u64(0), { name: dt.str(2), parent: dt.u64(1) });
  const dirPath = (id) => { const parts = []; let d = dirs.get(id); let guard = 0; while (d && guard++ < 64) { if (d.name) parts.unshift(d.name); d = dirs.get(d.parent); } return parts.join('/'); };
  const files = [];
  for (const ft of root.tables(2)) {
    const v = ft.vec(7), ids = [];
    for (let k = 0; k < v.n; k++) ids.push(body.readBigUInt64LE(v.base + k * 8));
    const dir = dirPath(ft.u64(1)), name = ft.str(3);
    files.push({ path: dir ? dir + '/' + name : name, size: ft.u32(2), chunkIds: ids });
  }
  return { chunks, files };
}

const BUNDLE_URL = (id) => `https://lol.dyn.riotcdn.net/channels/public/bundles/${id.toString(16).toUpperCase().padStart(16, '0')}.bundle`;
// 파일 안의 [start, end) 범위만 받는다(필요한 조각만 Range 요청).
async function readFileRange(man, file, start, end) {
  const out = []; let pos = 0;
  for (const cid of file.chunkIds) {
    const c = man.chunks.get(cid); const cStart = pos, cEnd = pos + c.usize; pos = cEnd;
    if (cEnd <= start || cStart >= end) continue;
    const comp = await get(BUNDLE_URL(c.bundle), [c.off, c.off + c.csize]);
    const data = zlib.zstdDecompressSync(comp);
    out.push(data.subarray(Math.max(0, start - cStart), Math.min(c.usize, end - cStart)));
  }
  return Buffer.concat(out);
}

async function latestGameManifestUrl() {
  const j = JSON.parse((await get('https://sieve.services.riotcdn.net/api/v1/products/lol/version-sets/NA1?q%5Bplatform%5D=windows&q%5Bpublished%5D=true')).toString('utf8'));
  const r = j.releases.find((x) => (x.release.labels['riot:artifact_type_id'] || {}).values?.includes('lol-standalone-client-content'));
  return { url: r.download.url, version: (r.release.labels['riot:artifact_version_id'] || {}).values?.[0] || '' };
}

// WAD v3 목차를 읽고 경로들의 항목을 꺼낸다.
async function extractFromWad(man, wadFile, paths) {
  const head = await readFileRange(man, wadFile, 0, 272);
  if (head.toString('latin1', 0, 2) !== 'RW') throw new Error('WAD 아님');
  const major = head[2]; if (major !== 3) throw new Error('WAD 버전 ' + major);
  const count = head.readUInt32LE(268);
  const toc = await readFileRange(man, wadFile, 272, 272 + count * 32);
  const want = new Map(paths.map((p) => [wadHash(p), p]));
  const out = {};
  for (let i = 0; i < count; i++) {
    const e = 272 + i * 32 - 272, h = toc.readBigUInt64LE(e);
    if (!want.has(h)) continue;
    const off = toc.readUInt32LE(e + 8), csize = toc.readUInt32LE(e + 12), size = toc.readUInt32LE(e + 16), type = toc[e + 20] & 15;
    const raw = await readFileRange(man, wadFile, off, off + csize);
    let data;
    if (type === 0) data = raw; else if (type === 1) data = zlib.gunzipSync(raw);
    else if (type === 3 || type === 4) data = zstdAll(raw); // 4 = 여러 조각 zstd
    else throw new Error('WAD 압축 종류 ' + type);
    if (data.length !== size) console.warn('크기 다름', want.get(h), data.length, size);
    out[want.get(h)] = data;
  }
  return out;
}

module.exports = { zstdAll, get, xxh64, wadHash, parseManifest, readFileRange, latestGameManifestUrl, extractFromWad };
