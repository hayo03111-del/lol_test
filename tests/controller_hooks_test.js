// 196차(197차: 사망·피격·귀환 controller_lifecycle.js 추가): 캐릭터 본체(character_controller.js)의 챔피언 이름 비교를 각 챔피언 파일의 연결 지점(CHAMPION_CONTROLLER_HOOKS)으로 옮긴 것의 테스트.
// 옮기기 전후 결과가 같은지는 작업 때 브라우저에서 따로 대조했고, 여기서는
//  1) character_controller.js 코드에 챔피언 이름 비교가 다시 생기지 않는지
//  2) 각 챔피언 파일이 연결 지점을 등록했는지
//  3) 공용 코드가 등록된 함수를 제자리에서 부르는지(실제 소스를 VM에 올려 확인)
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
const src = read('src/core/character_controller.js');
const code = src.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"])\/\/.*$/, '$1')).join('\n');
const cmp = code.match(/championId\s*[!=]==?\s*['"]|['"]\s*[!=]==?\s*this\.championId/g) || [];
assert(cmp.length === 0, `character_controller.js 코드에 챔피언 이름 비교가 없다(찾은 수 ${cmp.length})`);
const lifeSrc = read('src/core/controller_lifecycle.js');
const lifeCode = lifeSrc.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"])\/\/.*$/, '$1')).join('\n');
const lifeCmp = lifeCode.match(/championId\s*[!=]==?\s*['"]|['"]\s*[!=]==?\s*this\.championId/g) || [];
assert(lifeCmp.length === 0, `controller_lifecycle.js 코드에 챔피언 이름 비교가 없다(찾은 수 ${lifeCmp.length})`);
assert(!/this\._(renekton|masteryi|morde|nautilus|ashe|leesin|yone|ahri|varus|nautilus|rammus|lux|shen|gwen|aatrox|ornn|olaf|liss|wukong|blitz|sett|nilah|yasuo)\w*\(|settLolStopAll|this\._(varus|sett|nilah|masteryi)\b/.test(lifeCode),
  'controller_lifecycle.js가 챔피언 전용 함수·상태를 직접 건드리지 않는다');
assert(!/this\._(garen|darius|sett|masteryi|morde|renekton|yasuo|yone|vex|ezreal|ahri|varus|ashe|nautilus|leesin|rammus|lux|shen|gwen|aatrox|ornn|blitz|olaf|liss|wukong|nilah)\w*(Update|Tick)\(dt\)/.test(code.slice(code.indexOf('  update(dt) {'))),
  'update(dt)에 챔피언 매 프레임 함수를 직접 부르는 줄이 없다');

// 2) 챔피언 파일마다 등록
const champs = { darius: ['setupBeforeStats', 'clearStaleActionKey', 'update'], garen: ['update'], sett: ['adjustMoveSpeedBuff', 'update'],
  masteryi: ['actionAuthority', 'holdsPendingMove', 'onActionRecoveryComplete', 'slowImmune', 'clearStaleActionKey', 'update'],
  mordekaiser: ['bonusAttackSpeedPercent', 'update'], renekton: ['setupAfterStats', 'bonusAttackRangeLol', 'update'],
  yasuo: ['setupAfterStats', 'setupFinal', 'adjustCrit', 'moveClips', 'update'], yone: ['setupAfterStats', 'adjustCrit', 'update'],
  nilah: ['setupAfterStats', 'actionAuthority', 'bonusAttackSpeedPercent', 'updateBeforeStats'],
  aatrox: ['adjustAttackDamage', 'bonusAttackRangeLol', 'update'], olaf: ['adjustAttackDamage', 'bonusResists', 'adjustMoveSpeedBuff', 'bonusAttackSpeedPercent', 'update'],
  gwen: ['bonusResists', 'bonusAttackRangeLol', 'update'], wukong: ['adjustResists', 'bonusAttackRangeLol', 'update'], ornn: ['adjustResists', 'update'],
  chogath: ['bonusAttackRangeLol'], shen: ['bonusAttackRangeLol', 'update'], varus: ['maxAttackSpeed', 'update'],
  vex: ['update'], ezreal: ['update'], ahri: ['update'], ashe: ['update'], nautilus: ['update'], leesin: ['update'], rammus: ['update'], lux: ['update'], blitzcrank: ['update'], lissandra: ['update'] };
Object.entries({"renekton": ["beforeTakeDamage", "beforeDeathCleanup"], "sett": ["onTakeDamage", "onDeath"], "yasuo": ["recallInterruptIdleClips", "onTakeDamage", "playLocomotion"], "rammus": ["onTakeDamage", "onDeath"], "mordekaiser": ["onTakeDamage", "onDeath"], "masteryi": ["onDeath"], "nautilus": ["onDeath"], "ashe": ["onDeath"], "leesin": ["onDeath"], "yone": ["onDeath"], "ahri": ["onDeath"], "varus": ["blocksRecall", "onDeath"], "lux": ["onDeath"], "shen": ["onDeath"], "gwen": ["onDeath"], "aatrox": ["onDeath"], "ornn": ["onDeath"], "olaf": ["onDeath"], "lissandra": ["onDeath"], "wukong": ["onDeath"], "blitzcrank": ["onDeath"], "nilah": ["onDeath"]}).forEach(([id, ks]) => champs[id].push(...ks)); // 197차
for (const [id, keys] of Object.entries(champs)) {
  const f = read(`src/champions/${id}.js`);
  const i = f.indexOf(`CHAMPION_CONTROLLER_HOOKS.${id} = {`);
  const body = i >= 0 ? f.slice(i, f.indexOf('\n};', i)) : '';
  assert(i >= 0 && keys.every((k) => new RegExp(`\\n  ${k}\\(`).test(body)), `${id}.js가 ${keys.join('·')}를 등록한다`);
}

// 3) 실제 소스를 VM에 올려 공용 코드가 등록된 함수를 부르는지
const ctx = {
  console, performance: { now: () => 1000 }, THREE: {}, Object, Math, JSON, Map, Set, Array, Number, String,
  lolRangeToWorld: (x) => x / 100, getSlowPercent: () => 0.3, getMoveSpeedBuffPercent: () => 0.4, getFlatMoveSpeedBuff: () => 0,
  getAttackSpeedReductionMultiplier: () => 1, getAttackSpeedBuffPercent: () => 0.1, STATE: { DEAD: 'DEAD', RESPAWN: 'RESPAWN', RECALL: 'RECALL' },
};
vm.createContext(ctx);
vm.runInContext(src + '\nthis.CharacterController = CharacterController; this.CHAMPION_CONTROLLER_HOOKS = CHAMPION_CONTROLLER_HOOKS;', ctx);
const H = ctx.CHAMPION_CONTROLLER_HOOKS;
const mk = (id) => { const c = Object.create(ctx.CharacterController.prototype); c.championId = id; c.stats = {}; c._attackRangeBaseWorld = 1; c.actionData = {}; c.state = 'IDLE'; c._isLeeSinCastLock = () => false; return c; };

const plain = mk('nobody');
plain._syncDynamicStats();
assert(plain.stats.slowPercent === 0.3 && Math.abs(plain.stats.percentMoveSpeedBonus - 0.4) < 1e-9 && plain.stats.attackRange === 1 && plain.stats.maxAttackSpeed === 3.003 && Math.abs(plain.stats.bonusAttackSpeedPercent - 0.1) < 1e-9,
  '등록이 없으면 공용 계산 그대로(둔화 0.3, 이동 속도 +40%, 사거리, 공속 상한 3.003)');

H.testChamp = {
  slowImmune: () => true, adjustMoveSpeedBuff: (c, ms) => ms - 0.25, bonusAttackRangeLol: () => 50, maxAttackSpeed: () => 3.33, bonusAttackSpeedPercent: () => 0.2,
  actionAuthority: (c) => (c.currentActionKey === 'tcKey' ? { canMove: true, canAttack: false, canCast: false, canTurn: true, tag: 'hook' } : null),
  holdsPendingMove: (c, key) => key === 'tcKey',
};
const t = mk('testChamp');
t._syncDynamicStats();
assert(t.stats.slowPercent === 0 && Math.abs(t.stats.percentMoveSpeedBonus - 0.15) < 1e-9 && Math.abs(t.stats.attackRange - 1.5) < 1e-9 && t.stats.maxAttackSpeed === 3.33 && Math.abs(t.stats.bonusAttackSpeedPercent - 0.3) < 1e-9,
  '등록한 함수가 둔화 면역·이동 속도·사거리·공속 상한·추가 공속에 들어간다');
t.currentActionKey = 'tcKey';
assert(t.getActionAuthority().tag === 'hook', '챔피언 전용 행동 키 권한은 등록한 함수가 정한다');
t.currentActionKey = 'otherKey';
assert(t.getActionAuthority().tag === undefined, '등록 함수가 null이면 공용 판정');
assert(t._holdsPendingMove('tcKey') === true && t._holdsPendingMove('w') === false && plain._holdsPendingMove('w') === false, '대기 이동을 붙잡는 행동은 등록한 챔피언만');

// 197차: 사망·피격·귀환(controller_lifecycle.js)도 실제 소스를 올려 등록 함수가 제자리에서 불리는지 본다.
const log = [];
Object.assign(ctx, {
  DAMAGE_TYPE: { PHYSICAL: 'p', MAGICAL: 'm' }, getDamageReductionPercent: () => 0, getMagicDamageReductionPercent: () => 0,
  absorbShieldDamage: (c, r) => { log.push('shield'); return r - 10; }, updateBars: () => {}, targetRing: { clear() {} },
  vfx: { spawn() {} }, BASE_UNIT: 1, RESPAWN_WAIT: 5, setTimeout: () => 0, clearTimeout: () => {},
  clearShields: () => log.push('clearShields'), lissandraOnChampionDeath: () => log.push('lissPassive'),
});
ctx.THREE.LoopRepeat = 1; ctx.THREE.LoopOnce = 2; ctx.THREE.Vector3 = function() { this.add = () => this; };
ctx.STATE.IDLE = 'IDLE'; ctx.STATE.MOVE = 'MOVE'; ctx.STATE.ATTACK = 'ATTACK';
vm.runInContext(lifeSrc, ctx);
const mk2 = (id) => {
  const c = mk(id); c.hp = 100; c.passiveState = {}; c._pendingTimeouts = []; c.statusEffects = []; c.root = { position: { clone: () => ({ add: () => 0 }) } };
  c.actionData = { death: { clips: [] }, recall: { clips: [] } }; c.played = [];
  c.setState = function(st) { this.state = st; }; c.playFirstAvailable = function(clips) { this.played.push(clips); return null; };
  c._idleClips = () => ['Idle']; c._moveClips = () => ['Run']; c._clearActionTimers = () => log.push('clearTimers'); c.recomputeStats = () => {};
  return c;
};
H.lifeChamp = {
  beforeTakeDamage: () => log.push('before'), onTakeDamage: (c, loss) => log.push('onTake:' + loss),
  beforeDeathCleanup: () => log.push('beforeDeath'), onDeath: () => log.push('onDeath'),
  recallInterruptIdleClips: () => ['MyIdle'], blocksRecall: () => true,
  playLocomotion: (c, moving) => { log.push('loco:' + moving); return !moving; },
};
const L = mk2('lifeChamp');
L.state = 'RECALL'; L.cancelRecall = () => true;
L.takeDamage(30);
assert(log.join(',') === 'before,shield,onTake:20' && L.hp === 80 && L.played[0][0] === 'MyIdle',
  '피격: 감소 계산 전 beforeTakeDamage, 보호막 흡수 뒤 실제 체력 손실로 onTakeDamage, 귀환 끊김 대기 클립');
log.length = 0; L.state = 'IDLE'; L.takeDamage(500);
assert(log.join(',') === 'before,shield,onTake:80,beforeDeath,clearTimers,onDeath,lissPassive,clearShields' && L.state === 'DEAD',
  '사망: 타이머 정리 전 beforeDeathCleanup, 정리 뒤·효과 제거 전 onDeath, 그 다음 리산드라 패시브');
const P = mk2('nobody'); P.state = 'RECALL'; P.cancelRecall = () => true; log.length = 0; P.takeDamage(5);
assert(log.join(',') === 'shield' && P.played[0][0] === 'Idle', '등록이 없으면 공용 대기 클립·피격 처리만');
log.length = 0; L.state = 'IDLE'; L.played = []; L.targetPos = null; L._returnToLocomotion();
assert(log.join(',') === 'loco:false' && L.played.length === 0 && L.state === 'IDLE', '이동·대기 복귀: 훅이 참이면 공용 클립을 틀지 않는다');
log.length = 0; L.targetPos = {}; L._returnToLocomotion();
assert(log.join(',') === 'loco:true' && L.played[0][0] === 'Run' && L.state === 'MOVE', '훅이 거짓이면 공용 이동 클립');
P.targetPos = null; P.played = []; P.state = 'IDLE'; P._returnToLocomotion();
assert(P.played[0][0] === 'Idle', '등록이 없으면 공용 대기 클립');

console.log(`\n${pass} passed`);
