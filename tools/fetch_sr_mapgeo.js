// 251차: 소환사의 협곡 원작 지형 메시(바닥·벽·절벽·맵 바깥 배경)를 웹용으로 변환한다.
// 원작 파츠
//   - 메시: Riot 공식 패치 서버의 게임 본편 Map11.wad.client 안 data/maps/mapgeometry/map11/base.mapgeo(버전 15)
//     (CommunityDragon에는 .mapgeo가 없다. tools/riot_cdn.js가 manifest에서 필요한 조각만 받아 WAD 항목 하나를 꺼낸다)
//   - 재질 → 텍스처: CommunityDragon game/data/maps/mapgeometry/map11/base.materials.bin.json
//   - 텍스처: CommunityDragon assets/maps/kitpieces/... .png(원작 .tex와 같은 그림)
// 고른 것: 기본 협곡 레이어(layer 비트 0)의 모델. 원소 협곡 변형(다른 레이어)·수풀 풀(VertexDeform)·행사 소품(srs/worlds)은 뺐다.
// 게임 판정은 평평한 바닥(높이 0)이라, 원작 바닥 메시 높이(강 약 -100, 라인 약 +50)를 높이 격자로 만들어 모든 꼭짓점에서 뺀다
//   → 바닥은 0이 되고 벽·절벽은 제자리 바닥에서 원작 높이 그대로 선다.
// 출력: assets/maps/summoners_rift/geo/sr_geo.bin + 텍스처 .webp (형식은 아래 writeGeo 설명)
// 사용법: NODE_USE_ENV_PROXY=1 node tools/fetch_sr_mapgeo.js [캐시 폴더] [텍스처 최대 px=1024]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const cdn = require('./riot_cdn.js');
const { parseMapgeo } = require('./mapgeo_parse.js');

const CACHE = process.argv[2] || '/tmp/sr_mapgeo_cache';
const TEX_MAX = +(process.argv[3] || 1024);
const OUT = path.join(__dirname, '..', 'assets/maps/summoners_rift/geo');
const CDRAGON = 'https://raw.communitydragon.org/latest/game/';
const MAPGEO_PATH = 'data/maps/mapgeometry/map11/base.mapgeo';

async function cached(name, fn) {
  const f = path.join(CACHE, name);
  if (fs.existsSync(f)) return fs.readFileSync(f);
  const b = await fn(); fs.mkdirSync(CACHE, { recursive: true }); fs.writeFileSync(f, b); return b;
}

function diffuseOf(mat) {
  const sv = (mat && mat.samplerValues) || [];
  const s = sv.find((x) => /diffuse/i.test(x.TextureName || '')) || sv[0];
  return s && s.texturePath ? s.texturePath.toLowerCase() : null;
}
function shaderOf(mat) { return (((mat || {}).techniques || [])[0] || {}).passes?.[0]?.shader || ''; }

// 원작 바닥 메시로 높이 격자(25 LoL)를 만든다. 바닥이 없는 칸(벽 밑)은 이웃 값으로 채운다.
function groundHeightField(tris) {
  const CELL = 25, MIN = -1000, N = Math.ceil(17000 / CELL);
  const top = new Float32Array(N * N).fill(-1e9), cnt = new Uint16Array(N * N); // 칸마다 가장 높은 바닥면(가장자리가 땅속으로 내려가는 치마 부분은 무시)
  for (const [a, b, c] of tris) {
    const x0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - MIN) / CELL)), x1 = Math.min(N - 1, Math.ceil((Math.max(a[0], b[0], c[0]) - MIN) / CELL));
    const z0 = Math.max(0, Math.floor((Math.min(a[2], b[2], c[2]) - MIN) / CELL)), z1 = Math.min(N - 1, Math.ceil((Math.max(a[2], b[2], c[2]) - MIN) / CELL));
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-6) continue;
    { // 가파른 면(바닥 가장자리가 땅속으로 내려가는 치마)은 높이 격자에 넣지 않는다
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.abs(ny) < 0.5 * Math.hypot(nx, ny, nz)) continue;
    }
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const px = MIN + gx * CELL, pz = MIN + gz * CELL;
      const l1 = ((b[2] - c[2]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[2])) / d, l2 = ((c[2] - a[2]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[2])) / d, l3 = 1 - l1 - l2;
      if (l1 < -0.02 || l2 < -0.02 || l3 < -0.02) continue;
      const k = gz * N + gx; top[k] = Math.max(top[k], l1 * a[1] + l2 * b[1] + l3 * c[1]); cnt[k]++;
    }
  }
  let h = new Float32Array(N * N), known = new Uint8Array(N * N);
  for (let k = 0; k < N * N; k++) if (cnt[k]) { h[k] = top[k]; known[k] = 1; }
  // 빈칸 채우기: 아는 이웃 평균으로 번져 나간다
  for (let it = 0; it < 400; it++) {
    let changed = 0; const nh = h.slice(), nk = known.slice();
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      const k = z * N + x; if (known[k]) continue;
      let s = 0, c = 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = x + dx, zz = z + dz; if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; const kk = zz * N + xx; if (known[kk]) { s += h[kk]; c++; } }
      if (c) { nh[k] = s / c; nk[k] = 1; changed++; }
    }
    h = nh; known = nk; if (!changed) break;
  }
  return (x, z) => {
    const fx = (x - MIN) / CELL, fz = (z - MIN) / CELL, x0 = Math.max(0, Math.min(N - 2, Math.floor(fx))), z0 = Math.max(0, Math.min(N - 2, Math.floor(fz)));
    const tx = Math.max(0, Math.min(1, fx - x0)), tz = Math.max(0, Math.min(1, fz - z0));
    const v = (xx, zz) => h[zz * N + xx];
    return (v(x0, z0) * (1 - tx) + v(x0 + 1, z0) * tx) * (1 - tz) + (v(x0, z0 + 1) * (1 - tx) + v(x0 + 1, z0 + 1) * tx) * tz;
  };
}

// sr_geo.bin: 'SRG2', u32 JSON 길이, JSON(UTF-8, 4바이트 맞춤), 그 뒤 묶음마다 [positions u16 xyz][uv u16][indices u16|u32] (각 4바이트 맞춤)
//   JSON = { groups: [{ tex, alpha, ground, nv, ni, pMin, pStep, uMin, uStep, idx32, posOff, uvOff, idxOff }] }
//   값 = min + q * step (q: 0..65535). 위치 정밀도는 묶음 크기/65535(가장 큰 묶음도 0.3 LoL 이하).
function quant(vals, dim) {
  const min = [], step = [];
  for (let d = 0; d < dim; d++) { let lo = Infinity, hi = -Infinity; for (let i = d; i < vals.length; i += dim) { lo = Math.min(lo, vals[i]); hi = Math.max(hi, vals[i]); } if (!isFinite(lo)) { lo = 0; hi = 0; } min.push(lo); step.push((hi - lo) / 65535 || 1); }
  const q = new Uint16Array(vals.length); for (let i = 0; i < vals.length; i++) { const d = i % dim; q[i] = Math.max(0, Math.min(65535, Math.round((vals[i] - min[d]) / step[d]))); }
  return { q, min, step };
}
const pad4 = (b) => (b.length % 4 ? Buffer.concat([b, Buffer.alloc(4 - (b.length % 4))]) : b);
function writeGeo(groups, file) {
  const parts = []; let off = 0; const meta = [];
  for (const g of groups) {
    const P = quant(g.pos, 3), U = quant(g.uv, 2), nv = g.pos.length / 3, idx32 = nv > 65535;
    const pos = pad4(Buffer.from(P.q.buffer)), uv = pad4(Buffer.from(U.q.buffer)), idx = pad4(Buffer.from((idx32 ? new Uint32Array(g.idx) : new Uint16Array(g.idx)).buffer));
    meta.push({ tex: g.tex, alpha: g.alpha, ground: g.ground, brush: !!g.brush, nv, ni: g.idx.length, pMin: P.min, pStep: P.step, uMin: U.min, uStep: U.step, idx32, posOff: off, uvOff: off + pos.length, idxOff: off + pos.length + uv.length });
    parts.push(pos, uv, idx); off += pos.length + uv.length + idx.length;
  }
  let js = Buffer.from(JSON.stringify({ groups: meta }), 'utf8'); const pad = (4 - (js.length % 4)) % 4; js = Buffer.concat([js, Buffer.alloc(pad, 32)]);
  const head = Buffer.alloc(8); head.write('SRG2', 0, 'latin1'); head.writeUInt32LE(js.length, 4);
  fs.writeFileSync(file, Buffer.concat([head, js, ...parts]));
}

(async () => {
  const mapgeo = await cached('base.mapgeo', async () => {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((f) => f.path === 'DATA/FINAL/Maps/Shipping/Map11.wad.client');
    const out = await cdn.extractFromWad(man, wad, [MAPGEO_PATH]);
    return out[MAPGEO_PATH];
  });
  const mats = JSON.parse((await cached('base.materials.bin.json', () => cdn.get(CDRAGON + 'data/maps/mapgeometry/map11/base.materials.bin.json'))).toString('utf8'));
  const geo = parseMapgeo(mapgeo);
  console.log('mapgeo 버전', geo.version, '모델', geo.models.length);

  // 1) 고를 모델·서브메시
  const picks = [];
  for (const m of geo.models) {
    if (!(m.layer & 1)) continue; // 기본 협곡 레이어
    const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; const M = m.matrix;
    const identity = M.every((v, i) => Math.abs(v - I[i]) < 1e-5);
    for (const s of m.submeshes) {
      const mat = mats[s.name]; const tex = diffuseOf(mat), sh = shaderOf(mat);
      if (!tex || /\/srs\//.test(tex)) continue;
      const brush = /vertexdeform/i.test(sh); // 풀(원작 VertexDeform 셰이더: 바람 흔들림 + 풀 색 지도)
      picks.push({ m, s, tex, alpha: brush || /alphatest|alpha/i.test(sh) || /1bitalpha/.test(tex), ground: /grnd_terrain/.test(tex), brush, identity });
    }
  }
  if (picks.some((p) => !p.identity)) console.warn('단위 행렬이 아닌 모델', picks.filter((p) => !p.identity).length, '- 행렬을 적용한다');
  const xf = (m, i) => { const P = m.positions, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], M = m.matrix; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };

  // 2) 바닥 높이 격자
  const gtris = [];
  for (const p of picks) if (p.ground) { const ix = p.m.indices; for (let i = p.s.indexStart; i < p.s.indexStart + p.s.indexCount; i += 3) gtris.push([xf(p.m, ix[i]), xf(p.m, ix[i + 1]), xf(p.m, ix[i + 2])]); }
  const H = groundHeightField(gtris);
  console.log('바닥 삼각형', gtris.length, '높이 예: 미드', H(7400, 7400).toFixed(1), '용 둥지', H(9866, 4414).toFixed(1), '바론 둥지', H(5007, 10471).toFixed(1), '강', H(8800, 5600).toFixed(1), '파랑 우물', H(400, 400).toFixed(1));

  // 걸을 수 있는 바닥 높이 범위(바론 -122 ~ 우물 95) 밖은 원작 높이차를 그대로 둔다(용 둥지 뒤 낭떠러지 -1203 등).
  const clampH = (h) => Math.max(-130, Math.min(100, h));
  // 2b) 바닥 높이 격자(맵 배치 이펙트 등을 같은 기준으로 내리는 데 쓴다): 'SRH1', f32 min, f32 칸, u32 n, i16[n*n] = clampH(H)
  {
    const MINH = -1000, CELLH = 100, NH = 171, hb = Buffer.alloc(16 + NH * NH * 2);
    hb.write('SRH1', 0, 'latin1'); hb.writeFloatLE(MINH, 4); hb.writeFloatLE(CELLH, 8); hb.writeUInt32LE(NH, 12);
    for (let j = 0; j < NH; j++) for (let i = 0; i < NH; i++) hb.writeInt16LE(Math.round(clampH(H(MINH + i * CELLH, MINH + j * CELLH))), 16 + (j * NH + i) * 2);
    fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'sr_height.bin'), hb);
  }
  // 3) 텍스처별로 합친다(꼭짓점 높이 - 그 자리 바닥 높이)
  const byTex = new Map();
  for (const p of picks) {
    const key = p.tex; let g = byTex.get(key); if (!g) byTex.set(key, g = { tex: key, alpha: p.alpha, ground: p.ground, brush: p.brush, pos: [], uv: [], idx: [], remap: new Map() });
    const m = p.m, ix = m.indices; const local = new Map();
    for (let i = p.s.indexStart; i < p.s.indexStart + p.s.indexCount; i++) {
      const v = ix[i]; let ni = local.get(v);
      if (ni === undefined) {
        ni = g.pos.length / 3; local.set(v, ni);
        const [x, y, z] = xf(m, v); g.pos.push(x, p.ground ? y - clampH(y) : y - clampH(H(x, z)), z);
        g.uv.push(m.uv0 ? m.uv0[v * 2] : 0, m.uv0 ? m.uv0[v * 2 + 1] : 0);
      }
      g.idx.push(ni);
    }
  }
  const groups = [...byTex.values()].map((g) => ({ ...g, tex: path.basename(g.tex).replace(/\.tex$/, '') }));
  fs.mkdirSync(OUT, { recursive: true });
  // 풀은 따로(지형을 먼저 그리고 풀은 뒤이어 받는다)
  for (const [file, gs] of [['sr_geo.bin', groups.filter((g) => !g.brush)], ['sr_geo_brush.bin', groups.filter((g) => g.brush)]]) {
    writeGeo(gs, path.join(OUT, file));
    console.log(file, '묶음', gs.length, '삼각형', gs.reduce((s, g) => s + g.idx.length / 3, 0), '바이트', fs.statSync(path.join(OUT, file)).size);
  }

  // 4) 텍스처: CommunityDragon .png → webp(최대 TEX_MAX px). 바닥 그림은 249차 sr_ground를 쓰지 않고 원작 메시 UV 그대로 각 타일을 쓴다.
  const texPaths = [...new Set(picks.map((p) => p.tex))];
  let total = 0;
  for (const t of texPaths) {
    const name = path.basename(t).replace(/\.tex$/, ''); const out = path.join(OUT, name + '.webp');
    if (!fs.existsSync(out)) {
      const png = await cached('tex_' + name + '.png', () => cdn.get(CDRAGON + t.replace(/\.tex$/, '.png')));
      const tmp = path.join(CACHE, 'tex_' + name + '.png');
      execFileSync('python3', ['-I', '-c', `
import sys
from PIL import Image
im = Image.open(sys.argv[1]); im.load()
alpha = im.mode in ('RGBA', 'LA') or 'transparency' in im.info
im = im.convert('RGBA' if alpha else 'RGB')
m = int(sys.argv[3]); w, h = im.size; s = min(1.0, m / max(w, h))
if s < 1: im = im.resize((max(1, int(w * s)), max(1, int(h * s))), Image.LANCZOS)
im.save(sys.argv[2], 'WEBP', quality=82, method=6)
`, tmp, out, String(TEX_MAX)]);
    }
    total += fs.statSync(out).size;
  }
  console.log('텍스처', texPaths.length, '개', (total / 1e6).toFixed(1), 'MB');
  // 5) 맵 정보 텍스처(map11.bin MapSkins/Default·FogOfWarProperties.Base): 풀 색 지도, 안개 덮개 - 원본 png 그대로
  for (const n of ['grasstint_srx', 'fogofwaroverlay']) {
    const out = path.join(OUT, n + '.png');
    if (!fs.existsSync(out)) fs.writeFileSync(out, await cached(n + '.png', () => cdn.get(CDRAGON + 'assets/maps/info/map11/' + n + '.png')));
  }
})().catch((e) => { console.error(e); process.exit(1); });
