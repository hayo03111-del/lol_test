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
assert(!groups.some((g) => /sru_brush|\/srs\//.test(g.tex)), '풀(VertexDeform)·다른 협곡 변형은 뺐다');

// 3. 높이: 걸을 수 있는 바닥은 y=0, 용 둥지 뒤 낭떠러지 때문에 벽이 솟지 않는다(고친 원인)
let ymax = -1e9; for (const g of groups) if (/dragonpit/.test(g.tex)) for (let i = 0; i < g.nv; i++) { const x = g.pos[i * 3], z = g.pos[i * 3 + 2]; if (x > 9000 && x < 11800 && z > 2800 && z < 4600) ymax = Math.max(ymax, g.pos[i * 3 + 1]); }
assert(ymax < 700, `용 둥지 벽 최고 높이 ${ymax.toFixed(0)} < 700(원작 568 - 둥지 바닥 -82)`);
const near = (g, x, z) => { for (let i = 0; i < g.nv; i++) if (Math.abs(g.pos[i * 3] - x) < 300 && Math.abs(g.pos[i * 3 + 2] - z) < 300) return Math.abs(g.pos[i * 3 + 1]) < 1; return true; };
assert(groups.filter((g) => g.ground).every((g) => near(g, 7400, 7400) && near(g, 9866, 4414)), '미드·용 둥지 바닥 y=0');
console.log(`sr_original_geo_test: ${pass} 통과`);
