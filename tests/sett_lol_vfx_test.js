// 177차: 세트 원작 형식 이펙트 - 원작 정의 40개(빼는 에미터만 뺌)·텍스처·근사 메시·스킬 코드가 부르는 이름·
// 애니메이션 이벤트·상태에 딸린 이펙트·정리·온라인 복제.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/sett_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v && v.__type === 'VfxSystemDefinitionData');
const byName = new Map(sys.map((v) => [v.particleName, v]));
assert(sys.length === 40 && sys.every((v) => v.handAuthored !== 1), `원작 정의 40개(손으로 쓴 정의 없음) - ${sys.length}개`);
assert(sys.every((v) => (v.complexEmitterDefinitionData || []).length > 0), '빈 정의가 없다');
const ems = (n) => (byName.get(n).complexEmitterDefinitionData || []).map((e) => e.emitterName);
// 뺀 에미터(tools/sett_vfx_authored.py)
const allEm = sys.flatMap((v) => v.complexEmitterDefinitionData);
assert(!allEm.some((e) => e.primitive && e.primitive.__type === 'VfxPrimitiveAttachedMesh' && e.textureMult), '둘째 텍스처로 범위를 좁히는 몸 덧칠(팔만 빛남)은 뺐다 - 이 엔진에선 몸 전체가 칠해진다');
assert(ems('Sett_Base_W_Max_Buf_Avatar').length >= 5, 'W 충전 금빛 몸(둘째 텍스처 없는 덧칠)은 남았다');
assert(!ems('Sett_Base_R_AoE').some((n) => ['vortex_cap2', 'vortex6', 'dust2', 'dust3', 'dust4'].includes(n)), 'R: 스텐실 뚜껑·막대가 되는 고리·네모 먼지를 뺐다');
assert(!ems('Sett_Base_E_cas').some((n) => n === 'GroundLines' || n === 'GroundLines2') && ems('Sett_Base_E_cas').includes('GroundLines3'), 'E: 180° 돌린 줄기는 빼고(코드가 반대 방향으로 한 번 더 낸다) 앞 줄기는 남았다');
assert(!ems('Sett_Base_E_cas_child').some((n) => /^hitbox_L/.test(n)) && !ems('Sett_Base_E_tar_child_dust').some((n) => /^(dust4|dust6|hitbox_RT)/.test(n)), 'E: 네모 모서리로 보이는 흙먼지를 뺐다');
// 텍스처는 모두 있고, 세트 폴더에 안 쓰는 텍스처는 없다
const tex = new Set((JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []).map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')));
const noFile = [...tex].filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 50 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
const dir = 'assets/lolvfx/assets/characters/sett/skins/base/particles/';
const extra = fs.readdirSync(path.join(ROOT, dir)).filter((f) => !tex.has(dir + f));
assert(extra.length === 0, `안 쓰는 텍스처가 없다${extra.length ? ' - ' + extra.join(',') : ''}`);
// 근사 메시: 데이터가 쓰는 메시마다 모양이 있다(스텐실 뚜껑은 뺐다)
const meshes = new Set((JSON.stringify(d.vfx).match(/"[^"]+\.scb"/gi) || []).map((m) => m.slice(1, -1).split('/').pop().toLowerCase().replace(/\.scb$/, '')));
const msrc = read('src/vfx/lol_vfx_meshes.js');
const noShape = [...meshes].filter((m) => !new RegExp('\\b' + m + ': \\(\\)').test(msrc));
assert(meshes.size >= 14 && noShape.length === 0, `메시 ${meshes.size}개에 근사 모양이 있다${noShape.length ? ' - 없음: ' + noShape.join(',') : ''}`);
assert(/_settCrater = \(R, h\)[\s\S]{0,200}p: \[x, h, z\][\s\S]{0,120}a: /.test(msrc), 'R 구덩이는 바닥 위 원판(가장자리 흐림) - 땅에 묻혀 고리만 보이지 않게');
// 스킬 코드가 부르는 이름은 모두 데이터에 있다
const code = ['src/champions/sett.js', 'src/champions/sett_lol_vfx.js', 'src/core/controller_casting.js'].map(read).join('\n');
const called = new Set([...code.matchAll(/'(Sett_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
for (const m of code.matchAll(/`Sett_Base_([A-Za-z0-9_]*)\$\{[^}]+\}([A-Za-z0-9_]*)`/g)) for (const x of ['Max', 'Min', 'Edge', 'Center']) if (byName.has(`Sett_Base_${m[1]}${x}${m[2]}`)) called.add(`Sett_Base_${m[1]}${x}${m[2]}`);
const missing = [...called].filter((n) => !byName.has(n));
assert(called.size >= 15 && missing.length === 0, `코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const k of ['Q_Hit', 'Q_Buf_Avatar', 'Q_Buf_Feet', 'Q_Buf_Haste', 'Q_Buf_Hands', 'W_Max_Buf', 'W_Max_Buf_Avatar', 'W_Max_Buf_Shoulders', 'W_Shared_Warning_Player', 'E_cas', 'E_tar_child_hit', 'R_Cas_Body', 'R_Cas_Avatar', 'R_Mis_Trail', 'R_AoE']) assert(called.has('Sett_Base_' + k), `코드가 ${k}를 부른다`);
// 애니메이션 이벤트
assert(d.animEvents && d.animEvents.Spell1_A && d.animEvents.Attack1_Hit, '원작 애니메이션 이벤트(평타·Q 휘두름)');
const rt = read('src/champions/sett_lol_vfx.js');
assert(/\/spell1\/\.test\(ck\) && !\(\(c\._sett && c\._sett\.qUsesRemaining\) > 0\)\) return;/.test(rt), 'Q 휘두름 이벤트는 강화 평타가 남았을 때만(이 게임은 보통 오른손 평타에도 Spell1 클립을 쓴다)');
assert(/emote_\|recall\|taunt\|joke\|dance\|death/.test(rt), '감정 표현·귀환·사망 이벤트는 내지 않는다');
assert(/s\.stop\(!!opts\.stopHard\)/.test(rt), '끌 때 남은 입자까지 지우는 선택(stopHard)');
const cast = read('src/core/controller_casting.js');
// 178차 W: 강한 판 기준·동작·이펙트(원작 애니메이션 bin: Spell2는 투지 바 0.8 이상이면 Spell2_Strong)
const cdSrc = read('src/champions/champion_data.js'), stSrc = read('src/champions/sett.js');
assert(/strongGritPercent: 80/.test(cdSrc) && /\(w\.strongGritPercent \|\| 80\) \/ 100/.test(stSrc) && !/\* 0\.5;/.test(stSrc), 'W 강한 판은 투지 80% 이상(예전 임의 기준 50% 아님)');
const ae = d.animEvents;
assert(!Object.values(ae).flat().some((e) => String(e[0]).startsWith('{')), '해시 이름 애니메이션 이벤트는 정의 이름으로 풀었다');
assert(ae.Spell2_BASE.some((e) => e[0] === 'Sett_Base_W_Min_Swipe') && ae.Spell2_Strong.some((e) => e[0] === 'Sett_Base_W_Max_Swipe') && ae.Spell2_Strong.some((e) => e[0] === 'Sett_Base_W_Max_Warning_Avatar'), 'W 손 빛·강한 판 금빛 몸은 동작 클립 이벤트가 낸다');
assert(/ev\.sett_spell2 = ev\.spell2_base/.test(rt) && /\/_Avatar\$\/\.test\(name\) \? 'model'/.test(rt), '이 게임의 기본 W 클립(Sett_spell2.anm)에 원작 이벤트를 잇고, *_Avatar는 몸에 덧칠');
assert(!/'Sett_Base_W_M(ax|in)_Swipe'/.test(stSrc) && !/W_Max_Buf/.test(stSrc), 'sett.js는 W 손 빛·금빛 몸을 직접 내지 않는다(이중 재생 방지)');
assert(/settStrongClips = [\s\S]{0,120}\['Spell2_Strong'/.test(stSrc) && /dataOverride: settStrongClips \? \{ \.\.\.data, clips: settStrongClips \}/.test(stSrc), '강한 판은 Spell2_Strong 동작');
assert(/_settWhile\(c, 'wGlow', 'Sett_Base_W_Max_Buf_Avatar', 'model', \{\}, \(\) => c\.hp > 0 && settGritStrong\(c\), true\)/.test(rt) && /'Sett_Base_W_Max_Buf', 'unit'/.test(rt), '투지 80% 이상인 동안 몸 금빛(쓰면 바로 끔), 도달 순간 번쩍임');
assert(!ems('Sett_Base_W_Shared_Warning_Player').includes('ground_stack_base6'), 'W 표시의 네모 연기 낱장을 뺐다');
// 칼바람 나락 전용 값
assert(/aram: \{ gritMaxHpPercent: 35, gritSpendPercent: 20 \}/.test(cdSrc), '칼바람 나락: 투지 상한 35%, 투지 비례 20%(원작 ARAM 덮어쓰기)');
const fnSrc = cdSrc.match(/function settWStats\(w\) \{[^\n]+\}/)[0];
const W0 = { gritMaxHpPercent: 50, gritSpendPercent: 25, aram: { gritMaxHpPercent: 35, gritSpendPercent: 20 } };
const onAram = new Function('isAramRulesActive', fnSrc + '; return settWStats;')(() => true)(W0), offAram = new Function('isAramRulesActive', fnSrc + '; return settWStats;')(() => false)(W0);
assert(onAram.gritMaxHpPercent === 35 && onAram.gritSpendPercent === 20 && offAram.gritMaxHpPercent === 50 && offAram.gritSpendPercent === 25, 'settWStats: 칼바람에서만 덮어쓴다');
assert((stSrc.match(/settWStats\(/g) || []).length >= 5 && /settWStats\(cd\.W\)\.gritMaxHpPercent/.test(read('src/core/controller_post_class_helpers.js')), '투지 계산·피해·투지 바가 모두 같은 값을 쓴다');
assert(/_stLolStop\(this, k, k === 'rAvatar'\)/.test(read('src/champions/sett.js')), 'R 금빛 몸은 착지하면 바로 꺼진다');
assert(/'Sett_Base_E_cas', 'fixed', \{ position: ePos, dir: eSide \}\)[\s\S]{0,200}'Sett_Base_E_cas', 'fixed', \{ position: ePos\.clone\(\), dir: eSide\.clone\(\)\.negate\(\) \}/.test(stSrc), 'E는 양옆(오른쪽·왼쪽)으로 낸다');
assert(!/Sett_Base_W_\$\{mx\}_AoE_Mis/.test(cast), 'W 주먹 기운(_Mis)은 W_*_AoE가 자식으로 내므로 따로 내지 않는다');
assert(/c\._settOnBasicAttackHit\(target, ctx\.attackHand, null, !!ctx\.isCritical\)/.test(read('src/champions/sett.js')), '평타 적중(치명타 구분)');
assert(/CHAMPION_CONTROLLER_HOOKS\.sett = \{[\s\S]{0,1200}settLolVfxUpdate\(c\)/.test(read('src/champions/sett.js')) && /settLolStopAll\(this\)/.test(read('src/core/character_controller.js')) && /onDeath\(c\) \{[\s\S]{0,120}settLolStopAll\(c\)/.test(read('src/champions/sett.js')), '매 프레임 상태 확인, 챔피언 교체·사망 때 정리');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/sett_lol_vfx.js') > man.indexOf('src/champions/sett.js'), '빌드 목록에 sett_lol_vfx.js(sett.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['settLolFxNet', 'play'\], \['settLolFxNet', 'stop'\]/.test(net) && /settLolFxNet: typeof settLolFxNet/.test(net), '온라인 복제(settLolFxNet.play/stop)');
console.log(`\n${pass} passed`);
// 180차: Q·패시브·R 원작 대조(sett.bin)
{
  const st = read('src/champions/sett.js'), cdS = read('src/champions/champion_data.js'), g = read('src/core/00_global_constants.js');
  assert(/enhancedWindow: 4, monsterCapPerHit: 400/.test(cdS) && /const qWindow = \(hooks\.empowerQUsesDataWindow && this\._champData\(\)\.Q\.enhancedWindow\) \|\| 6\.0/.test(read('src/core/controller_casting.js')) && /CHAMPION_SKILL_HOOKS\.sett = \{[\s\S]{0,200}empowerQUsesDataWindow: true/.test(st), 'Q 강화 평타 4초(예전 임시 6초), 몬스터 타격당 최대 400');
  assert(/qExpiresAt = performance\.now\(\) \+ \(q\.enhancedWindow \|\| 4\) \* 1000/.test(st) && /c\._settQExpire\(\); \/\/ 180차/.test(st) && /if \(this\._settQExpire\(\)\) return;/.test(st), '4초가 지나면 남은 강화 횟수(추가 피해)도 사라진다');
  assert(/if \(target\.isMonster && q\.monsterCapPerHit\) dmg = Math\.min\(dmg, q\.monsterCapPerHit\)/.test(st), 'Q 몬스터 상한 적용');
  assert(/aramRegenMissingHpStep: 10/.test(cdS) && /isAramRulesActive\(\) && cd\.passive\.aramRegenMissingHpStep\) \|\| 5/.test(st), '패시브 체력 재생: 칼바람은 잃은 체력 10%당');
  const fn = g.match(/function getUnitBonusHealth\(u\) \{[\s\S]*?\n\}/)[0];
  const gb = new Function(fn + '; return getUnitBonusHealth;')();
  assert(gb({ maxHp: 3000, itemBonusMaxHp: 800, bonusMaxHp: 100, runeMaxHp: 65 }) === 965 && gb({ bonusHealth: 0, maxHp: 300 }) === 0 && gb(null) === 0, '추가 체력: 챔피언은 아이템·효과·룬 체력의 합, 허수아비는 bonusHealth');
  assert(/const grabbedBonusHp = getUnitBonusHealth\(seq\.target\)/.test(st) && /const bonusHp = getUnitBonusHealth\(target\)/.test(read('src/champions/leesin.js')) && !/target\.bonusHealth \|\| 0/.test(st + read('src/champions/leesin.js')), 'R(세트·리 신)의 추가 체력 비례 피해가 챔피언에게도 들어간다');
}
console.log(`\n${pass} passed (180차 포함)`);
