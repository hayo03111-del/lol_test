// 189차: 챔피언별 시전 입력 규칙(CHAMPION_CAST_RULES, src/core/controller_casting.js) 테스트.
// 예전엔 castAbility 안의 if (championId === ...) 사슬이었던 규칙을 표로 옮겼다. 표의 각 규칙이 실제 입력 경로
// (_castAbilityImpl·_approachCanCast·_resumeAfterAction)에서 그대로 동작하는지 확인한다.
// controller_casting.js만 VM에 올리고, 컨트롤러의 나머지 메서드는 호출 기록만 남기는 가짜로 둔다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}

let now = 1000;
const flags = { cc: false, rooted: false, silenced: false, ornnRecast: false, inRange: true };
const ctx = {
  performance: { now: () => now }, console: { log() {}, warn() {}, error: console.error },
  STATE: { DEAD: 'DEAD', RESPAWN: 'RESPAWN', RECALL: 'RECALL', IDLE: 'IDLE', MOVE: 'MOVE', ATTACK: 'ATTACK', CHANNEL: 'CHANNEL' },
  isCrowdControlled: () => flags.cc, isRooted: () => flags.rooted, isSilenced: () => flags.silenced,
  showSkillToast: () => {}, ornnRRecastable: () => flags.ornnRecast, isInRange: () => flags.inRange,
  THREE: { Vector3: class { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } lengthSq() { return this.x * this.x + this.z * this.z; } normalize() { return this; } } },
  CharacterController: function () {},
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/core/controller_casting.js'), 'utf8')
  + '\nthis.CC = CharacterController; this.RULES = CHAMPION_CAST_RULES;', ctx);

// 컨트롤러 뼈대: 호출을 log에 남긴다. o로 상태를 정한다.
function ctrl(championId, o = {}) {
  const log = [];
  const c = Object.create(ctx.CC.prototype);
  Object.assign(c, {
    log, championId, state: o.state || 'IDLE', hp: 100, mp: 100,
    currentActionKey: o.key || null, currentPhase: o.phase || null, phaseCancelable: !!o.cancelable,
    currentTarget: o.target || null, pendingMove: null, pendingCast: null, _dashState: null, actionData: {},
    skillLevels: { Q: 1, W: 1, E: 1, R: 1 }, root: { position: { x: 0, z: 0 } },
    _vex: { dashActive: false, recastTarget: null, recastReadyUntil: 0 }, _ahri: { rCharges: 0, rReadyUntil: 0 },
    _masteryi: { alpha: false }, _varus: { qCharge: null }, _nilah: { eDash: false, eCharges: 0 },
    sequencePlayer: { isPlaying: false },
    _dispatchCast: (s) => log.push('cast ' + s),
    _canAffordAbility: () => o.afford !== false,
    _payCost: (s) => log.push('cost-blocked ' + s),
    _clearActionTimers: () => log.push('clear'),
    _masteryiEndMeditate: (why) => log.push('endMeditate ' + why),
    _varusReleaseQ: () => log.push('varusRelease'),
    _endEChannel: () => log.push('endEChannel'),
    _resumeAfterAction: () => log.push('resume'),
    setState: () => {}, faceDirectionInstant: () => {},
    canStartNewAction: () => o.canStart !== false, _isMovementAbility: () => !!o.movement,
    _champData: () => ({ R: { range: 400 } }),
  }, o.fields || {});
  return c;
}
const run = (c, slot) => { c._castAbilityImpl(slot, { x: 1, z: 1 }); return c.log.join(' | '); };
const reset = () => Object.assign(flags, { cc: false, rooted: false, silenced: false, ornnRecast: false, inRange: true });

// 표 모양: 알려진 칸 이름만 쓴다(오타 방지).
{
  const allowed = new Set(['bypassAll', 'bypassGate', 'beforeGate', 'basicAttackKeyPrefix', 'skillCancelsBasicAttack', 'afterAttackCheck', 'approachCanCast', 'clearStaleAction']);
  const bad = [];
  for (const [id, r] of Object.entries(ctx.RULES)) {
    for (const k of Object.keys(r)) if (!allowed.has(k)) bad.push(`${id}.${k}`);
    for (const t of [r.bypassAll, r.bypassGate]) if (t) for (const [s, v] of Object.entries(t)) {
      if (!['Q', 'W', 'E', 'R'].includes(s) || !(v === true || typeof v === 'function')) bad.push(`${id}.${s}`);
    }
  }
  assert(bad.length === 0, `규칙 표: 알려진 칸 이름과 Q/W/E/R만 쓴다 ${bad.join(',')}`);
}

// 1단계 bypassAll: 올라프 R은 기절 중에도, W는 기절이 아닐 때만 게이트 없이.
reset(); flags.cc = true;
assert(run(ctrl('olaf'), 'R') === 'cast R', '올라프 R: 기절 중에도 시전');
assert(run(ctrl('olaf'), 'W') === '', '올라프 W: 기절 중에는 막힘');
assert(run(ctrl('garen'), 'W') === '', '다른 챔피언: 기절 중이면 게이트 우회 스킬도 막힘');
reset();
assert(run(ctrl('olaf', { canStart: false, key: 'fooQ', phase: 'ACTIVE' }), 'W') === 'cast W', '올라프 W: 다른 행동 중에도 바로');

// 속박 중 이동 스킬은 게이트 우회 규칙보다 먼저 막힌다.
reset(); flags.rooted = true;
assert(run(ctrl('gwen', { movement: true }), 'E') === '', '속박: 이동 스킬은 우회 규칙이 있어도 막힘');
assert(run(ctrl('gwen'), 'W') === 'cast W', '속박: 이동 스킬이 아니면 그대로');
reset();

// 3단계 bypassGate: 다른 행동 중(게이트 닫힘)에도 바로 시전되는 칸.
const busy = { canStart: false, key: 'fooQ', phase: 'ACTIVE' };
for (const [id, slots] of [['garen', 'QW'], ['sett', 'Q'], ['darius', 'W'], ['mordekaiser', 'W'], ['ashe', 'Q'], ['nautilus', 'W'],
  ['rammus', 'QW'], ['shen', 'QW'], ['gwen', 'WER'], ['aatrox', 'ER'], ['wukong', 'QR'], ['blitzcrank', 'WE'], ['varus', 'W'],
  ['ahri', 'W'], ['masteryi', 'ER'], ['lissandra', 'W']]) {
  const ok = [...slots].every((s) => run(ctrl(id, busy), s) === `cast ${s}`);
  assert(ok, `${id} ${slots}: 행동 게이트 없이 바로 시전`);
}
// 우회 규칙이 없는 칸은 선입력으로 기억한다(공용 규칙).
{
  const c = ctrl('sett', busy); run(c, 'E');
  assert(c.log.length === 0 && c.pendingCast && c.pendingCast.slot === 'E', '우회 규칙 없는 칸: 시전 중이면 선입력으로 기억');
}
// 조건부 우회: 조건이 참일 때만.
{
  const on = (id, slot, fields, key) => run(ctrl(id, { ...busy, key: key || busy.key, fields }), slot) === `cast ${slot}`;
  assert(on('vex', 'R', { _vex: { dashActive: false, recastTarget: {}, recastReadyUntil: now + 1 } })
    && !on('vex', 'R', { _vex: { dashActive: false, recastTarget: {}, recastReadyUntil: now - 1 } }), '벡스 R: 재시전 창 안에서만');
  assert(on('ahri', 'R', { _ahri: { rCharges: 1, rReadyUntil: now + 1 } }) && !on('ahri', 'R', { _ahri: { rCharges: 0, rReadyUntil: now + 1 } }),
    '아리 R: 남은 돌진이 있고 창 안일 때만');
  assert(on('lissandra', 'E', { _liss: { claw: {} } }) && !on('lissandra', 'E', { _liss: { claw: null } }), '리산드라 E: 갈퀴가 날아가는 동안만');
  assert(on('lux', 'E', { _lux: { zone: {} } }) && !on('lux', 'E', { _lux: { zone: null } }), '럭스 E: 특이점이 있을 때만');
  assert(on('renekton', 'W', null, 'renektonQ') && !on('renekton', 'W'), '레넥톤 W: Q 직후에만');
  assert(on('nilah', 'R', { _nilah: { eDash: true } }, 'nilahE') && !on('nilah', 'R', { _nilah: { eDash: false } }, 'nilahE'), '닐라 R: E 돌진 중에만');
}

// beforeGate
{
  const c = ctrl('varus', { ...busy, key: 'varusQCharge', fields: { _varus: { qCharge: { dir: null } } } });
  assert(run(c, 'Q') === 'varusRelease' && c._varus.qCharge.dir, '바루스: 충전 중 Q 재입력 = 커서 방향으로 발사');
}
{
  const yi = (o) => ctrl('masteryi', o);
  assert(run(yi({ key: 'masteryiW', phase: 'ACTIVE' }), 'W') === 'clear | endMeditate cancelled', '마스터 이: 명상 중 W = 비용 없이 취소');
  assert(run(yi({ key: 'masteryiW', phase: 'ACTIVE' }), 'Q') === 'clear | endMeditate cast | cast Q', '마스터 이: 명상 중 Q = 명상 끊고 Q');
  assert(run(yi({ key: 'masteryiW', phase: 'ACTIVE', afford: false }), 'Q') === 'cost-blocked Q', '마스터 이: 명상 중 Q를 못 쓰면 명상 유지');
  const c = yi({ key: 'attack1', phase: 'STARTUP' });
  assert(run(c, 'W') === '' && c._masteryi.pendingWAfterHit === true, '마스터 이: 평타 적중 전 W는 적중 뒤로 예약');
  assert(run(yi({ key: 'attack1', phase: 'RECOVERY' }), 'W') === 'clear | cast W', '마스터 이: 평타 후딜 중 W는 평타를 끊고 시전');
}
assert(run(ctrl('renekton', { key: 'renektonW', phase: 'RECOVERY' }), 'R') === 'clear | cast R', '레넥톤: W 후딜을 R로 끊음');
assert(run(ctrl('renekton', { key: 'renektonW', phase: 'RECOVERY', afford: false }), 'R') === 'cost-blocked R', '레넥톤: R을 못 쓰면 W 후딜 유지');
flags.ornnRecast = true;
{
  const c = ctrl('ornn', { key: 'ornnE', phase: 'ACTIVE' });
  assert(run(c, 'R') === '' && c.pendingCast && c.pendingCast.slot === 'R', '오른 R 재시전: 다른 스킬 도중이면 기억');
  assert(run(ctrl('ornn', busy), 'R') === 'cast R', '오른 R 재시전: 그 밖엔 바로');
}
reset();

// 4단계 평타 판정·평타 끊기
assert(run(ctrl('renekton', { canStart: false, key: 'renektonAA1', phase: 'STARTUP' }), 'E') === 'clear | cast E', '레넥톤: renektonAA도 평타로 보고 스킬이 평타를 끊음');
assert(run(ctrl('darius', { canStart: false, key: 'attack1', phase: 'STARTUP' }), 'Q') === 'clear | cast Q', '다리우스: 평타 중 스킬이 평타를 끊음');
assert(run(ctrl('darius', { canStart: false, key: 'attack1', phase: 'STARTUP', afford: false }), 'Q') === 'cost-blocked Q', '다리우스: 못 쓰는 스킬이면 평타 유지');
{
  const c = ctrl('ezreal', { canStart: false, key: 'attack1', phase: 'STARTUP' }); run(c, 'Q');
  assert(c.log.length === 0 && c.pendingCast && c.pendingCast.slot === 'Q', '평타 끊기 규칙이 없는 챔피언: 평타 뒤로 예약');
}

// 5단계 afterAttackCheck
assert(run(ctrl('yasuo', { canStart: false, key: 'yasuoE', phase: 'ACTIVE' }), 'R') === 'cast R', '야스오: E 돌진 중 R');
assert(run(ctrl('yasuo', { canStart: false, key: 'yasuoE', phase: 'ACTIVE' }), 'Q') === 'cast Q', '야스오: E 돌진 중 Q');
assert(run(ctrl('garen', { key: 'eChannel', phase: 'ACTIVE', target: { hp: 10 } }), 'R') === 'endEChannel | cast R', '가렌: E 회전 중 R은 회전을 끝내고 일반 경로로');
flags.inRange = false;
assert(run(ctrl('garen', { canStart: false, key: 'eChannel', phase: 'ACTIVE', target: { hp: 10 } }), 'R') === '', '가렌: R 사거리 밖이면 회전 유지');
reset();
assert(run(ctrl('nilah', { canStart: false, key: 'nilahE', phase: 'ACTIVE' }), 'Q') === 'cast Q', '닐라: E 돌진 중 Q를 겹쳐 씀');
assert(run(ctrl('nilah', { canStart: false, key: 'attack1', phase: 'RECOVERY' }), 'E') === 'clear | cast E | resume', '닐라: 평타 후딜 중 E = 평캔');
{
  const c = ctrl('nilah', { canStart: false, key: 'attack1', phase: 'STARTUP' }); run(c, 'Q');
  assert(c.log.length === 0 && c.pendingCast && c.pendingCast.slot === 'Q', '닐라: 평타 적중 전 Q는 적중 뒤로 예약');
}

// approachCanCast
assert(ctrl('nilah', { fields: { _nilah: { eCharges: 0 } } })._approachCanCast('E') === false
  && ctrl('nilah', { fields: { _nilah: { eCharges: 1 } } })._approachCanCast('E') === true, '걸어가기: 닐라 E는 충전이 있을 때만');
assert(ctrl('yasuo', { fields: { _yasuoETargetLockLeft: () => 1 } })._approachCanCast('E') === false, '걸어가기: 야스오 E 같은 대상 대기 중이면 안 감');
{
  const d = ctrl('darius', { afford: false, fields: { _rRecastReadyUntil: now + 1, mp: 50, _skillCostFor: () => ({ mana: 40 }) } });
  assert(d._approachCanCast('R') === true, '걸어가기: 다리우스 R 재시전 창에서는 마나만 봄');
  assert(ctrl('darius', { afford: false })._approachCanCast('R') === false, '걸어가기: 그 밖엔 공용 판정');
}

// clearStaleAction(_resumeAfterAction의 선입력 재평가)
for (const [id, key, fields] of [['darius', 'qChain', {}], ['masteryi', 'masteryiQ', {}]]) {
  const c = ctrl(id, { canStart: false, key, fields });
  c.pendingCast = { slot: 'W', at: now };
  c.castAbility = (s) => c.log.push('recast ' + s);
  c._commitMove = () => {}; c._tryEngageTarget = () => {}; c._returnToLocomotion = () => c.log.push('loco');
  delete c._resumeAfterAction;
  c._resumeAfterAction();
  assert(c.log.join(' | ') === 'recast W' && c.currentActionKey === null, `선입력: ${id} ${key}가 남아 있으면 정리하고 다시 시전`);
}
