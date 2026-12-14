// 200차: 행동 데이터(action_timing.js buildActionData)의 챔피언별 클립 선택을 각 챔피언 파일의 연결 지점
// (CHAMPION_ACTION_DATA_HOOKS)으로 옮긴 것의 테스트. 옮기기 전후 27명의 행동 데이터가 같은지는 작업 때 브라우저에서
// 따로 대조했고, 여기서는
//  1) action_timing.js 코드에 챔피언 이름 비교가 다시 생기지 않는지
//  2) 각 챔피언 파일이 연결 지점을 등록했는지
//  3) 실제 소스를 VM에 올려 가짜 GLB 클립 목록으로 행동 데이터를 만들어 보고, 등록한 함수가 제자리에서 쓰이는지
// 를 지킨다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

let pass = 0;
function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else { pass++; console.log('ok:', msg); }
}

// 1) 주석을 뺀 코드에 championId 비교가 없다
const src = read('src/core/action_timing.js');
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"])\/\/.*$/, '$1')).join('\n');
const cmp = code.match(/championId\s*[!=]==?\s*['"]|['"]\s*[!=]==?\s*[\w.]*championId/g) || [];
assert(cmp.length === 0, `action_timing.js 코드에 챔피언 이름 비교가 없다(찾은 수 ${cmp.length})`);
assert(!/championAbilityDatabase\.\w+|'(sett|yasuo|yone|wukong|nilah|mordekaiser)'/.test(code), 'action_timing.js가 특정 챔피언의 DB 칸·이름을 직접 쓰지 않는다');

// 2) 챔피언 파일마다 등록
const champs = {
  yasuo: ['attackClips', 'adjust'], yone: ['attackClips', 'adjust'], nilah: ['adjust'], nautilus: ['attackClips'], leesin: ['attackClips', 'adjust'],
  ezreal: ['attackClips', 'adjust'], ahri: ['attackClips', 'adjust'], varus: ['attackClips', 'adjust'], ashe: ['attackClips', 'adjust'],
  gwen: ['attackClips', 'adjust'], aatrox: ['attackClips', 'adjust'], ornn: ['attackClips', 'adjust'],
  sett: ['handClips', 'singleClipAttackKeys', 'afterAttacks'], wukong: ['adjust'], mordekaiser: ['qDirectionalClips', 'adjust'],
};
for (const [id, keys] of Object.entries(champs)) {
  const f = read(`src/champions/${id}.js`);
  const i = f.indexOf(`CHAMPION_ACTION_DATA_HOOKS.${id} = {`);
  const body = i >= 0 ? f.slice(i, f.indexOf('\n};', i)) : '';
  assert(i >= 0 && keys.every((k) => new RegExp(`\\n  ${k}[(:]`).test(body)), `${id}.js가 ${keys.join('·')}를 등록한다`);
}

// 3) 실제 소스를 VM에 올려 행동 데이터를 만들어 본다
const ctx = { console: { log() {} }, Object, Math, JSON, Array, Number, String, Set, Map };
vm.createContext(ctx);
vm.runInContext([
  'src/core/00_global_constants.js', 'src/champions/champion_ability_database.js', 'src/animation/attack_sequence.js',
  'src/core/skill_timing_database.js', 'src/core/action_timing.js',
].map(read).join('\n') + '\nthis.buildActionData = buildActionData; this.H = CHAMPION_ACTION_DATA_HOOKS;', ctx);
// 챔피언 파일은 무거워 통째로 올리지 않고, 등록 블록만 잘라 올린다.
for (const id of Object.keys(champs)) {
  const f = read(`src/champions/${id}.js`);
  const i = f.indexOf(`CHAMPION_ACTION_DATA_HOOKS.${id} = {`);
  vm.runInContext(f.slice(i, f.indexOf('\n};', i) + 3), ctx);
}
const mkResolver = (clips, roles = {}) => {
  const byName = Object.fromEntries(clips.map((n) => [n, { name: n, duration: 1 }]));
  return { clipByName: (n) => byName[n] || null, namesFor: (role) => roles[role] || [] };
};
const mkAbility = (id, roles = {}) => ({ championId: id, namesFor: (r) => roles[r] || [], directionalNamesFor: () => ['Spell1_Torun_L'] });
const genericRoles = { attack: ['Attack1_ToIdle', 'Attack1', 'Attack2'], idle: ['Attack1_ToIdle', 'Idle1'], move: ['Run_To_Idle', 'Run'] };

const plain = ctx.buildActionData(mkResolver(['Attack1', 'Attack2', 'Idle1', 'Run', 'Attack1_ToIdle', 'Run_To_Idle'], genericRoles), mkAbility('nobody'));
assert(plain.attack1.clips[0] === 'Attack1_ToIdle' && plain.idle.clips[0] === 'Attack1_ToIdle' && plain.move.clips[0] === 'Run_To_Idle' && plain.qLeft.clips[0] === 'Spell1_Torun_L',
  '등록이 없으면 자동 채점 결과 그대로');

const ahri = ctx.buildActionData(mkResolver(['Attack1', 'Attack2', 'Idle1', 'Run', 'Attack1_ToIdle', 'Run_To_Idle'], genericRoles), mkAbility('ahri'));
assert(ahri.attack1.clips[0] === 'Attack1' && ahri.attack2.clips[0] === 'Attack2' && ahri.idle.clips.join() === 'Idle1' && ahri.move.clips.join() === 'Run',
  'DB 평타·대기·이동 고정(아리)');

const sett = ctx.buildActionData(mkResolver(['Attack1_Hit', 'Attack2_Hit', 'Spell1_B', 'Idle1', 'Run'], { attack: ['Attack2_Hit', 'Attack1_Hit'] }), mkAbility('sett'));
assert(sett.attack1.clips.join() === 'Attack2_Hit' && sett.attack2.clips.join() === 'Spell1_B', '세트 왼손 Attack2_Hit·오른손 Spell1_B, 손마다 클립 1개');
const handPlain = ctx.buildActionData(mkResolver(['Attack1_Hit', 'Attack2_Hit', 'Spell1_B'], { attack: ['Attack2_Hit', 'Attack1_Hit'] }), mkAbility('nobody'));
assert(handPlain.attack1.clips[0] === 'Attack1_Hit' && handPlain.attack1.clips.length > 1, '다른 챔피언은 기본 손 순서(Attack1_Hit 먼저)와 폴백 후보');

const morde = ctx.buildActionData(mkResolver(['Spell1']), mkAbility('mordekaiser'));
assert(['qLeft', 'qRight', 'qForward', 'qBack'].every((k) => morde[k].clips.join() === 'Spell1'), '모데카이저 방향별 Q는 모두 Spell1');
// 208차: Spell1에서 철퇴가 땅에 닿는 0.80초가 판정 0.5초에 오도록 빠르게 튼다
assert(['qLeft', 'qRight', 'qForward', 'qBack'].every((k) => Math.abs(morde[k].timeScale - 1.6) < 1e-6 && Math.abs(morde[k].startup - 0.5) < 1e-6), '모데카이저 Q 클립 1.6배(철퇴 닿는 순간 = 판정 0.5초)');
const notMorde = ctx.buildActionData(mkResolver(['Spell1']), mkAbility('nobody'));
assert(notMorde.qForward.timeScale === 1, '다른 챔피언 Q 클립 빠르기는 그대로');

const wk = ctx.buildActionData(mkResolver(['Spell3', 'Attack1'], { attack: ['Attack1'], crit: ['Crit'] }), mkAbility('wukong'));
assert(wk.crit.clips.join() === 'Spell3', '오공 치명타 평타는 Spell3');

const yasuo = ctx.buildActionData(mkResolver(['Attack2', 'Attack1', 'Attack3', 'Attack4', 'Idle1_Raw', 'Idle1_IN_Raw'], { attack: ['Attack2', 'Attack1'], idle: ['Idle1_IN_Raw'] }), mkAbility('yasuo'));
assert(yasuo.attack1.clips[0] === 'Attack1' && yasuo.idle.clips.join() === 'Idle1_Raw', '야스오 평타 Attack1부터·대기 Idle1_Raw');

console.log(`\n${pass} passed`);
