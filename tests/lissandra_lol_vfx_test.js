// 183차: 리산드라 원작 형식 이펙트 - 데이터(원작 정의 36개)·스킬 코드가 부르는 이름·텍스처·메시·온라인 복제·평타,
// R 테두리 색(팀 색 근사), 엔진 uvMode 2(알파 고정 [추정]).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/lissandra_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => (v.particleName || '').split('/').pop()));
assert(sys.length === 36, `원작 정의 36개(실제 ${sys.length})`);
const src = read('src/champions/lissandra.js') + read('src/champions/lissandra_lol_vfx.js');
const called = new Set([...src.matchAll(/'(Lissandra_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 25 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size > 80 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.slice(0, 8).join(',') : ''}`);
// 메시(.scb 근사·.skn 원작 OBJ)는 모두 모양이 있다
const meshSrc = read('src/vfx/lol_vfx_meshes.js') + read('src/vfx/lol_vfx_mesh_data.js');
const meshes = new Set((JSON.stringify(d.vfx).match(/[A-Za-z0-9_]+\.(scb|skn)/g) || []).map((m) => m.replace(/\.(scb|skn)$/, '').toLowerCase()));
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}\\b`).test(meshSrc));
assert(meshes.size >= 10 && unreg.length === 0, `메시 ${meshes.size}개의 모양이 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
// 빌드 목록·온라인·평타
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/lissandra_lol_vfx.js') > files.indexOf('src/champions/lissandra.js'), '빌드 목록: lissandra_lol_vfx.js가 lissandra.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['lissLolFxNet', 'play'\]/.test(net) && /\['lissLolFxNet', 'stop'\]/.test(net) && /lissLolFxNet: typeof lissLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 lissLolFxNet.play/stop');
assert(/attackProjectileFx\(c, proj, crit\) \{ if \(typeof c\._lissBasicAttackFx === 'function'\) c\._lissBasicAttackFx\(proj/.test(read('src/champions/lissandra.js')), '평타: 원작 탄(BasicAttack_mis)을 투사체에 붙인다');
// R 테두리: 원작 초록 팀 색 대신 파란 근사 색 텍스처
const ring = Object.values(d.vfx).find((v) => v.particleName === 'Lissandra_Base_R_ring_green');
assert(ring && /color-team_ring_blue\.tex$/.test(ring.complexEmitterDefinitionData[0].particleColorTexture), 'R 테두리: color-team_ring_blue(파란 근사) 사용');
assert(/'Lissandra_Base_R_ring_green', 'fixed'/.test(src), 'R: 얼음 범위 테두리를 함께 켠다');
// 엔진 uvMode 2: 알파는 스크롤 전 UV로 읽는다(빔·몸 덧칠·꼬리는 제외)
const eng = read('src/vfx/lol_vfx_engine.js');
assert(/this\.lockAlpha = e\.uvMode === 2 && !this\.tm && !this\.isTrail/.test(eng) && /if \(lockAlpha > 0\.5\)/.test(eng), '엔진: uvMode 2 → 알파 고정');
console.log(`\n${pass}개 통과`);
