// 251차: 협곡 원작 지형 메시(base.mapgeo → sr_geo.bin) - Riot CDN 해시, SRG2 해독, 높이 평탄화 점검.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const cdn = require(path.join(root, 'tools/riot_cdn.js'));

// 1. xxh64(WAD 경로 해시) 표준 벡터
assert(cdn.xxh64(Buffer.from('')).toString(16) === 'ef46db3751d8e999', 'xxh64("")');
assert(cdn.xxh64(Buffer.from('abc')).toString(16) === '44bc2cf5ad770999', 'xxh64("abc")');
assert(cdn.wadHash('DATA/Maps/MapGeometry/Map11/Base.mapgeo') === cdn.wadHash('data/maps/mapgeometry/map11/base.mapgeo'), 'WAD 해시는 소문자 경로');

// 2. SRG2 해독(게임 코드의 parseSrGeo 그대로)
const src = fs.readFileSync(path.join(root, 'src/world/summoners_rift.js'), 'utf8');
const fn = src.slice(src.indexOf('function parseSrGeo(buf) {'), src.indexOf('let srOriginalGeometry = null;'));
const ctx = { DataView, Uint8Array, Uint16Array, Uint32Array, Float32Array, TextDecoder, JSON, String, Error };
vm.createContext(ctx); vm.runInContext(fn + '\nthis.parse = parseSrGeo;', ctx);
const dir = path.join(root, 'assets/maps/summoners_rift/geo');
const b = fs.readFileSync(path.join(dir, 'sr_geo.bin'));
const groups = ctx.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
const tris = groups.reduce((s, g) => s + g.ni / 3, 0);
assert(groups.length > 100 && tris > 240000, `묶음 ${groups.length}, 삼각형 ${tris}`);
assert(groups.every((g) => fs.existsSync(path.join(dir, g.tex + '.webp'))), '묶음마다 원작 텍스처 webp가 있다');
assert(groups.every((g) => g.idx.every((i) => i < g.nv)), '색인이 꼭짓점 범위 안');
assert(groups.some((g) => /dragonpit/.test(g.tex)) && groups.some((g) => /grnd_terrain/.test(g.tex) && g.ground), '용 둥지 메시와 원작 바닥(grnd_terrain)이 있다');
assert(!groups.some((g) => /sru_brush|\/srs\//.test(g.tex) || g.brush), '지형 파일에는 풀이 없다(풀은 sr_geo_brush.bin)');
// 252차: 풀(VertexDeform) 따로, 원작 풀 색 지도·안개 덮개, 바닥 높이 격자, 맵 배치 이펙트
{
  const bb = fs.readFileSync(path.join(dir, 'sr_geo_brush.bin'));
  const bg = ctx.parse(bb.buffer.slice(bb.byteOffset, bb.byteOffset + bb.length));
  const btri = bg.reduce((s, g) => s + g.ni / 3, 0);
  assert(bg.length >= 1 && bg.every((g) => g.brush && g.tex === 'sru_brush' && (g.layers & 1)) && btri > 300000, `풀 메시 ${btri} 삼각형(원작 sru_brush, 레이어 ${bg.map((g) => g.layers)})`);
  // 257차: 원작 레이어별 풀 - 불 협곡(비트 1)에서는 레이어 125·253 풀이 사라진다
  assert(bg.some((g) => !(g.layers & 2)), '불 협곡에서 사라지는 풀 묶음(원작 레이어)');
  const rb = fs.readFileSync(path.join(dir, 'sr_geo_rift.bin'));
  const rg = ctx.parse(rb.buffer.slice(rb.byteOffset, rb.byteOffset + rb.length));
  assert(rg.length > 30 && rg.every((g) => !(g.layers & 1) && (g.layers & 0x7e)), `원소 협곡 지형 묶음 ${rg.length}개(기본 비트 없음)`);
  assert(rg.some((g) => g.layers & 2) && rg.some((g) => g.layers & 4) && rg.some((g) => g.layers & 8), '불·대지·바다 협곡 메시');
  assert(rg.every((g) => fs.existsSync(path.join(dir, g.tex + '.webp'))) && ['srx_firetest', 'srx_mountain_noise'].every((n) => fs.existsSync(path.join(dir, n + '.webp'))), '원소 지형 텍스처·전환 노이즈');
  assert(['infernal', 'mountain', 'ocean', 'cloud', 'hextech', 'chemtech'].every((e) => fs.existsSync(path.join(dir, 'grasstint_srx_' + e + '.png')) && fs.existsSync(path.join(dir, 'fogofwaroverlay_srx_' + e + '.png'))), '원소별 풀 색 지도·안개 덮개');
  assert(['base', 'infernal', 'mountain', 'ocean', 'cloud', 'hextech'].every((e) => fs.existsSync(path.join(dir, '2dlevelminimap_' + e + '_baron1.png'))), '원작 미니맵 그림(기본·원소)');
  assert(['grasstint_srx.png', 'fogofwaroverlay.png'].every((f) => fs.existsSync(path.join(dir, f))), '원작 풀 색 지도·안개 덮개 그림');
  const hb = fs.readFileSync(path.join(dir, 'sr_height.bin')); const n = hb.readUInt32LE(12);
  assert(hb.toString('latin1', 0, 4) === 'SRH1' && hb.length === 16 + n * n * 2, '바닥 높이 격자 SRH1');
  const hAt = (x, z) => hb.readInt16LE(16 + (Math.round((z + 1000) / 100) * n + Math.round((x + 1000) / 100)) * 2);
  assert(Math.abs(hAt(7400, 7400) - 44) <= 3 && Math.abs(hAt(5000, 10500) + 122) <= 8, `높이 격자: 미드 ${hAt(7400, 7400)}, 바론 둥지 ${hAt(5000, 10500)}`);
  const mv = JSON.parse(fs.readFileSync(path.join(root, 'assets/lolvfx/data/sr_map.json'), 'utf8'));
  assert(mv.placements.length > 300 && mv.placements.every((p) => mv.vfx[p.system]), `맵 배치 이펙트 ${mv.placements.length}개, 정의 모두 있음`);
  assert(mv.placements.filter((p) => p.vis & 1).length > 300 && mv.placements.some((p) => p.vis === 2) && mv.placements.some((p) => p.vis === 8), '배치 가시성(기본·원소 협곡)');
  const names = mv.placements.map((p) => p.name);
  assert(['SRU_Order_Platform_waterfall_01_1', 'SRU_Order_platform_godrays1', 'SRUAP_Order_laserTurret_idle1'].every((nm) => names.includes(nm)), '우물 단상 폭포·빛줄기·레이저 포탑 대기 이펙트');
  const tex = new Set(JSON.stringify(mv.vfx).match(/"[^"]+\.(tex|dds)"/gi).map((t) => t.slice(1, -1)));
  const missing = [...tex].filter((t) => !fs.existsSync(path.join(root, 'assets/lolvfx', t.replace(/\\/g, '/').toLowerCase().replace(/\.(tex|dds)$/, '.png'))));
  assert(missing.length === 0, `맵 이펙트 원작 텍스처 ${tex.size}장 모두 있음`);
}

// 3. 높이: 걸을 수 있는 바닥은 y=0, 용 둥지 뒤 낭떠러지 때문에 벽이 솟지 않는다(고친 원인)
let ymax = -1e9; for (const g of groups) if (/dragonpit/.test(g.tex)) for (let i = 0; i < g.nv; i++) { const x = g.pos[i * 3], z = g.pos[i * 3 + 2]; if (x > 9000 && x < 11800 && z > 2800 && z < 4600) ymax = Math.max(ymax, g.pos[i * 3 + 1]); }
assert(ymax < 700, `용 둥지 벽 최고 높이 ${ymax.toFixed(0)} < 700(원작 568 - 둥지 바닥 -82)`);
const near = (g, x, z) => { for (let i = 0; i < g.nv; i++) if (Math.abs(g.pos[i * 3] - x) < 300 && Math.abs(g.pos[i * 3 + 2] - z) < 300) return Math.abs(g.pos[i * 3 + 1]) < 1; return true; };
assert(groups.filter((g) => g.ground).every((g) => near(g, 7400, 7400) && near(g, 9866, 4414)), '미드·용 둥지 바닥 y=0');
console.log(`sr_original_geo_test: ${pass} 통과`);
