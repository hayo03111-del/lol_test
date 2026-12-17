// 257차: 소환사의 협곡 이동 격자를 지금 원작 게임 파일로 바꾼다.
// 원작 파츠(Riot 공식 패치 서버, tools/riot_cdn.js로 Map11.wad.client에서 꺼낸다)
//   - assets/maps/navgrid/map11/aipath.aimesh_ngrid : 이동 격자 버전 7(50유닛 칸 295x296, 예전 247차는 LeagueSandbox의 옛 패치 격자)
//       머리 [major u8][minor u16][min f32x3][max f32x3][칸 f32][cx u32][cy u32], 칸마다 48바이트(높이 f32 = 0번째),
//       그 뒤 칸마다 시야·이동 플래그 u16(2 = 벽, 1 = 풀숲 - map11.bin NavGridTerrainConfig)
//   - assets/maps/navgrid/navgrid_<원소>.ngrid_overlay : 원소 협곡(Rift Shift) 때 덮어쓰는 칸 (map11.bin MapNavGridOverlays)
//       [버전 u8][블록 수 u8] 블록마다 [x0 u32][z0 u32][w u32][h u32] + 플래그 u16 x (w*h)
// 출력: src/world/summoners_rift_data.js 의 SR_NAV(같은 형식으로 바꿔 씀)와 SR_NAV_OVERLAYS
// 사용법: NODE_USE_ENV_PROXY=1 node tools/fetch_sr_nav.js <캐시 폴더>
const fs = require('fs'), path = require('path');
const cdn = require('./riot_cdn.js');
const CACHE = process.argv[2];
if (!CACHE) { console.error('사용법: node tools/fetch_sr_nav.js <캐시 폴더>'); process.exit(1); }
const OUT = path.join(__dirname, '..', 'src/world/summoners_rift_data.js');
const NGRID = 'assets/maps/navgrid/map11/aipath.aimesh_ngrid';
// map11.bin MapVisibilityFlagDefinition 이름 → 덮어쓰기 파일(MapNavGridOverlays). 바람·마법공학은 덮어쓰기가 없다.
const OVERLAYS = { fire: 'assets/maps/navgrid/navgrid_infernal_seasonal.ngrid_overlay', earth: 'assets/maps/navgrid/navgrid_mountain_seasonal.ngrid_overlay',
  water: 'assets/maps/navgrid/navgrid_ocean_seasonal.ngrid_overlay', chemtech: 'assets/maps/navgrid/navgrid_chemtech.ngrid_overlay' };

function rle(bits) {
  const runs = []; let cur = 0, cnt = 0;
  for (const v of bits) { if (v === cur) cnt++; else { runs.push(cnt); cur = v; cnt = 1; } }
  runs.push(cnt);
  const out = [];
  for (let r of runs) { for (;;) { const b = r & 0x7f; r = Math.floor(r / 128); if (r) out.push(b | 0x80); else { out.push(b); break; } } }
  return Buffer.from(out).toString('base64');
}
function parseNgrid(b) {
  const major = b[0]; if (major !== 7) throw new Error('이동 격자 버전 ' + major);
  let o = 3; const f = () => { const v = b.readFloatLE(o); o += 4; return v; };
  const min = [f(), f(), f()], max = [f(), f(), f()], cell = f(), cx = b.readUInt32LE(o), cy = b.readUInt32LE(o + 4); o += 8;
  const n = cx * cy, heights = new Float32Array(n), flags = new Uint16Array(n);
  for (let i = 0; i < n; i++) heights[i] = b.readFloatLE(o + i * 48);
  o += n * 48;
  for (let i = 0; i < n; i++) flags[i] = b.readUInt16LE(o + i * 2);
  return { min, max, cell, cx, cy, heights, flags };
}
function parseOverlay(b) {
  const count = b[1]; let o = 2; const blocks = [];
  for (let k = 0; k < count; k++) {
    const x0 = b.readUInt32LE(o), z0 = b.readUInt32LE(o + 4), w = b.readUInt32LE(o + 8), h = b.readUInt32LE(o + 12); o += 16;
    const fl = []; for (let i = 0; i < w * h; i++) fl.push(b.readUInt16LE(o + i * 2));
    o += w * h * 2; blocks.push({ x0, z0, w, h, f: fl });
  }
  return blocks;
}

(async () => {
  fs.mkdirSync(CACHE, { recursive: true });
  const want = [NGRID, ...Object.values(OVERLAYS)];
  const file = (p) => path.join(CACHE, path.basename(p));
  const missing = want.filter((p) => !fs.existsSync(file(p)));
  if (missing.length) {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((x) => x.path === 'DATA/FINAL/Maps/Shipping/Map11.wad.client');
    const out = await cdn.extractFromWad(man, wad, missing);
    for (const [k, v] of Object.entries(out)) fs.writeFileSync(file(k), v);
  }
  const g = parseNgrid(fs.readFileSync(file(NGRID)));
  const n = g.cx * g.cy, walk = [], grass = [], river = [], sight = [];
  // 259차: 시야를 막는 칸 = 벽(2)이면서 투명한 벽(64 - map11.bin NavGridTerrainConfig 태그 flags 66 등, 벽 가장자리 칸)이 아닌 칸
  for (let i = 0; i < n; i++) { const w = g.flags[i] & 2 ? 0 : 1; walk.push(w); grass.push(g.flags[i] & 1 ? 1 : 0); river.push(w && g.heights[i] < -20 ? 1 : 0); sight.push((g.flags[i] & 2) && !(g.flags[i] & 64) ? 1 : 0); }
  const nav = { minX: +g.min[0].toFixed(4), minZ: +g.min[2].toFixed(4), cell: g.cell, cx: g.cx, cy: g.cy, walk: rle(walk), grass: rle(grass), river: rle(river), sight: rle(sight) };
  const overlays = {};
  for (const [el, p] of Object.entries(OVERLAYS)) {
    overlays[el] = parseOverlay(fs.readFileSync(file(p)));
    let addW = 0, remW = 0, addG = 0, remG = 0;
    for (const B of overlays[el]) for (let j = 0; j < B.h; j++) for (let i = 0; i < B.w; i++) {
      const idx = (B.z0 + j) * g.cx + B.x0 + i, a = g.flags[idx], b = B.f[j * B.w + i];
      if ((b & 2) && !(a & 2)) addW++; if (!(b & 2) && (a & 2)) remW++; if ((b & 1) && !(a & 1)) addG++; if (!(b & 1) && (a & 1)) remG++;
    }
    console.log(el, '블록', overlays[el].length, '벽 +' + addW, '-' + remW, '풀숲 +' + addG, '-' + remG);
  }
  let js = fs.readFileSync(OUT, 'utf8');
  js = js.replace(/const SR_NAV = \{[^\n]*\};\n/, `const SR_NAV = ${JSON.stringify(nav)};\n`);
  js = js.replace(/const SR_NAV_OVERLAYS = [^\n]*;\n/, '');
  js = js.replace(/(const SR_NAV = [^\n]*\n)/, `$1const SR_NAV_OVERLAYS = ${JSON.stringify(overlays)};\n`);
  js = js.replace(/SR_NAV: LeagueSandbox-Default AIMesh\/Map11\/AIPath\.aimesh_ngrid\(원작 이동 격자, 50유닛 칸\)/,
    'SR_NAV: 지금 원작 게임 Map11.wad.client assets/maps/navgrid/map11/aipath.aimesh_ngrid(v7, 50유닛 칸 - 257차 tools/fetch_sr_nav.js)');
  if (!/SR_NAV_OVERLAYS:/.test(js)) js = js.replace(/(   SR_WAVE:)/, '   SR_NAV_OVERLAYS: 원소 협곡 이동 격자 덮어쓰기(.ngrid_overlay) - 블록마다 칸 플래그(2 = 벽, 1 = 풀숲).\n$1');
  fs.writeFileSync(OUT, js);
  console.log('걸을 수 있는 칸', walk.reduce((a, b) => a + b, 0), '풀숲', grass.reduce((a, b) => a + b, 0), '강', river.reduce((a, b) => a + b, 0));
})().catch((e) => { console.error(e); process.exit(1); });
