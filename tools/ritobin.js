// 256차: 원작 .bin(PROP) 해독기 - CommunityDragon .bin.json과 같은 모양의 JSON을 만든다.
// CommunityDragon에 올라오지 않은 원작 정의(에픽 몬스터의 *_Multi_Skins_*.bin 등, Riot CDN WAD에서 tools/riot_cdn.js로 꺼냄)를
// 기존 도구(tools/extract_lol_vfx.py 등)가 그대로 읽게 한다.
// 이름: CommunityDragon/Data hashes.binfields·bintypes·binentries·binhashes.txt(FNV-1a 32 소문자 해시 → 이름). 모르는 해시는 "{xxxxxxxx}".
// 사용법: node tools/ritobin.js <해시 폴더> <입력.bin> <출력.json>
const fs = require('fs'), path = require('path');

function fnv1a(s) { let h = 0x811c9dc5; s = s.toLowerCase(); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h >>> 0; }
const hex8 = (h) => h.toString(16).padStart(8, '0');

function loadHashes(dir) {
  const read = (f) => { const m = new Map(); const p = path.join(dir, f); if (!fs.existsSync(p)) return m; for (const line of fs.readFileSync(p, 'utf8').split('\n')) { const i = line.indexOf(' '); if (i > 0) m.set(parseInt(line.slice(0, i), 16) >>> 0, line.slice(i + 1).trim()); } return m; };
  return { fields: read('hashes.binfields.txt'), types: read('hashes.bintypes.txt'), entries: read('hashes.binentries.txt'), hashes: read('hashes.binhashes.txt') };
}

function parseBin(buf, H) {
  let o = 0;
  const u8 = () => buf[o++], u16 = () => { const v = buf.readUInt16LE(o); o += 2; return v; }, u32 = () => { const v = buf.readUInt32LE(o); o += 4; return v; };
  const f32 = () => { const v = buf.readFloatLE(o); o += 4; return v; };
  const str = () => { const n = u16(); const s = buf.toString('utf8', o, o + n); o += n; return s; };
  const name = (m, h) => m.get(h) || ('{' + hex8(h) + '}');
  const hashName = (h) => H.hashes.get(h) || H.entries.get(h) || ('{' + hex8(h) + '}');
  let magic = buf.toString('latin1', 0, 4); o = 4;
  if (magic === 'PTCH') { o += 8; magic = buf.toString('latin1', o, o + 4); o += 4; }
  if (magic !== 'PROP') throw new Error('PROP 아님: ' + magic);
  const version = u32();
  const linked = [];
  if (version >= 2) { const n = u32(); for (let i = 0; i < n; i++) linked.push(str()); }
  const count = u32(); const types = []; for (let i = 0; i < count; i++) types.push(u32());
  const R = (t) => {
    switch (t) {
      case 0: return null;
      case 1: return !!u8();
      case 0x87: return u8(); // 깃발(BitBool) - CommunityDragon JSON처럼 0/1
      case 2: { const v = buf.readInt8(o); o += 1; return v; }
      case 3: return u8();
      case 4: { const v = buf.readInt16LE(o); o += 2; return v; }
      case 5: return u16();
      case 6: { const v = buf.readInt32LE(o); o += 4; return v; }
      case 7: return u32();
      case 8: { const v = buf.readBigInt64LE(o); o += 8; return Number(v); }
      case 9: { const v = buf.readBigUInt64LE(o); o += 8; return Number(v); }
      case 10: return f32();
      case 11: return [f32(), f32()];
      case 12: return [f32(), f32(), f32()];
      case 13: return [f32(), f32(), f32(), f32()];
      case 14: { const m = []; for (let r = 0; r < 4; r++) m.push([f32(), f32(), f32(), f32()]); return m; }
      case 15: return [u8(), u8(), u8(), u8()];
      case 16: return str();
      case 17: return hashName(u32());
      case 18: { const v = buf.readBigUInt64LE(o); o += 8; return '{' + v.toString(16).padStart(16, '0') + '}'; }
      case 0x80: case 0x81: { const vt = u8(); u32(); const n = u32(); const a = []; for (let i = 0; i < n; i++) a.push(R(vt)); return a; }
      case 0x82: case 0x83: { const th = u32(); if (!th) return null; u32(); return fields(th); }
      case 0x84: return hashName(u32());
      case 0x85: { const vt = u8(); const n = u8(); return n ? R(vt) : null; }
      case 0x86: { const kt = u8(), vt = u8(); u32(); const n = u32(); const m = {}; for (let i = 0; i < n; i++) { const k = R(kt); m[typeof k === 'object' ? JSON.stringify(k) : String(k)] = R(vt); } return m; }
      default: throw new Error('모르는 형식 ' + t + ' @' + o);
    }
  };
  // 옛 형식 번호(0x12 이후가 컨테이너)를 새 번호로 바꾸지 않는다 - 지금 패치 파일은 새 번호(0x80~)다.
  function fields(typeHash) {
    const obj = {}; const n = u16();
    for (let i = 0; i < n; i++) { const fh = u32(), ft = u8(); obj[name(H.fields, fh)] = R(ft); }
    obj.__type = name(H.types, typeHash);
    return obj;
  }
  const out = {};
  for (let i = 0; i < count; i++) {
    const len = u32(), start = o; const key = u32();
    const e = fields(types[i]);
    out[name(H.entries, key)] = e;
    o = start + len;
  }
  out.__linked = linked;
  return out;
}

module.exports = { parseBin, loadHashes, fnv1a };
if (require.main === module) {
  const [dir, inp, outp] = process.argv.slice(2);
  if (!outp) { console.error('사용법: node tools/ritobin.js <해시 폴더> <입력.bin> <출력.json>'); process.exit(1); }
  const H = loadHashes(dir); const j = parseBin(fs.readFileSync(inp), H);
  fs.writeFileSync(outp, JSON.stringify(j));
  const types = {}; for (const v of Object.values(j)) if (v && v.__type) types[v.__type] = (types[v.__type] || 0) + 1;
  console.log(outp, types);
}
