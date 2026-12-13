// 170차: 노틸러스 원작 형식 이펙트 - 원작 정의 4개(Q 닻·닻줄·벽 박힘, W 보호막) + 손으로 쓴 정의·텍스처·
// 스킬 코드가 부르는 이름·뺀 에미터(공개되지 않은 메시)·둥근 창·닻(게임 모델에서 떼어 냄)·온라인 복제·정리·닻줄 UV.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/nautilus_skin0.json'));
const P = 'Characters/Nautilus/Skins/Skin0/Particles/';
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const hand = sys.filter((v) => v.handAuthored === 1), orig = sys.filter((v) => v.handAuthored !== 1);
assert(orig.length === 4 && hand.length >= 30, `원작 정의 ${orig.length}개 + 손으로 쓴 정의 ${hand.length}개`);
for (const n of ['Q_mis', 'Q_mis_tar', 'Q_impact_miss', 'W_shield']) assert(orig.some((v) => v.particleName === 'Nautilus_Base_' + n), `원작 정의 ${n}`);
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/nautilus.js');
const called = new Set([...src.matchAll(/'(Nautilus_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 18 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const k of ['BA_tar_02', 'P_imp_01', 'P_root_02', 'Q_mis', 'Q_mis_tar', 'Q_Impact', 'Q_impact_miss', 'W_cas', 'W_shield', 'W_eyeglow', 'W_proc_01', 'W_deactive',
  'E_cas', 'E_impact', 'R_target_indicator', 'R_target_indicator_02', 'R_sequence_impact', 'R_tar_impact']) assert(called.has('Nautilus_Base_' + k), `스킬 코드가 ${k}를 부른다`);
// 애니메이션 이벤트는 이름표를 거쳐 데이터에 있다
const res = d.vfx['Characters/Nautilus/Skins/Skin0/Resources'];
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Recall|Emote|Taunt|Death|Dance|Joke|Laugh|sfx/i.test(n));
const evMissing = ev.filter((n) => !(res && res.resourceMap && d.vfx[res.resourceMap[n]]) && !names.has(n));
assert(ev.length >= 4 && evMissing.length === 0, `애니메이션 이벤트 ${ev.length}개가 데이터에 있다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 텍스처는 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 30 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
const ems = (n) => d.vfx[P + n].complexEmitterDefinitionData;
const emOf = (n, e) => ems(n).find((x) => x.emitterName === e);
assert(hand.every((v) => new Set(v.complexEmitterDefinitionData.map((e) => e.emitterName)).size === v.complexEmitterDefinitionData.length), '손으로 쓴 이펙트 안의 에미터 이름이 겹치지 않는다(원작 Q_impact_miss엔 dust_01이 둘 - 원작 그대로)');
// 공개되지 않은 메시(닻 .scb·둥근 창 .scb)와 이 엔진에서 잘못 서는 바닥 빛·진한 보호막 공은 뺐다
for (const [n, e] of [['Q_mis', 'anchor_base'], ['Q_mis', 'anchor_base1'], ['Q_mis_tar', 'anchor_base'], ['Q_impact_miss', 'anchor_base'], ['Q_mis', 'GroundLight'], ['Q_mis', 'OverlayGlow'],
  ['W_shield', 'shields1'], ['W_shield', 'Temp_Mesh'], ['W_shield', 'Temp_Mesh1'], ['W_shield', 'sea_light2']]) assert(!emOf('Nautilus_Base_' + n, e), `${n}의 ${e}는 뺐다`);
assert(emOf('Nautilus_Base_Q_mis', 'chain') || ems('Nautilus_Base_Q_mis').some((e) => (e.primitive || {}).__type === 'VfxPrimitiveBeam'), 'Q 닻줄(원작 빔)은 남았다');
// W 둥근 창: 손으로 만든 텍스처 + 몸 둘레 판 6장, 원작 shields1과 같은 회전(-65°/초)
const ph = emOf('Nautilus_Base_W_shield', 'Portholes');
assert(ph && /nautilus_w_portholes\.scb$/.test(ph.primitive.mMesh.mSimpleMeshName) && ph.birthRotationalVelocity0.constantValue[1] === -65 && ph.blendMode === 1, 'W 둥근 창(판 6장, -65°/초 회전, 알파 섞기)');
assert(fs.existsSync(path.join(ROOT, 'assets/lolvfx/assets/characters/nautilus/skins/base/particles/nautilus_base_w_porthole.png')) && fs.existsSync(path.join(ROOT, 'tools/nautilus_porthole_tex.py')), '둥근 창 텍스처와 만드는 도구');
const meshes = read('src/vfx/lol_vfx_meshes.js');
for (const m of ['nautilus_w_portholes', 'nautilus_w_portholes_glow', 'nautilus_ha_swing_l', 'nautilus_ha_swing_r']) assert(new RegExp(`\\b${m}: \\(\\) =>`).test(meshes), `메시 모양 ${m}`);
// 끌 때까지 남는 이펙트(보호막 창·눈빛·패시브 조준경)는 색이 일정하다(수명 -1이면 색 곡선의 처음 값만 쓰인다 - 알파 0이면 안 보인다)
for (const [n, e] of [['W_shield', 'Portholes'], ['W_eyeglow', 'Eye'], ['P_root_02', 'Reticle']]) {
  const x = emOf('Nautilus_Base_' + n, e), v = x.Color.dynamics.values;
  assert(x.particleLifetime.constantValue === -1 && v[0][3] > 0.5, `${n} ${e}는 남는 동안 처음부터 보인다`);
}
assert(emOf('Nautilus_Base_P_root_02', 'Reticle').birthRotation0.constantValue[2] === 45, '패시브 조준경 눈금은 앞뒤좌우(공식 P1 - 텍스처를 45° 돌림)');
// E 폭발 자리: 밝은 섬광 → 검은 구덩이(초록 테두리) + 물기둥
for (const e of ['Flash', 'Hole', 'Rim', 'RimGlow', 'Haze', 'Spike']) assert(emOf('Nautilus_Base_E_impact', e), `E 폭발 ${e}`);
assert(emOf('Nautilus_Base_E_impact', 'Hole').blendMode === 1, 'E 구덩이는 덮어 그린다(어둡게)');
// 스킬 코드
assert(/'Nautilus_Base_Q_mis', 'path'/.test(src) && /beam: 'hand'/.test(src), 'Q 닻: 길을 따라 날아가고 닻줄은 손에서 이어진다');
assert(/'Nautilus_Base_R_target_indicator_02', 'home'/.test(src), 'R 땅속 충격파 머리는 대상을 쫓아간다');
assert(/_nautilusMakeAnchorMesh/.test(src) && /nautilusLolFxNet\.anchor\(this, true\)/.test(src), 'Q 닻은 게임 모델의 닻을 떼어 그리고 손의 닻은 숨긴다');
assert(/nautLolVfxTick\(this\)/.test(src), '애니메이션 이벤트를 매 프레임 확인한다');
for (const k of ['wShield', 'wEye', 'qMis', 'qTar', 'rInd', 'rHead']) assert(src.includes(`'${k}'`), `정리 대상 ${k}`);
assert(/_nautilusLolStopAll\(\)/.test(read('src/core/character_controller.js')) && /onDeath\(c\) \{[\s\S]{0,120}c\._nautilusLolStopAll\(\)/.test(read('src/champions/nautilus.js')), '챔피언 교체·사망 때 남는 이펙트와 손의 닻을 정리한다');
// 런타임
const rt = read('src/champions/nautilus_lol_vfx.js');
for (const m of ['unit', 'model', 'bone', 'path', 'home']) assert(rt.includes(`at === '${m}'`), `런타임 '${m}' 움직임`);
assert(/return !!nautilusLolFxNet\.play\(/.test(rt), '이펙트를 실제로 만들었을 때만 성공');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/nautilus_lol_vfx.js') > man.indexOf('src/champions/nautilus.js'), '빌드 목록에 nautilus_lol_vfx.js(nautilus.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['nautilusLolFxNet', 'play'\], \['nautilusLolFxNet', 'stop'\], \['nautilusLolFxNet', 'anchor'\]/.test(net) && /nautilusLolFxNet: typeof nautilusLolFxNet/.test(net), '온라인 복제(nautilusLolFxNet.play/stop/anchor)');
// 엔진: X축 90° 돌린 빔은 UV 축을 바꾼다(노틸러스 닻줄이 빗살로 보이던 것 - 꼬인 사슬로)
assert(/Math\.abs\(Math\.abs\(rx\) - 90\) < 1\) uvq = \[uvq\[0\], uvq\[3\], uvq\[2\], uvq\[1\]\]/.test(read('src/vfx/lol_vfx_engine.js')), '빔 UV: X축 90° 돌린 빔은 축을 바꾼다');
// 171차 검토
assert(/at === 'bone'[\s\S]{0,400}visible = \(\) => c\.root\.visible !== false/.test(rt), '뼈에 붙은 이펙트(눈빛·휘두름)는 노틸러스가 안 보이면(수풀·안개) 그리지 않는다');
assert(/_nautilusStatusFx\('Nautilus_Base_P_root_02', target, 'nautilusPassive_root'/.test(src) && /_nautilusStatusFx\('Nautilus_Base_E_tar_02', unit, 'nautilusE_slow'/.test(src), '패시브 조준경·E 물방울은 상태에 딸려 있다');
assert(/getStatus\(f\.unit, f\.statusId\)/.test(src) && /this\._nautilusTickStatusFx\(\)/.test(src), '정화 등으로 상태가 일찍 풀리면 이펙트도 바로 끈다');
assert(/delete m\[key\]/.test(rt), '끈 이펙트의 이름표를 지운다(대상마다 붙이는 이름표가 쌓이지 않게)');
for (const [n, e] of [['Q_mis', 'Flecks'], ['Q_mis', 'Flecks1'], ['Q_mis_tar', 'dust_01']]) assert(!emOf('Nautilus_Base_' + n, e), `${n}의 ${e}는 뺐다(청록 덩어리·회색 네모)`);
assert(/Radar_Indicator_Test_13/.test(emOf('Nautilus_Base_R_target_indicator', 'Mark').texture) && emOf('Nautilus_Base_R_target_indicator', 'MarkGlow'), 'R 머리 위 조준경은 또렷한 십자 조준경');
console.log(`\n${pass} passed`);
