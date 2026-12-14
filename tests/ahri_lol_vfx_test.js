// 163차: 아리 원작 형식 이펙트 - 손으로 쓴 정의(원작 정의는 공개되지 않음)·원작 이름표와 애니메이션 이벤트·텍스처·
// 스킬 코드가 부르는 이름·움직임을 값으로 정함(온라인 복제)·붙어 다니는 이펙트·예전 단순 이펙트로 돌아가기.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/ahri_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length >= 25 && sys.every((v) => v.handAuthored === 1), `손으로 쓴 정의 ${sys.length}개(모두 handAuthored 표시)`);
const res = d.vfx['Characters/Ahri/Skins/Skin0/Resources'];
assert(res && res.resourceMap && res.resourceMap.Ahri_Q_mis === 'Characters/Ahri/Skins/Skin0/Particles/Ahri_Base_Q_mis', '원작 이름표(Ahri_Q_mis → Ahri_Base_Q_mis)를 그대로 쓴다');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다(평타·Q·W·E·R·패시브)
const src = read('src/champions/ahri.js');
const called = new Set([...src.matchAll(/'(Ahri_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 22 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const k of ['BA_mis', 'Q_mis', 'Q_mis_02', 'W_mis', 'W_mis_02', 'E_mis', 'E_buf', 'R_mis', 'R_Ready_Aura', 'P_mis', 'P_Heal_champion']) assert(called.has('Ahri_Base_' + k), `스킬 코드가 ${k}를 부른다`);
// 애니메이션 이벤트(평타 손끝·Q 시전·구슬 빛·E 시전)가 이름표를 거쳐 데이터에 있다
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Recall|Emote|Taunt|Death/i.test(n));
const evMissing = ev.filter((n) => !d.vfx[res.resourceMap[n]]);
assert(ev.length >= 8 && evMissing.length === 0, `애니메이션 이벤트 ${ev.length}개가 데이터에 있다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 텍스처는 모두 아리 원작 폴더의 것이고 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 25 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
assert([...tex].every((t) => /ASSETS\/Characters\/Ahri\/Skins\/Base\/Particles\//.test(t)), '텍스처는 모두 아리 원작 폴더(skins/base/particles)의 것');
assert(!/VfxPrimitiveMesh/.test(JSON.stringify(d.vfx)), '메시 입자 없음(원작 메시도 공개되지 않았다)');
const emOf = (n, e) => d.vfx['Characters/Ahri/Skins/Skin0/Particles/' + n].complexEmitterDefinitionData.find((x) => x.emitterName === e);
// 1차 비교: 재사용 대기 소용돌이가 제자리에 남았다 - 오래 남는 이펙트는 붙은 대상을 따라간다(bindWeight)
for (const [n, e] of [['Ahri_Base_R_Ready_Aura', 'Ground'], ['Ahri_Base_E_buf', 'Ground'], ['Ahri_Base_E_buf', 'Body'], ['Ahri_Base_P_Heal_minion', 'Ring']])
  assert(emOf(n, e).bindWeight && emOf(n, e).bindWeight.constantValue === 1, `${n} ${e}는 대상을 따라간다`);
assert(emOf('Ahri_Base_R_Ready_Aura', 'Ground').particleLifetime.constantValue === -1, 'R 재사용 대기는 멈출 때까지 남는다(스킬 코드가 끈다)');
assert(emOf('Ahri_Base_W_mis', 'Flame').numFrames === 4 && emOf('Ahri_Base_W_mis', 'Flame').texDiv[0] === 2, '여우불 불꽃은 원작 FireShapes_00 4장 넘김');
assert(emOf('Ahri_Base_E_mis', 'Smoke').blendMode === 1, 'E 꼬리의 짙은 보라 연기는 덮어 그린다(더하기로는 어두워지지 않는다)');
// 스킬 코드: 원작 형식이면 스프라이트를 숨기고, 없으면 예전 이펙트
assert(/'Ahri_Base_Q_mis', 'path'[^\n]*\)\) orbMesh\.visible = false;\n  else vfx\.spawn\('ahriOrbHit'/.test(src), 'Q 구슬: 원작 형식이면 스프라이트를 숨기고, 없으면 예전 이펙트');
assert(/'Ahri_Base_Q_mis_02', 'home'/.test(src) && /returnAccel/.test(src.slice(src.indexOf("'Ahri_Base_Q_mis_02'"))), 'Q 돌아오는 구슬은 같은 가속으로 아리를 향한다');
assert(/'Ahri_Base_W_mis', 'orbit', \{ radius: orbitRadius, height: BASE_UNIT \* 0\.75, angle: angleOffset, angVel: 2\.6/.test(src) && /ORBIT_ANGULAR_SPEED = 2\.6/.test(src), '여우불 이펙트는 판정 스프라이트와 같은 궤도(반지름·높이·각속도)');
assert(/'Ahri_Base_E_mis', 'path'[^\n]*\)\) sprite\.visible = false;/.test(src), 'E 하트: 원작 형식이면 스프라이트를 숨긴다');
assert(/_ahLolStop\(this, 'qOrb'\)/.test(src) && /_ahLolStop\(this, 'eMis'\)/.test(src) && /_ahLolStop\(this, f\.key, true\)/.test(src), 'Q·E·여우불 정리(사망·교체) 때 이펙트도 끈다');
assert(/rAuraOn/.test(src) && /_ahLolStop\(this, 'rAura'\)/.test(src), 'R 재사용 대기 소용돌이는 횟수가 끝나면 끈다');
assert(/ahriLolVfxTick\(this\)/.test(src), '애니메이션 이벤트를 매 프레임 확인한다');
assert(/_ahriOnMinionKill\(minion\)/.test(read('src/core/exp_level_system.js')), '미니언 처치 때 대상(정기가 나오는 자리)을 넘긴다');
assert(/attackProjectileFx\(c, proj\) \{ if \(typeof c\._ahriBasicAttackFx === 'function'\) c\._ahriBasicAttackFx\(proj\)/.test(read('src/champions/ahri.js')) && /ah\.attackProjectileFx\(this, baProj, !!willCrit\)/.test(read('src/core/controller_combat.js')), '평타 탄·적중 연결');
// 런타임: 움직임은 함수가 아니라 값으로 정한다(참가자 화면이 같은 값으로 같은 길을 그린다)
const rt = read('src/champions/ahri_lol_vfx.js');
for (const m of ['path', 'home', 'orbit', 'proj', 'bone']) assert(rt.includes(`at === '${m}'`), `런타임 '${m}' 움직임`);
assert(!/getPos/.test(rt), '함수 인자(getPos)를 쓰지 않는다 - 온라인으로 보낼 수 없다');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/ahri_lol_vfx.js') > man.indexOf('src/champions/ahri.js'), '빌드 목록에 ahri_lol_vfx.js(ahri.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['ahriLolFxNet', 'play'\], \['ahriLolFxNet', 'stop'\]/.test(net) && /ahriLolFxNet: typeof ahriLolFxNet/.test(net), '온라인 복제(ahriLolFxNet.play/stop)');
// 165차 검토: 챔피언 교체 때 끌 때까지 남는 이펙트를 끈다(예전엔 R 재사용 대기 소용돌이가 가렌 발밑에 영원히 남았다)
const cc = read('src/core/character_controller.js');
assert(/for \(const k of \['rAura', 'rDash', 'eBuf'\]\) ahriLolStop\(this, k, true\)/.test(cc), '챔피언 교체 때 R 대기·돌진 꼬리·매혹 표시를 끈다');
assert(/!getStatus\(eb, 'ahriCharm'\)/.test(src) && /_ahLolStop\(this, 'eBuf'\)/.test(src), '매혹이 일찍 풀리면(정화·대상 죽음) 매혹 표시도 끈다');
assert(/return !!ahriLolFxNet\.play\(/.test(rt), '이펙트를 실제로 만들었을 때만 성공(실패하면 숨긴 구슬 대신 예전 이펙트)');
assert(/!this\._ahri\.rAuraOn && _ahLolOn\(\)\) \{ this\._ahri\.rAuraOn = true;/.test(src), 'R 대기 소용돌이는 한 번만 켠다(실패해도 매 프레임 온라인으로 다시 보내지 않는다)');
assert(emOf('Ahri_Base_Q_mis', 'Disc').isLocalOrientation === 1 && emOf('Ahri_Base_Q_mis', 'Disc').birthScale0.constantValue[1] > emOf('Ahri_Base_Q_mis', 'Disc').birthScale0.constantValue[0], 'Q 나가는 구슬은 진행 방향으로 늘어진 판(공식 Q1 - 둥근 방울이 아니다)');
const names2 = (n) => d.vfx['Characters/Ahri/Skins/Skin0/Particles/' + n].complexEmitterDefinitionData.map((e) => e.emitterName);
assert(sys.every((v) => new Set(v.complexEmitterDefinitionData.map((e) => e.emitterName)).size === v.complexEmitterDefinitionData.length), '한 이펙트 안의 에미터 이름이 겹치지 않는다');
// 166차: E 꼬리는 공식처럼 탄만큼 넓은 띠(가는 곡선 텍스처 E_Trail_01만으로는 가늘다)
const eWisp = emOf('Ahri_Base_E_mis', 'Wisp'), eBody = emOf('Ahri_Base_E_mis', 'Body');
assert(eWisp && /Ahri_Base_Trail_01\.tex$/.test(eWisp.texture) && eWisp.birthScale0.constantValue[0] >= 80, 'E 꼬리: 넓게 흩날리는 결(Trail_01, 반폭 80 이상)');
assert(eBody && /GlowTrail/.test(eBody.texture) && eBody.birthScale0.constantValue[0] >= 55, 'E 꼬리: 넓은 몸통 띠(GlowTrail, 반폭 55 이상)');
console.log(`\n${pass} passed`);
