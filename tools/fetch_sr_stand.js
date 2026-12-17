// 256차: 협곡에서 유닛이 서는 높이(바닥보다 솟은 걷는 면 - 우물 단상과 경사로)를 원작 자료로 만든다.
// 원작 파츠
//   - 원작 이동 격자 AIPath.aimesh_ngrid(LeagueSandbox-Default AIMesh/Map11, 247차와 같은 파일): 칸마다 걷는 높이(우물 단상 183, 기지 바닥 93)
//   - 원작 지형 메시 base.mapgeo(251차): 단상 윗면(pally_platform 등)의 지금 패치 높이
// 게임은 바닥을 평평하게(그 자리 원작 바닥 높이를 뺀 0) 다루므로, 이동 격자 높이가 바닥보다 8 이상 높은 칸만
// "바닥 위로 솟은 걷는 면"으로 보고, 그 칸의 지형 메시 윗면(이동 격자 높이 ±50 안의 수평면) 높이 - 바닥 높이를 적는다.
// 출력: src/world/sr_stand_data.js (SR_STAND = { cell, regions: [{ x0, z0, w, h, d: base64(Int16 LE) }] })
// 사용법: node tools/fetch_sr_stand.js <base.mapgeo> <base.materials.bin.json> <AIPath.aimesh_ngrid>
const fs = require('fs'), path = require('path');
const { parseMapgeo, groundHeightField } = require('./mapgeo_parse.js');

const [mapgeoPath, matsPath, ngridPath] = process.argv.slice(2);
if (!ngridPath) { console.error('사용법: node tools/fetch_sr_stand.js <base.mapgeo> <base.materials.bin.json> <AIPath.aimesh_ngrid>'); process.exit(1); }
const geo = parseMapgeo(fs.readFileSync(mapgeoPath));
const mats = JSON.parse(fs.readFileSync(matsPath, 'utf8'));
const diffuseOf = (mat) => { const sv = (mat && mat.samplerValues) || []; const s = sv.find((x) => /diffuse/i.test(x.TextureName || '')) || sv[0]; return s && s.texturePath ? s.texturePath.toLowerCase() : null; };
const shaderOf = (mat) => (((mat || {}).techniques || [])[0] || {}).passes?.[0]?.shader || '';

// 원작 이동 격자(버전 5, 칸 56바이트: 높이 f32 @0, 플래그 u16 @50)
function readNgrid(file) {
  const b = fs.readFileSync(file); let o = 3;
  const mn = [b.readFloatLE(o), b.readFloatLE(o + 4), b.readFloatLE(o + 8)]; o += 24;
  const cell = b.readFloatLE(o), cx = b.readUInt32LE(o + 4), cy = b.readUInt32LE(o + 8); o += 12;
  if (b[0] !== 5) throw new Error('이동 격자 버전 ' + b[0] + ' 미지원');
  const at = (x, z) => { const i = Math.floor((x - mn[0]) / cell), j = Math.floor((z - mn[2]) / cell); if (i < 0 || j < 0 || i >= cx || j >= cy) return null; const k = o + (j * cx + i) * 56; return { h: b.readFloatLE(k), walk: !(b.readUInt16LE(k + 50) & 2) }; };
  return { at };
}
const nav = readNgrid(ngridPath);

const xf = (m, i) => { const P = m.positions, x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], M = m.matrix; return [M[0] * x + M[4] * y + M[8] * z + M[12], M[1] * x + M[5] * y + M[9] * z + M[13], M[2] * x + M[6] * y + M[10] * z + M[14]]; };
const gtris = [], ftris = [];
for (const m of geo.models) {
  if (!(m.layer & 1)) continue;
  for (const s of m.submeshes) {
    const mat = mats[s.name]; const tex = diffuseOf(mat); if (!tex || /\/srs\//.test(tex) || /vertexdeform/i.test(shaderOf(mat))) continue;
    const ground = /grnd_terrain/.test(tex), ix = m.indices;
    const walkTop = /platform|spawn_pad/.test(tex) && !/periph/.test(tex); // 걷는 단상 메시(우물 단상 pally_platform, 빨강 mage_spawn_pad 등). 바위·소품 윗면은 넣지 않는다
    for (let i = s.indexStart; i < s.indexStart + s.indexCount; i += 3) {
      const t = [xf(m, ix[i]), xf(m, ix[i + 1]), xf(m, ix[i + 2])];
      if (ground) { gtris.push(t); continue; }
      if (!walkTop) continue;
      const [a, b, c] = t, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (Math.abs(ny) >= 0.7 * Math.hypot(nx, ny, nz)) ftris.push(t); // 걸을 수 있는 기울기(약 45° 이하)의 면
    }
  }
}
const H = groundHeightField(gtris);
const clampH = (h) => Math.max(-130, Math.min(100, h)); // fetch_sr_mapgeo.js와 같은 기준
const CELL = 25;
// 칸마다 지형 윗면 후보: 수평면 삼각형을 칸 중심에서 샘플
const tops = new Map();
for (const [a, b, c] of ftris) {
  const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]); if (Math.abs(d) < 1e-6) continue;
  const x0 = Math.floor(Math.min(a[0], b[0], c[0]) / CELL), x1 = Math.ceil(Math.max(a[0], b[0], c[0]) / CELL);
  const z0 = Math.floor(Math.min(a[2], b[2], c[2]) / CELL), z1 = Math.ceil(Math.max(a[2], b[2], c[2]) / CELL);
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
    const px = (gx + 0.5) * CELL, pz = (gz + 0.5) * CELL;
    const l1 = ((b[2] - c[2]) * (px - c[0]) + (c[0] - b[0]) * (pz - c[2])) / d, l2 = ((c[2] - a[2]) * (px - c[0]) + (a[0] - c[0]) * (pz - c[2])) / d, l3 = 1 - l1 - l2;
    if (l1 < -0.01 || l2 < -0.01 || l3 < -0.01) continue;
    const y = l1 * a[1] + l2 * b[1] + l3 * c[1], k = gx + ',' + gz; (tops.get(k) || tops.set(k, []).get(k)).push(y);
  }
}
// 솟은 걷는 면 칸
const val = new Map(); let fromMesh = 0, fromNav = 0;
for (let gz = -10; gz < 620; gz++) for (let gx = -10; gx < 620; gx++) {
  const px = (gx + 0.5) * CELL, pz = (gz + 0.5) * CELL, n = nav.at(px, pz); if (!n || !n.walk) continue;
  const g = clampH(H(px, pz)), navRel = n.h - g; if (navRel <= 8) continue;
  const cand = (tops.get(gx + ',' + gz) || []).map((y) => y - g).filter((r) => Math.abs(r - navRel) < 50);
  if (!cand.length) { fromNav++; continue; } // 지금 지형 메시에 그 높이의 걷는 면이 없으면(옛 패치 격자와 달라진 곳) 넣지 않는다
  const v = cand.reduce((p, q) => (Math.abs(q - navRel) < Math.abs(p - navRel) ? q : p)); fromMesh++;
  val.set(gx + ',' + gz, Math.round(v));
}
// 이어진 덩어리마다 네모 영역으로 묶는다
const seen = new Set(), regions = [];
for (const k of val.keys()) {
  if (seen.has(k)) continue;
  const st = [k]; seen.add(k); let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const cells = [];
  while (st.length) {
    const c = st.pop(), [x, z] = c.split(',').map(Number); cells.push([x, z]);
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const kk = (x + dx) + ',' + (z + dz); if (val.has(kk) && !seen.has(kk)) { seen.add(kk); st.push(kk); } }
  }
  if (cells.length < 4) continue; // 이동 격자 잡음(외딴 칸)
  // 경계가 바로 0으로 떨어지지 않게 한 칸씩 둘레를 둔다(0으로 채움)
  x0--; z0--; x1++; z1++;
  const w = x1 - x0 + 1, h = z1 - z0 + 1, arr = new Int16Array(w * h);
  for (const [x, z] of cells) arr[(z - z0) * w + (x - x0)] = val.get(x + ',' + z);
  // 단상 안쪽 구멍(지형 메시와 옛 격자가 어긋난 칸)은 둘레 칸 평균으로 메운다(이웃 8칸 중 5칸 이상이 솟은 칸일 때만)
  for (let it = 0; it < 4; it++) {
    const nx = arr.slice();
    for (let z = 1; z < h - 1; z++) for (let x = 1; x < w - 1; x++) {
      if (arr[z * w + x]) continue; let s = 0, c = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const v = arr[(z + dz) * w + x + dx]; if (v) { s += v; c++; } }
      if (c >= 5) nx[z * w + x] = Math.round(s / c);
    }
    arr.set(nx);
  }
  regions.push({ x0: x0 * CELL, z0: z0 * CELL, w, h, max: arr.reduce((p, q) => Math.max(p, q), 0), n: cells.length, d: Buffer.from(arr.buffer).toString('base64') });
}
console.log('솟은 칸', val.size, '(메시', fromMesh, '/ 이동 격자', fromNav, ') 영역', regions.map((r) => `${r.x0},${r.z0} ${r.w}x${r.h} 최고 ${r.max} n${r.n}`).join(' | '));
const out = path.join(__dirname, '..', 'src/world/sr_stand_data.js');
fs.writeFileSync(out, `// 256차: tools/fetch_sr_stand.js가 만든 파일 - 손으로 고치지 않는다.\n// 협곡에서 바닥보다 솟은 걷는 면(우물 단상·경사로)의 높이(LoL, 평평하게 만든 바닥 기준). 원작 이동 격자 + 원작 지형 메시.\nconst SR_STAND = ${JSON.stringify({ cell: CELL, regions: regions.map(({ max, n, ...r }) => r) })};\n`);
console.log('→', out);
