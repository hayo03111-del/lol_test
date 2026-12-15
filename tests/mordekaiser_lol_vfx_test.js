// 164차: 모데카이저 원작 형식 이펙트 - 원작 정의 12개 + 손으로 쓴 정의, 텍스처·메시 모양·스킬 코드가 부르는 이름·
// 애니메이션 이벤트·온라인 복제·예전 단순 이펙트로 돌아가기.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/mordekaiser_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const hand = sys.filter((v) => v.handAuthored === 1);
assert(sys.length >= 35 && sys.length - hand.length === 12, `정의 ${sys.length}개(원작 ${sys.length - hand.length} + 손으로 쓴 것 ${hand.length})`);
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const srcAll = ['src/champions/mordekaiser.js', 'src/core/controller_casting.js', 'src/core/controller_combat.js'].map(read).join('\n');
const called = new Set([...srcAll.matchAll(/'(Mordekaiser_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 20 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트(평타·Q·R 철퇴 빛, W 발자국, 죽음)가 데이터에 있다
const resMap = Object.values(d.vfx).filter((v) => v.resourceMap).reduce((m, v) => Object.assign(m, v.resourceMap), {});
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Recall|Emote|Joke|Dance|Homeguard/i.test(n));
const evMissing = ev.filter((n) => !d.vfx[resMap[n]] && !names.has(n));
assert(ev.length >= 5 && evMissing.length === 0, `애니메이션 이벤트 ${ev.length}개가 데이터에 있다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 30 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// 스킬에서 쓰는 메시는 근사 모양이 있다(구덩이 메시는 스텐실이 없어 일부러 뺐다)
const meshSrc = read('src/vfx/lol_vfx_meshes.js').toLowerCase();
const need = ['mordekaiser_passive_cyclone', 'mordekaiser_passive_cyclone_b', 'mordekaiser_passive_ring', 'mordekaiser_passive_rippleedge', 'mordekaiser_base_w_aura_ring_mesh', 'mordekaiser_base_w_active_piece1', 'mordekaiser_base_r_smoke_a', 'mordekaiser_ha_swipe_l2r', 'mordekaiser_ha_swipe_r2l'];
assert(need.every((n) => meshSrc.includes('  ' + n + ':')), '패시브 돔·고리·W 고리·조각·불기둥·평타 휘두름 메시 모양');
assert(!meshSrc.includes('mordekaiser_passive_pit_b:'), '구덩이 메시(스텐실 필요)는 그리지 않는다');
// 고친 점: 패시브의 몸 반사 재질·Q 침식(꽉 찬 노이즈)·Q 빛기둥을 뺐다
const aoe = sys.find((v) => /Passive_buf_AOE$/.test(v.particleName));
assert(aoe && !aoe.complexEmitterDefinitionData.some((e) => e.emitterName === 'Reflection_Avatar'), '패시브 오라에 Reflection_Avatar 없음(돔을 덮는 어두운 덩어리)');
const qi = sys.find((v) => v.particleName === 'Mordekaiser_Base_Q_Impact_Mega');
assert(qi && !qi.complexEmitterDefinitionData.some((e) => /Erode|MegaBeam/.test(e.emitterName)), 'Q 내려찍기에 Erode·MegaBeam 없음');
assert(!/Passive_Hit_Streak/.test(read('src/champions/mordekaiser.js').replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '')), '3번째 적중 섬광(사각형으로 보임)은 부르지 않는다');
// 167차: 공식 영상 재비교로 고친 점
const wsh = sys.find((v) => /W_Shields$/.test(v.particleName));
const fes = wsh && wsh.complexEmitterDefinitionData.find((e) => e.emitterName === 'fesnelAdd');
assert(fes && Math.max(...fes.Color.constantValue.slice(0, 3)) <= 0.41 && fes.reflectionDefinition && fes.reflectionDefinition.fresnel === 0.25, 'W 몸 덮개(fesnelAdd)는 색을 0.4배로 줄인다(168차 엔진 가장자리 감쇠와 함께 옅은 청록 윤기)');
assert(sys.filter((v) => v.handAuthored === 1).every((v) => (v.complexEmitterDefinitionData || []).every((e) => !/E_Ground_Shockwave/.test(e.texture || '') || (e.primitive && e.primitive.mMesh))), '고리 메시용 띠 텍스처(E_Ground_Shockwave)는 메시(216차 구덩이 벽)에만 - 판에 깔지 않는다(줄무늬 네모)');
const eaoe = sys.find((v) => v.particleName === 'Mordekaiser_Base_E_aoe');
assert(eaoe && eaoe.complexEmitterDefinitionData.some((e) => e.emitterName === 'HandRise1') && !eaoe.complexEmitterDefinitionData.some((e) => e.emitterName === 'Web'), 'E 구덩이: 먼 끝 손 있음, 네모 판이 보이던 어두운 그물 없음');
assert(/'Mordekaiser_Base_Q_Charge_Body', 'unit'/.test(read('src/champions/mordekaiser.js')), 'Q: 내려찍기 직전 몸을 감싸는 초록 구');
// 208차: Q·E 움직임을 공식 영상에 맞췄다
const sysOf = (n) => sys.find((v) => v.particleName === n);
const emOf = (n, e) => (sysOf(n) || { complexEmitterDefinitionData: [] }).complexEmitterDefinitionData.find((x) => x.emitterName === e);
assert(sysOf('Mordekaiser_Base_Q_Swing') && /'Mordekaiser_Base_Q_Swing', 'bone', \{ bone: 'Buffbone_Glb_Mace_Loc'/.test(read('src/champions/mordekaiser.js')), 'Q: 철퇴를 따라 내려오는 휘두름 자국(철퇴 뼈)');
assert(emOf('Mordekaiser_Base_Q_Impact', 'Spikes') && emOf('Mordekaiser_Base_Q_Impact', 'Flash').birthScale0.constantValue[0] <= 100, 'Q 내려찍기: 둥근 섬광은 작게, 세운 별 빛살');
assert(emOf('Mordekaiser_Base_E_aoe', 'Glow').particleLifetime.constantValue <= 0.75 && emOf('Mordekaiser_Base_E_aoe', 'Glow').scale0 && emOf('Mordekaiser_Base_E_aoe', 'HandCurl1').timeBeforeFirstEmission >= 0.3 && emOf('Mordekaiser_Base_E_aoe', 'HandRise1').timeBeforeFirstEmission < emOf('Mordekaiser_Base_E_aoe', 'HandCurl1').timeBeforeFirstEmission,
  'E 구덩이: 길이 방향으로 펼쳐지고 끌어당길 때 사라진다, 손은 0.3초 뒤에 움켜쥔다');
assert(sysOf('Mordekaiser_Base_E_Cast_Orb') && emOf('Mordekaiser_Base_E_Spirit', 'Claw') && !emOf('Mordekaiser_Base_E_Spirit', 'Head'), 'E: 손에서 나가는 구슬, 끌어당길 때 바닥을 쓸고 오는 손톱');
assert(/duration: 0\.25, elapsed: 0 \}; \/\/ 208차/.test(read('src/champions/mordekaiser.js')), 'E 끌어당기기 0.25초(공식 영상)');
assert(/continueIdle: true/.test(read('src/champions/champion_ability_database.js')) && /group\.continueIdle/.test(read('src/core/character_controller.js')), 'E: 멈춰 있으면 Spell3_Cast를 끝까지(잡아당기는 동작)');
// 스킬 코드: 원작 형식이 있으면 예전 단순 이펙트를 건너뛰고, 끝·죽음·챔피언 교체 때 끈다
const morde = read('src/champions/mordekaiser.js');
assert(/_mordeLolStopAll/.test(morde) && /onDeath\(c\) \{[\s\S]{0,500}c\._mordeLolStopAll\(\)/.test(morde) && /_mordeLolStopAll/.test(read('src/core/character_controller.js')), '죽음·챔피언 교체 때 남는 오라를 끈다');
assert(/CHAMPION_CONTROLLER_HOOKS\.mordekaiser = \{[\s\S]{0,900}mordeLolVfxTick\(c\)/.test(read('src/champions/mordekaiser.js')), '애니메이션 이벤트를 매 프레임 확인한다');
const rt = read('src/champions/mordekaiser_lol_vfx.js');
assert(/mordeLolFx\(c, name, 'bone', \{ bone \}\)/.test(rt), '애니메이션 이벤트는 원작 뼈에 붙는다');
// 빌드 목록·온라인 복제
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/mordekaiser_lol_vfx.js') > man.indexOf('src/champions/mordekaiser.js'), '빌드 목록에 mordekaiser_lol_vfx.js(mordekaiser.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['mordekaiserLolFxNet', 'play'\], \['mordekaiserLolFxNet', 'stop'\]/.test(net) && /mordekaiserLolFxNet: typeof mordekaiserLolFxNet/.test(net), '온라인 복제(mordekaiserLolFxNet.play/stop)');
console.log(`\n${pass} passed`);
