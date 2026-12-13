// 154차: 벡스 원작 형식 이펙트 - 데이터(원작 정의 51개)·스킬 코드가 부르는 이름·텍스처·근사 메시·온라인 복제,
// E 크기 배율(반경은 LoL 단위), 엔진 FlexShapeDefinition(opts.boundObject) 배율.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/vex_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => (v.particleName || '').split('/').pop()));
assert(sys.length === 51, `원작 정의 51개(실제 ${sys.length})`);
// vex.js가 부르는 이펙트 이름이 모두 데이터에 있다
const src = read('src/champions/vex.js');
const called = new Set([...src.matchAll(/'(Vex_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 35 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size > 100 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.slice(0, 8).join(',') : ''}`);
// 스킬에서 쓰는 메시(.scb)는 모두 lol_vfx_meshes.js에 모양이 있다(근사)
const meshSrc = read('src/vfx/lol_vfx_meshes.js');
const used = Object.fromEntries(Object.entries(d.vfx).filter(([k]) => !/Vex_Base_Z_/.test(k))); // Z_Homeguard(귀환 장화 효과)는 스킬 코드가 부르지 않는다
const meshes = new Set((JSON.stringify(used).match(/[A-Za-z0-9_]+\.scb/g) || []).map((m) => m.replace('.scb', '').toLowerCase()));
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}:`).test(meshSrc));
assert(meshes.size >= 30 && unreg.length === 0, `메시 ${meshes.size}개의 모양이 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
// 빌드 목록·온라인
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/vex_lol_vfx.js') > files.indexOf('src/champions/vex.js'), '빌드 목록: vex_lol_vfx.js가 vex.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['vexLolFxNet', 'play'\]/.test(net) && /\['vexLolFxNet', 'stop'\]/.test(net) && /vexLolFxNet: typeof vexLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 vexLolFxNet.play/stop');
// 데이터를 못 읽으면 예전 단순 이펙트로 돌아간다
assert(/typeof vexLolPlay === 'function' \? vexLolPlay\(/.test(src) && /else vfx\.spawn\('e'/.test(src), '원작 데이터가 없으면 예전 단순 이펙트');
// E: 반경은 LoL 단위 - 배율은 radius / radiusMax(LoL)여야 한다(월드 단위로 나누면 약 100배가 되어 화면을 덮었다)
assert(/scale: radius \/ \(e\.radiusMax \|\| 300\)/.test(src) && /scale: t\.radius \/ \(e\.radiusMax \|\| 300\)/.test(src) && !/radius \/ lolRangeToWorld/.test(src), 'E 표식·폭발 배율 = 반경/최대 반경(둘 다 LoL 단위, 최대 1배)');
// 파멸 기운은 준비가 풀리면 꺼진다
assert(/_vexTickDoomFx[\s\S]{0,400}!this\._vexDoomReady\(\)\)\) \{ this\._vex\.doomFx = false; _vexLolStop\(this, 'doom'\)/.test(src), '파멸 기운: 죽거나 준비가 풀리면 끈다');
// 평타: 화살 대신 원작 탄
assert(/attackProjectileFx\(c, proj\) \{ c\._vexBasicAttackFx\(proj\); \}/.test(read('src/champions/vex.js')), '평타: 벡스는 원작 탄(BA_mis)을 투사체에 붙인다');

// --- 엔진: FlexShapeDefinition × opts.boundObject ---
class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } }
class Group { constructor() { this.children = []; this.scale = { set() {} }; } add(o) { this.children.push(o); } remove(o) { this.children = this.children.filter((c) => c !== o); } }
class BufferAttribute { constructor(array, size) { this.array = array; this.itemSize = size; } }
class BufferGeometry { constructor() { this.attributes = {}; } setAttribute(n, a) { this.attributes[n] = a; } setIndex(i) { this.index = i; } setDrawRange() {} dispose() {} }
class Mesh { constructor(g, m) { this.geometry = g; this.material = m; this.visible = true; } }
class ShaderMaterial { constructor(o) { Object.assign(this, o); } dispose() {} }
class DataTexture {}
class TextureLoader { load(url) { return { url }; } }
const THREE = { Vector3, Group, BufferAttribute, BufferGeometry, Mesh, ShaderMaterial, DataTexture, TextureLoader, SRGBColorSpace: 'srgb', NoColorSpace: '', ClampToEdgeWrapping: 1, DoubleSide: 2, FrontSide: 0,
  AdditiveBlending: 'add', NormalBlending: 'normal', CustomBlending: 'custom', NoBlending: 'none', AddEquation: 'addEq', MinEquation: 'min', MaxEquation: 'max',
  ZeroFactor: 0, OneFactor: 1, OneMinusSrcColorFactor: 'omsc', OneMinusSrcAlphaFactor: 'omsa', OneMinusDstAlphaFactor: 'omda', DstAlphaFactor: 'da' };
const ctx = vm.createContext({ console, Math, THREE, lolRangeToWorld: (x) => x * 0.01 });
vm.runInContext(['src/vfx/lol_vfx_defaults.js', 'src/vfx/lol_vfx_bin_text.js', 'src/vfx/lol_vfx_values.js', 'src/vfx/lol_vfx_mesh_data.js', 'src/vfx/lol_vfx_meshes.js', 'src/vfx/lol_vfx_engine.js']
  .map(read).join('\n') + '\nthis.LolVfxManager = LolVfxManager;', ctx);
const cam = { matrixWorld: { elements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] } };
const def = { __type: 'VfxSystemDefinitionData', complexEmitterDefinitionData: [{ __type: 'VfxEmitterDefinitionData', isSingleParticle: true, rate: { constantValue: 1 }, particleLifetime: { constantValue: 1 },
  birthScale0: { constantValue: [10, 10, 10] }, FlexShapeDefinition: { scaleBirthScaleByBoundObjectSize: 0.005, scaleBirthScaleByBoundObjectHeight: 0.008 } }] };
const sizeOf = (bo) => { const mgr = new ctx.LolVfxManager(new Group(), { unitScale: 0.01, quality: 4 }); const s = mgr.spawn(def, { position: new Vector3(), boundObject: bo }); mgr.update(1 / 30, cam); return s.emitters[0].particles[0].scale[0]; };
assert(Math.abs(sizeOf(undefined) - 10) < 1e-6, 'boundObject가 없으면 예전처럼 1배(다른 챔피언 그대로)');
assert(Math.abs(sizeOf({ size: 130, height: 130 }) - 10 * 130 * 0.005 * 130 * 0.008) < 1e-6, 'boundObject {130,130} → 크기 × 130·0.005 × 130·0.008');
console.log(`\n${pass}개 통과`);
