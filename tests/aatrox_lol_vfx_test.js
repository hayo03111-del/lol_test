// 120차·275차: 아트록스 원작 형식 이펙트 데이터 - 275차부터 원작 정의 56개 그대로(직접 쓴 정의 없음), 쓰는 텍스처가 모두 저장소에 있고, 스킬 코드가 부르는 이름이 데이터에 있다
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }

const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/lolvfx/data/aatrox_skin0.json'), 'utf8'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length === 56 && sys.every((v) => !v.authored), `원작 정의 56개, 직접 쓴 정의 없음(${sys.length}개)`);
for (const n of ['Aatrox_Base_E_Dash', 'Aatrox_Base_Q_Trail_01', 'Aatrox_Base_W_Core_Area', 'Aatrox_Base_R_Fear', 'Aatrox_Base_AA_Trail_03']) assert(names.has(n), `원작 정의: ${n}`);
// 몸에 덧칠하는 메시 중 둘째 텍스처로 범위를 좁히는 것(이 엔진에서 못 그림)만 뺐다
assert(!sys.some((v) => (v.complexEmitterDefinitionData || []).some((e) => (e.primitive || {}).__type === 'VfxPrimitiveAttachedMesh' && e.textureMult)), '그릴 수 없는 몸 덧칠(textureMult) 에미터는 뺐다');
// 애니메이션 이벤트: 원작 애니메이션 bin - 평타·Q 휘두름 자국(해시 이름 클립은 .anm 이름으로 GLB 클립과 맞춤)
const ev = d.animEvents || {};
assert(ev.Attack3 && ev.Attack3[0][0] === 'Aatrox_Base_AA_Trail_03' && ev.Attack3[0][1] === 7, '애니메이션 이벤트: Attack3 → AA_Trail_03(7프레임)');
assert(ev.Q1_Ult && ev.Q1_Ult[0][0] === 'Aatrox_Base_Q_Trail_01' && ev.Q2_Ult && ev.Q3_Ult && ev.Q3_Ult[0][1] === 7, '애니메이션 이벤트: Q1~3_Ult → Q_Trail_01~03');
assert(Object.values(ev).every((l) => l.every((e) => names.has(e[0]))), '애니메이션 이벤트 이름이 모두 정의에 있다');
// aatrox.js가 부르는 이펙트 이름이 모두 데이터에 있다
const src = fs.readFileSync(path.join(ROOT, 'src/champions/aatrox.js'), 'utf8');
const called = new Set([...src.matchAll(/'(Aatrox_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
for (const st of [1, 2, 3]) { called.add('Aatrox_Base_Q_Indicator_0' + st); called.add('Aatrox_Base_Q_cas' + st); }
called.delete('Aatrox_Base_Q_Indicator_0'); called.delete('Aatrox_Base_Q_cas');
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 18 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size > 25 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// 121차: 쉔·초가스와 같은 방식 - 재생 코드는 aatrox_lol_vfx.js(빌드 목록), 모양은 lol_vfx_meshes.js, 온라인은 NET_FX_METHODS
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/build_manifest.json'), 'utf8'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/aatrox_lol_vfx.js') > files.indexOf('src/champions/aatrox.js'), '빌드 목록: aatrox_lol_vfx.js가 aatrox.js 뒤에 있다');
const meshSrc = fs.readFileSync(path.join(ROOT, 'src/vfx/lol_vfx_meshes.js'), 'utf8');
const meshes = new Set(sys.flatMap((v) => (v.complexEmitterDefinitionData || []).filter((e) => (e.primitive || {}).__type === 'VfxPrimitiveMesh')
  .map((e) => String(((e.primitive.mMesh || {}).mSimpleMeshName) || '').split('/').pop().toLowerCase().replace('.scb', ''))).filter(Boolean)); // 메시 입자(다른 곳 - 몸 덧칠·생성 면 - 의 .scb는 모양을 쓰지 않는다)
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}:`).test(meshSrc));
assert(meshes.size >= 15 && unreg.length === 0, `모양 ${[...meshes].join(', ')}이 lol_vfx_meshes.js에 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
const net = fs.readFileSync(path.join(ROOT, 'src/net/net_session.js'), 'utf8');
assert(/\['aatroxLolFxNet', 'play'\]/.test(net) && /\['aatroxLolFxNet', 'stop'\]/.test(net) && /aatroxLolFxNet: typeof aatroxLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 aatroxLolFxNet.play/stop');
assert(!/aatroxLol'/.test(src) && !/vfx\.spawn = function/.test(fs.readFileSync(path.join(ROOT, 'src/champions/aatrox_lol_vfx.js'), 'utf8')), '예전 vfx.spawn 얹기는 없앴다');
// W 영역: 판정 사다리꼴(친구 112차)과 같은 가운데·방향에 원작 W_Core_Area를 낸다
assert(/position: anchor, dir: away, key: 'warea'/.test(src) && /anchor = new THREE\.Vector3\(zw\.x/.test(src), 'W 영역 그림: 판정과 같은 가운데·방향');
// 휘두름 자국 모양: 원작 애니메이션의 검 자취(열 17개), 원작 에미터 회전·배율의 역을 미리 건다
assert(/_AATROX_SWING = \{/.test(meshSrc) && /aatrox_base_q_trail_02: \(\) => _aatroxSwing\('q_trail_02', \[0, 150, 0\], \[1\.2, 0\.9, 1\.2\]\)/.test(meshSrc), '휘두름 자국: 검 자취 + 원작 회전·배율의 역');
const lv = fs.readFileSync(path.join(ROOT, 'src/champions/aatrox_lol_vfx.js'), 'utf8');
assert(/function aatroxLolVfxTick/.test(lv) && /aatroxLolVfxTick\(this\)/.test(src), '애니메이션 이벤트를 매 프레임 확인한다');
assert(!/Q_Indicator_03_fill|R_Cas'/.test(src), '원작에 없는 이름(Q_Indicator_03_fill·R_Cas)은 부르지 않는다');
console.log(`\n${pass}개 통과`);
