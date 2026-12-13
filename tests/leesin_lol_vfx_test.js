// 174차: 리 신 원작 형식 이펙트 - 원작 정의 1개(패시브 손 빛) + 손으로 쓴 정의·텍스처·스킬 코드가 부르는 이름·
// 상태에 딸린 이펙트(표식·눈·보호막·강철의 의지·둔화 불꽃·손 빛)·정리·온라인 복제.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/leesin_skin0.json'));
const P = 'Characters/LeeSin/Skins/Skin0/Particles/';
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const hand = sys.filter((v) => v.handAuthored === 1), orig = sys.filter((v) => v.handAuthored !== 1);
assert(orig.length === 1 && orig[0].particleName === 'LeeSin_Base_P_buf_L' && hand.length === 22, `원작 정의 ${orig.length}개(P_buf_L) + 손으로 쓴 정의 ${hand.length}개`);
const pl = d.vfx[P + 'LeeSin_Base_P_buf_L'].complexEmitterDefinitionData;
assert(!pl.some((e) => e.emitterName === 'Waves_B') && pl.some((e) => e.emitterName === 'Hand Glow1'), 'P_buf_L: 공개되지 않은 메시(Waves_B)만 빼고 손 전체 빛(붙은 메시)은 남았다');
const src = read('src/champions/leesin.js');
const called = new Set([...src.matchAll(/'((?:LeeSin|Leesin)_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 20 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const k of ['BA_01', 'BA_crit_01', 'P_buf_L', 'P_buf_R', 'Q_mis_01', 'Q_tar', 'Q_tar_indicator', 'Q_SonicWave_tar_Watched_01', 'Q_Dash_Trail', 'W_Shield', 'W_Dash_ToAlly', 'W_Dash_ToAlly_Trail',
  'W_ironWill_armor', 'E_cas', 'E_AOE_Explosion', 'E_AOE_Tar', 'E_Debuff_onEnemy', 'E_Debuff_Cas', 'R_kick_cas', 'R_unit_impact', 'R_self_mis', 'R_impact']) assert(called.has('LeeSin_Base_' + k), `스킬 코드가 ${k}를 부른다`);
assert(called.has('Leesin_Base_Q2_Tar'), '스킬 코드가 Q2_Tar(공명의 일격 적중)를 부른다');
// 텍스처는 모두 저장소에 있고, 안 쓰는 텍스처는 없다
const tex = new Set((JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []).map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')));
const noFile = [...tex].filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 30 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
const dir = 'assets/lolvfx/assets/characters/leesin/skins/base/particles/';
const extra = fs.readdirSync(path.join(ROOT, dir)).filter((f) => !tex.has(dir + f));
assert(extra.length === 0, `안 쓰는 텍스처가 없다${extra.length ? ' - ' + extra.join(',') : ''}`);
const emOf = (n, e) => d.vfx[P + n].complexEmitterDefinitionData.find((x) => x.emitterName === e);
assert(hand.every((v) => new Set(v.complexEmitterDefinitionData.map((e) => e.emitterName)).size === v.complexEmitterDefinitionData.length), '이펙트 안의 에미터 이름이 겹치지 않는다');
// 끌 때까지 남는 이펙트는 색이 일정하다(수명 -1이면 색 곡선의 처음 값만 쓰인다)
for (const [n, e] of [['Q_tar_indicator', 'Ring'], ['Q_tar_indicator', 'Mark'], ['Q_SonicWave_tar_Watched_01', 'Eyes'], ['W_Shield', 'Bubble'], ['W_ironWill_armor', 'Ring'], ['E_Debuff_onEnemy', 'Eyes'], ['E_Debuff_Cas', 'Wake'], ['R_self_mis', 'Fire']]) {
  const x = emOf('LeeSin_Base_' + n, e), v = x.Color.dynamics.values;
  assert(x.particleLifetime.constantValue === -1 && v[0][3] > 0.2, `${n} ${e}는 남는 동안 처음부터 보인다`);
}
// 공식 영상과 비교해 고른 것: 노란 눈(어두운 Watched_Eye가 아니라 노란 Watched_Eye_Red), 불꼬리는 회색 텍스처(원작 Flametrail_Big은 파래서 주황을 곱하면 초록)
assert(/watched_eye_red/i.test(emOf('LeeSin_Base_Q_SonicWave_tar_Watched_01', 'Eyes').texture) && /watched_eye_red/i.test(emOf('LeeSin_Base_E_Debuff_onEnemy', 'Eyes').texture), '머리 위 눈은 노란 눈 텍스처');
assert(/flametrail_big_erosion/i.test(emOf('LeeSin_Base_R_self_mis', 'Trail').texture) && !JSON.stringify(d.vfx[P + 'LeeSin_Base_R_self_mis']).match(/R_FlameHead|Flametrail_Big\.tex/i), 'R 불꼬리는 파란 원작 불꽃 텍스처를 쓰지 않는다');
// 스킬 코드
assert(/'LeeSin_Base_Q_mis_01', 'proj', \{ proj: qProj/.test(src), 'Q 음파는 실제 투사체를 따라간다');
assert(/L\.qMarkTarget === qt[\s\S]{0,200}_leesinWhileFx\('qMark\|'/.test(src), 'Q 표식은 표식이 남은 동안만(공명의 일격을 쓰면 끈다)');
assert(/L\.eMarkHits\.includes\(u\)/.test(src) && /_leesinStatusFx\('LeeSin_Base_E_Debuff_Cas', unit, 'leesinE_slow'\)/.test(src), 'E 눈은 표식 동안, 발밑 불꽃은 둔화 동안');
assert(/getShieldById\(this, 'leesinW'\) > 0/.test(src) && /shieldAlly\(this, ally, amount, w\.shieldDuration, \{ id: 'leesinW_ally_' \+ entityIdSafe\(this\) \}\)/.test(src) && !/getShieldById\(a, 'leesinW'\)/.test(src), 'W 거품은 보호막이 남은 동안(리 신·아군)');
assert(/getStatus\(this, 'leesinW_vamp'\)/.test(src) && /L\.passiveHitsLeft > 0 && !!getStatus\(this, 'leesinPassive_as'\)/.test(src), '강철의 의지 고리·패시브 손 빛은 상태에 딸려 있다');
assert(/'LeeSin_Base_R_self_mis', 'unit', \{ unit: target, key: 'rFly', stopAfter: r\.knockbackSec/.test(src), 'R 불덩이는 날아가는 시간 동안 대상을 따라간다');
assert(/c\._leesinOnBasicAttackHit\(target, !!ctx\.isCritical\)/.test(read('src/champions/leesin.js')), '평타 적중(치명타 구분)');
assert(/CHAMPION_CONTROLLER_HOOKS\.leesin = \{\s*update\(c, dt\) \{ c\._leesinUpdate\(dt\); \}/.test(read('src/champions/leesin.js')) && /_leesinLolStopAll\(\)/.test(read('src/core/character_controller.js')) && /onDeath\(c\) \{ if \(typeof c\._leesinLolStopAll === 'function'\) c\._leesinLolStopAll\(\)/.test(read('src/champions/leesin.js')), '매 프레임 상태 확인, 챔피언 교체·사망 때 정리');
// 런타임
const rt = read('src/champions/leesin_lol_vfx.js');
for (const m of ['unit', 'model', 'bone', 'proj', 'path']) assert(rt.includes(`at === '${m}'`), `런타임 '${m}' 움직임`);
assert(/at === 'bone'[\s\S]{0,300}visible = \(\) => c\.root\.visible !== false[\s\S]{0,200}opts\.attachModel/.test(rt), '손 빛은 리 신이 안 보이면 그리지 않고, 붙은 메시(손 전체 빛)에 모델을 넘긴다');
assert(/delete m\[key\]/.test(rt) && /return !!leeLolFxNet\.play\(/.test(rt), '끈 이펙트의 이름표를 지우고, 실제로 만들었을 때만 성공');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/leesin_lol_vfx.js') > man.indexOf('src/champions/leesin.js'), '빌드 목록에 leesin_lol_vfx.js(leesin.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['leeLolFxNet', 'play'\], \['leeLolFxNet', 'stop'\]/.test(net) && /leeLolFxNet: typeof leeLolFxNet/.test(net), '온라인 복제(leeLolFxNet.play/stop)');
assert(/if \(!_leLolOn\(\)\) \{ if \(typeof leeLolVfxLoad === 'function'\) leeLolVfxLoad\(\); return; \}/.test(src), '리 신이 나오면 이펙트 정의를 미리 읽는다');
console.log(`\n${pass} passed`);
