// 260차 다이애나(diana.js) 테스트: 수치, 패시브(공격 속도·중첩·베기·평타 동작), Q 곡선 검기·폭발·달빛, W 보호막·구체·다시 얹기·재사용 대기시간,
// E 돌진·달빛 거두기·재사용 대기시간 초기화, R 끌어당김·둔화·달빛 낙하(챔피언 수). 하네스는 wukong_test.js와 같다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

let now = 1000000;
let timers = [];
let timerSeq = 0;
function fakeSetTimeout(fn, ms) { const id = ++timerSeq; timers.push({ id, fn, at: now + Math.max(0, ms || 0) }); return id; }
function fakeClearTimeout(id) { timers = timers.filter((t) => t.id !== id); }
function advance(ms) {
  const end = now + ms;
  for (;;) {
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0];
    if (!t || t.at > end) break;
    timers.shift();
    now = Math.max(now, t.at);
    t.fn();
  }
  now = end;
}

class Vector3 {
  constructor(x=0,y=0,z=0){this.x=x;this.y=y;this.z=z;}
  clone(){return new Vector3(this.x,this.y,this.z);}
  set(x,y,z){this.x=x;this.y=y;this.z=z;return this;}
  copy(v){this.x=v.x;this.y=v.y;this.z=v.z;return this;}
  add(v){this.x+=v.x;this.y+=v.y;this.z+=v.z;return this;}
  sub(v){this.x-=v.x;this.y-=v.y;this.z-=v.z;return this;}
  subVectors(a,b){this.x=a.x-b.x;this.y=a.y-b.y;this.z=a.z-b.z;return this;}
  addScaledVector(v,s){this.x+=v.x*s;this.y+=v.y*s;this.z+=v.z*s;return this;}
  multiplyScalar(s){this.x*=s;this.y*=s;this.z*=s;return this;}
  divideScalar(s){return this.multiplyScalar(1/s);}
  setY(y){this.y=y;return this;}
  length(){return Math.hypot(this.x,this.y,this.z);}
  lengthSq(){return this.x*this.x+this.y*this.y+this.z*this.z;}
  normalize(){const l=this.length()||1;this.x/=l;this.y/=l;this.z/=l;return this;}
  dot(v){return this.x*v.x+this.y*v.y+this.z*v.z;}
  distanceTo(v){return Math.hypot(this.x-v.x,this.y-v.y,this.z-v.z);}
  distanceToSquared(v){const d=this.distanceTo(v);return d*d;}
  applyQuaternion(){return this;}
  lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this;}
}
const stubs = {
  performance: { now: () => now },
  console: { log() {}, warn() {}, error: console.error },
  setTimeout: fakeSetTimeout, clearTimeout: fakeClearTimeout, clearInterval: () => {},
  controller: null,
  PLAYER_TEAM: 'BLUE', ENEMY_TEAM: 'RED',
  getArmorShredPercent: () => 0, getMagicDamageReductionPercent: () => 0, getMrShredFlat: () => 0,
  itemSystemTick: () => {}, updateBars: () => {}, updateSkillUI: () => {}, refreshUnitCcTags: () => {},
  updateExpUI: () => {}, showSkillToast: () => {},
  damageEnemy: (enemy, dmg) => {
    const floor = enemy.isTrainingDummy ? Math.max(1, Math.round(enemy.maxHp * 0.02)) : 0;
    enemy.hp = Math.max(floor, enemy.hp - dmg);
  },
  placedDummies: [],
  vfx: { spawn: () => {} },
  document: { getElementById: () => null },
  window: {},
  THREE: { Vector3, LoopOnce: 2200, LoopRepeat: 2201, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } },
};
// 미니언 피해 진입점(exp_level_system.js)은 무거워 로드하지 않는다 - 마법 저항 0인 미니언에게 넘어온 원래 피해를 그대로 깎는다.
stubs.applyDamageToMinion = (m, r) => { const d = r.rawDamage || 0; m.hp -= d; return d; };
const context = vm.createContext(stubs);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
vm.runInContext([
  'src/core/00_global_constants.js', 'src/core/01_status_effect_system.js', 'src/core/shield_system.js', 'src/core/01_hit_detection.js',
  'src/core/skill_timing_database.js',
  'src/champions/champion_data.js', 'src/champions/champion_ability_database.js',
  'src/core/character_controller.js', 'src/core/controller_movement.js', 'src/core/controller_combat.js',
  'src/core/controller_casting.js', 'src/core/controller_lifecycle.js',
  'src/champions/garen.js', 'src/champions/darius.js', 'src/champions/masteryi.js',
  'src/champions/leesin.js', 'src/champions/nautilus.js', 'src/champions/yasuo.js', 'src/champions/yone.js',
  'src/champions/lissandra.js', 'src/champions/wukong.js', 'src/champions/diana.js',
].map(read).join('\n') + `
this.CharacterController = CharacterController;
this.CHAMPION_DATA = CHAMPION_DATA;
this.CHAMPION_ATTACK_HOOKS = CHAMPION_ATTACK_HOOKS;
this.CHAMPION_CONTROLLER_HOOKS = CHAMPION_CONTROLLER_HOOKS;
this.CHAMPION_CAST_RULES = CHAMPION_CAST_RULES;
this.CHAMPION_DIRECT_CASTS = CHAMPION_DIRECT_CASTS;
this.lolRangeToWorld = lolRangeToWorld;
this.setController = (c) => { controller = c; };
this.getShieldById = getShieldById; this.tickShields = tickShields;
this.dianaHermitePoints = dianaHermitePoints; this.dianaCleaveBase = dianaCleaveBase;
`, context);

const { CharacterController, CHAMPION_DATA, CHAMPION_ATTACK_HOOKS, CHAMPION_CONTROLLER_HOOKS, CHAMPION_CAST_RULES, CHAMPION_DIRECT_CASTS,
  lolRangeToWorld, setController, getShieldById, dianaHermitePoints, dianaCleaveBase } = context;
const L = lolRangeToWorld;
function makeChamp(overrides = {}) {
  const c = Object.create(CharacterController.prototype);
  Object.assign(c, {
    championId: 'diana', team: 'BLUE', isChampion: true,
    root: { position: new Vector3(0, 0, 0), quaternion: {}, rotation: { y: 0 } },
    hp: 1000, maxHp: 2000, mp: 1000, maxMp: 1000, shield: 0, statusEffects: [],
    champLevel: 1, skillLevels: { Q: 1, W: 1, E: 1, R: 1 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 100, abilityPower: 0, armor: 30, magicResist: 30, attackRange: 1.5, critChance: 0, critMultiplier: 1.75, baseAttackSpeed: 0.625, bonusAttackSpeedPercent: 0 },
    itemBonusAD: 0, bonusAD: 0, bonusArmor: 0, bonusMr: 0,
    itemHealingReceivedBonusPercent: 0, itemShieldReceivedBonusPercent: 0,
    collisionRadius: 0.5, attackOverrides: [], subStates: {}, _transientMoveClipNames: new Set(),
    abilityResolver: { championId: 'diana' },
    passiveState: { lastDamageTakenAt: 0, lastEnemySkillHitAt: 0 },
    state: 'IDLE', currentActionKey: null, currentPhase: null, currentTarget: null, targetPos: null,
    pendingMove: null, pendingCast: null, moveDir: new Vector3(0, 0, 0),
    _actionTimers: [], _actionSerial: 0, played: [],
    clips: ['Spell1', 'Spell2', 'Spell3', 'Spell4', 'Attack1', 'Attack2', 'Attack3', 'Idle1', 'Run_Base'].map((name) => ({ name, duration: 1 })),
    playFirstAvailable(names) { this.played.push(names[0]); },
    resolveClip(names) { return this.clips.find((x) => names.includes(x.name)) || null; },
    findAnimation(name) { return this.clips.find((c2) => c2.name === name) || null; },
    faceDirectionInstant() {}, setState(s) { this.state = s; }, recomputeStats() {},
    _resumeAfterAction() { this.resumed = (this.resumed || 0) + 1; this.currentActionKey = null; },
    _returnToLocomotion() {},
  }, overrides);
  c._freshChampionStates();
  setController(c);
  return c;
}
function makeEnemy(x, z, overrides = {}) {
  const pos = new Vector3(x, 0, z);
  return Object.assign({ isChampion: true, team: 'RED', hp: 3000, maxHp: 3000, armor: 0, magicResist: 0, statusEffects: [], collisionRadius: 0.5, mesh: { position: pos }, root: { position: pos } }, overrides);
}
stubs.scene = { add() {}, remove() {} };
stubs.abilityHasteCooldown = (c, cd) => cd;
const fakeObj = () => ({ position: new Vector3(), rotation: { x: 0, y: 0 }, traverse() {}, parent: null });
context._dianaMakeOrb = () => fakeObj();
context._dianaMakeRing = () => fakeObj();
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._dianaUpdate(dt); } };
const statusOf = (u, id) => (u.statusEffects || []).find((x) => x.id === id && x.expiresAt > now);
const D = CHAMPION_DATA.diana;

// 데이터(게임 데이터·위키 값)
{
  assert(D.stats.hp === 640 && D.stats.ad === 57 && D.stats.range === 150 && D.stats.moveSpeed === 345, '다이애나 기본 능력치');
  assert(D.Q.damageByLevel.join() === '70,105,140,175,210' && D.Q.range === 900 && D.Q.cooldown.join() === '8,7.5,7,6.5,6', 'Q 수치');
  assert(D.R.radius === 475 && D.R.damageByLevel.join() === '200,300,400' && D.R.cooldown.join() === '100,90,80', 'R 수치');
  assert(CHAMPION_DIRECT_CASTS.diana && ['Q', 'W', 'E', 'R'].every((s) => typeof CHAMPION_DIRECT_CASTS.diana[s] === 'function'), '네 스킬 모두 직접 시전');
  assert(CHAMPION_CAST_RULES.diana.bypassGate.Q({ currentActionKey: 'dianaE' }) && !CHAMPION_CAST_RULES.diana.bypassGate.Q({ currentActionKey: 'dianaQ' }), 'E 돌진 중에만 Q·R이 행동 잠금을 넘는다');
}
// 패시브 공격 속도: 15% → 35%(레벨 보간), 스킬 사용 뒤 5초 동안 3배
{
  const c = makeChamp();
  const h = CHAMPION_CONTROLLER_HOOKS.diana;
  assert(near(h.bonusAttackSpeedPercent(c), 0.15), '1레벨 추가 공격 속도 15%');
  c.champLevel = 18; assert(near(h.bonusAttackSpeedPercent(c), 0.35), '18레벨 추가 공격 속도 35%');
  c.champLevel = 1; c._dianaOnAbilityCast(); assert(near(h.bonusAttackSpeedPercent(c), 0.45), '스킬 사용 뒤 3배(45%)');
  advance(5010); assert(near(h.bonusAttackSpeedPercent(c), 0.15), '5초 뒤 원래대로');
}
// 베기 피해(레벨 구간별 증가량)
{
  const p = D.passive;
  assert(dianaCleaveBase(p, 1) === 20 && dianaCleaveBase(p, 6) === 45 && dianaCleaveBase(p, 7) === 55 && dianaCleaveBase(p, 12) === 110 && dianaCleaveBase(p, 17) === 195 && dianaCleaveBase(p, 18) === 220, '베기 피해 20 → 220(5/10/15/25 구간)');
}
// 패시브 중첩·베기·평타 동작
{
  const c = makeChamp(); c.stats.abilityPower = 100;
  const t = makeEnemy(0, L(100)), side = makeEnemy(L(120), L(100)), far = makeEnemy(L(500), L(100)), mon = makeEnemy(-L(100), L(100), { isChampion: false, isMonster: true });
  setEnemies(t, side, far, mon);
  const H = CHAMPION_ATTACK_HOOKS.diana;
  H.beforeAttackSwing(c); assert(c.comboIndex === 0, '0중첩 → Attack1');
  H.onHit(c, t); H.beforeAttackSwing(c); assert(c._diana.stacks === 1 && c.comboIndex === 1, '1중첩 → Attack2');
  H.onHit(c, t); H.beforeAttackSwing(c); assert(c._diana.stacks === 2 && c.comboIndex === 2, '2중첩 → Attack3(베기)');
  const raw = 20 + 50;
  const dSide = taken(side, () => { const dMon = taken(mon, () => { const dT = taken(t, () => H.onHit(c, t));
    assert(near(dT, raw), '베기: 대상 마법 피해 20 + 주문력 50%'); }); assert(near(dMon, raw * 2.7), '베기: 몬스터 270%'); });
  assert(near(dSide, raw) && far.hp === 3000, '베기: 대상 주변 175의 적만');
  assert(c._diana.stacks === 0, '베기 뒤 중첩 0');
  H.onHit(c, t); step(c, 5.05); assert(c._diana.stacks === 0, '중첩은 5초 뒤 사라진다');
  // 구조물
  const tower = { isStructure: true, team: 'RED', hp: 5000, mesh: { position: new Vector3(L(2000), 0, 0) } };
  let applied = null; c._diana.stacks = 2;
  H.onStructureHit(c, tower, (u, r) => { applied = r; });
  assert(applied && near(applied.rawDamage, raw), '베기는 구조물에도 들어간다');
}
// Q: Hermite 곡선(처음엔 오른쪽으로, 끝은 목표 지점)
{
  const p0 = new Vector3(0, 0, 0), p1 = new Vector3(0, 0, 10);
  const path = dianaHermitePoints(p0, p1, D.Q.outer.cp1, D.Q.outer.cp2);
  const mid = path.pts[Math.floor(path.pts.length / 4)];
  // 앞 = +z → 오른쪽 = (−fz, 0, fx) = (−1, 0, 0)
  assert(mid.x < -0.5, '바깥 검기는 시작 쪽에서 오른쪽(위에서 볼 때 반시계)으로 휜다');
  const end = path.pts[path.pts.length - 1];
  assert(near(end.x, 0) && near(end.z, 10), '곡선은 목표 지점에서 끝난다');
  assert(path.length > 10, '호 길이 > 직선 거리');
}
// Q: 검기·폭발 적중, 달빛, 적마다 한 번
{
  const c = makeChamp(); c.stats.abilityPower = 100;
  const atEnd = makeEnemy(0, L(600)), off = makeEnemy(L(800), L(300));
  setEnemies(atEnd, off);
  c._dianaCastQ(new Vector3(0, 0, L(600)));
  assert(c.cooldowns.Q === 8 && c.state === STATE_Q(), 'Q 시전: 비용·재사용 대기시간, 시전 상태');
  const dmg = taken(atEnd, () => step(c, 1.2));
  assert(near(dmg, 70 + 70), 'Q: 목표 지점 적에게 한 번만 피해(70 + 주문력 70%)');
  assert(statusOf(atEnd, 'dianaMoonlight') && off.hp === 3000 && !statusOf(off, 'dianaMoonlight'), 'Q: 맞은 적에게 달빛, 범위 밖 적은 그대로');
  assert(c._diana.bolts.length === 0, '폭발 뒤 검기 정리');
  assert(c._diana.empUntil > now, 'Q 사용 → 패시브 강화');
  step(c, 3.1); assert(!statusOf(atEnd, 'dianaMoonlight') && c._diana.marks.size === 0, '달빛은 3초');
  // 사거리 밖이면 최대 사거리
  const { point } = c._dianaQTarget(new Vector3(0, 0, L(2000)));
  assert(near(point.z, L(900)), 'Q: 사거리 밖은 최대 사거리(900)');
}
function STATE_Q() { return context.STATE ? context.STATE.Q_CAST : vm.runInContext('STATE.Q_CAST', context); }
// W: 보호막, 구체, 세 개 모두 터지면 다시 얹기, 재사용 대기시간은 구체가 끝난 뒤
{
  const c = makeChamp(); c.stats.abilityPower = 100; c.bonusHealth = 500;
  setEnemies();
  c._dianaCastW(null);
  const s1 = 45 + 30 + 70;
  assert(near(getShieldById(c, 'dianaW'), s1), 'W 보호막 45 + 주문력 30% + 추가 체력 14%');
  assert(c._diana.orbs.length === 3, '구체 3개');
  step(c, 2);
  assert(near(c.cooldowns.W, 15), '구체가 남아 있는 동안 재사용 대기시간이 흐르지 않는다');
  // 세 구체가 지나는 자리에 적(반경 200 궤도)
  const e1 = makeEnemy(L(200), 0), e2 = makeEnemy(-L(200), 0), e3 = makeEnemy(0, L(200));
  setEnemies(e1, e2, e3);
  step(c, 1.5);
  assert(c._diana.orbs === null, '세 구체가 모두 터지면 끝');
  assert(e1.hp < 3000 && e2.hp < 3000 && e3.hp < 3000, '구체 폭발 피해');
  assert(near(getShieldById(c, 'dianaW'), s1 * 2), '세 개 모두 터지면 보호막을 한 번 더 얹는다');
  c.cooldowns.W -= 1; step(c, 0.1);
  assert(c.cooldowns.W < 15, '구체가 끝나면 재사용 대기시간이 흐른다(엔진 감소 허용)');
  // 구체가 아무 데도 안 닿으면 5초 뒤 사라진다
  const c2 = makeChamp(); setEnemies(); c2._dianaCastW(null); step(c2, 5.1); context.tickShields(c2, 0.016);
  assert(c2._diana.orbs === null && near(getShieldById(c2, 'dianaW'), 0), '5초 뒤 구체·보호막 사라짐');
}
// E: 돌진 → 도착 피해, 달빛 거두기, 달빛이 있었으면 재사용 대기시간 0.25초, 평타 이어감
{
  const c = makeChamp(); c.stats.abilityPower = 100;
  const t = makeEnemy(0, L(600)), other = makeEnemy(L(300), L(600));
  setEnemies(t, other);
  c._dianaApplyMoonlight(t); c._dianaApplyMoonlight(other);
  c.currentTarget = t;
  c._dianaCastE(null);
  assert(c._dashState && c._dashState.follow && c.currentActionKey === 'dianaE', 'E: 멀리 있는 대상은 따라가는 돌진');
  c.root.position.set(0, 0, L(560));
  const dmg = taken(t, () => { const ds = c._dashState; c._dashState = null; ds.onArrive(); });
  assert(near(dmg, 50 + 60), 'E 도착 피해 50 + 주문력 60%');
  assert(!statusOf(t, 'dianaMoonlight') && !statusOf(other, 'dianaMoonlight'), 'E: 모든 적의 달빛을 거둔다');
  assert(near(c.cooldowns.E, 0.25), 'E: 대상에게 달빛이 있었으면 재사용 대기시간 0.25초');
  assert(c.currentTarget === t && c.currentActionKey === null && c.resumed >= 1, 'E 뒤 대상 평타로 이어감');
  // 달빛 없는 대상 → 재사용 대기시간 그대로, 가까운 대상은 지나간다
  const c2 = makeChamp(); const near1 = makeEnemy(0, L(300)); setEnemies(near1);
  c2.currentTarget = near1; c2._dianaCastE(null);
  assert(c2._dashState && !c2._dashState.follow && c2._dashState.to.z > L(300), 'E: 400 안의 대상은 지나간다');
  c2.root.position.copy(c2._dashState.to); const ds = c2._dashState; c2._dashState = null; ds.onArrive();
  assert(near(c2.cooldowns.E, 22) && near1.hp < 3000, 'E: 달빛 없으면 재사용 대기시간 그대로');
  const c3 = makeChamp(); const farT = makeEnemy(0, L(1000)); setEnemies(farT); c3.currentTarget = farT; c3._dianaCastE(null);
  assert(!c3._dashState && c3.cooldowns.E === 0, 'E: 사거리(825) 밖이면 쓰지 않는다');
}
// R: 끌어당김, 둔화, 챔피언을 당겼을 때만 1초 뒤 달빛
{
  const c = makeChamp(); c.stats.abilityPower = 100;
  const a = makeEnemy(0, L(400)), b = makeEnemy(L(300), 0), minion = makeEnemy(-L(300), 0, { isChampion: false, isMinion: true }), out = makeEnemy(0, -L(700));
  setEnemies(a, b, minion, out);
  c._dianaCastR(null);
  advance(260); c._dianaUpdate(0.016);
  assert(a._pullState && b._pullState && minion._pullState && !out._pullState, 'R: 반경 475 안의 적을 끌어당긴다');
  assert(near(Math.hypot(a._pullState.to.x - a._pullState.from.x, a._pullState.to.z - a._pullState.from.z), L(225)), 'R: 최대 225까지');
  // 끌려온 자리로 옮겨 두고(공용 강제 이동 대신) 진행
  for (const u of [a, b, minion]) { u.mesh.position.copy(u._pullState.to); u._pullState = null; }
  step(c, 0.55);
  assert(near(statusOf(a, 'dianaR_slow').value, 0.4), 'R: 끌어당긴 뒤 둔화 40%');
  const extra = 35 + 15;
  const dmg = taken(a, () => step(c, 0.6));
  assert(near(dmg, 200 + 60 + extra), 'R: 1초 뒤 달빛(200 + 주문력 60% + 두 번째 챔피언 추가 피해)');
  assert(near(3000 - minion.hp, 200 + 60 + extra), 'R 달빛은 미니언에게도');
  assert(out.hp === 3000, 'R 범위 밖은 그대로');
  // 챔피언 없이 미니언만 → 달빛이 떨어지지 않는다
  const c2 = makeChamp(); const m2 = makeEnemy(0, L(200), { isChampion: false, isMinion: true }); setEnemies(m2);
  c2._dianaCastR(null); advance(260); c2._dianaUpdate(0.016); m2._pullState = null;
  const d2 = taken(m2, () => step(c2, 1.5));
  assert(d2 === 0 && !c2._diana.moonfall, 'R: 챔피언을 못 당기면 달빛이 떨어지지 않는다');
}
// 사망·초기화
{
  const c = makeChamp(); setEnemies(); c._dianaCastW(null); c._diana.stacks = 2;
  CHAMPION_CONTROLLER_HOOKS.diana.onDeath(c);
  assert(c._diana.orbs === null && c._diana.stacks === 0, '죽으면 구체·중첩 정리');
  c._dianaReset(); assert(c._diana.bolts.length === 0 && c._diana.marks.size === 0, '초기화');
}
if (!process.exitCode) console.log('ALL CHECKS PASSED');
