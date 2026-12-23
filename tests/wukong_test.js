// 186차 오공(wukong.js) 테스트: 수치, 패시브 중첩·방어력, Q 강화 평타, W 돌진·투명·분신, E 돌진·분신 추가 대상, R 회전·두 번째 사용.
// 192차: 중첩 1초씩 감소, 분신 유닛(적이 대상으로 잡음·체력·포탑 즉사·처치 보상·대상 고르기), 투명은 평타 적중에서 깨짐,
//        R 다시 눌러 끝내기·0.3초 잠금·다른 스킬로 끊김·W로 분신에게 넘기기·공중에 뜸 공유·피해마다 중첩.
// 하네스는 round112_values_test.js와 같다(실제 소스를 VM에 로드).
// combat_core_bugfix_test.js / nautilus_test.js와 같은 방식으로 실제 소스를 VM에
// 로드하고, 무거운 생성자 대신 Object.create(CharacterController.prototype)로 뼈대만
// 만든다. setTimeout은 가짜 시계(now)에 맞춰 직접 돌리는 큐로 대체한다.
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
  'src/champions/lissandra.js', 'src/champions/wukong.js',
].map(read).join('\n') + `
this.CharacterController = CharacterController;
this.CHAMPION_DATA = CHAMPION_DATA;
this.STATE = STATE;
this.applyStatus = applyStatus;
this.applyDamage = applyDamage;
this.getStatus = getStatus;
this.getSlowPercent = getSlowPercent;
this.getAttackSpeedBuffPercent = getAttackSpeedBuffPercent;
this.getTenacity = getTenacity;
this.computeChampionStats = computeChampionStats;
this.lolRangeToWorld = lolRangeToWorld;
this.worldDistanceToLol = worldDistanceToLol;
this.getFinalAttackSpeed = getFinalAttackSpeed;
this.calculateDamage = calculateDamage;
this.isStunned = isStunned; this.isSilenced = isSilenced;
this.isRooted = isRooted;
this.tickStatusEffects = tickStatusEffects;
this.getMoveSpeedBuffPercent = getMoveSpeedBuffPercent;
this.getWindupDuration = getWindupDuration;
this.getDamageReductionPercent = getDamageReductionPercent;
this.SKILL_TIMING_DATABASE = SKILL_TIMING_DATABASE;
this.applyMoveSpeedSoftCap = applyMoveSpeedSoftCap;
this.resistDamageMultiplier = resistDamageMultiplier;
this.prdConstant = prdConstant;
this.isGhosted = isGhosted;
this.setController = (c) => { controller = c; };
this.leesinOmnivampOnDamage = leesinOmnivampOnDamage;
this.getShieldById = getShieldById; this.addShield = addShield; this.tickShields = tickShields;
this.skillAimSpecStub = null;
this.unitIsInvisible = unitIsInvisible;
this.wukongCloneUnits = wukongCloneUnits;
this.getAllEnemyUnits = getAllEnemyUnits;

`, context);

const { CharacterController, CHAMPION_DATA, STATE, applyStatus, applyDamage, getStatus, getSlowPercent, getAttackSpeedBuffPercent,
  lolRangeToWorld, setController, getMoveSpeedBuffPercent, isSilenced, getShieldById, addShield } = context;
function makeChamp(championId, clipNames = [], overrides = {}) {
  const c = Object.create(CharacterController.prototype);
  Object.assign(c, {
    championId, team: 'BLUE', isChampion: true,
    root: { position: new Vector3(0, 0, 0), quaternion: {}, rotation: { y: 0 } },
    hp: 1000, maxHp: 2000, mp: 1000, maxMp: 1000, shield: 0, statusEffects: [],
    champLevel: 1, skillLevels: { Q: 1, W: 1, E: 1, R: 1 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 100, abilityPower: 0, armor: 30, magicResist: 30, attackRange: 1.5, critChance: 0, critMultiplier: 1.75, baseAttackSpeed: 0.625, bonusAttackSpeedPercent: 0 },
    itemBonusAD: 0, bonusAD: 0, bonusArmor: 0, bonusMr: 0,
    itemHealingReceivedBonusPercent: 0, itemShieldReceivedBonusPercent: 0,
    collisionRadius: 0.5, attackOverrides: [], subStates: {}, _transientMoveClipNames: new Set(),
    abilityResolver: { championId },
    passiveState: { lastDamageTakenAt: 0, lastEnemySkillHitAt: 0 },
    state: 'IDLE', currentActionKey: null, currentPhase: null, currentTarget: null, targetPos: null,
    pendingMove: null, pendingCast: null, moveDir: new Vector3(0, 0, 0),
    _actionTimers: [], _actionSerial: 0,
    clips: clipNames.map((name) => (typeof name === 'string' ? { name, duration: 1 } : name)),
    played: [],
    playFirstAvailable(names) { const n = names.find((x) => this.clips.some((c2) => c2.name === x)) || names[0]; this.played.push(n); this.currentClipKey = n; },
    crossFadeTo(names) { this.playFirstAvailable(names); },
    findAnimation(name) { return this.clips.find((c2) => c2.name === name) || null; },
    faceDirectionInstant() {}, setState(s) { this.state = s; }, recomputeStats() {},
    _resumeAfterAction() { this.resumed = (this.resumed || 0) + 1; this.currentActionKey = null; },
    _returnToLocomotion() { this.returned = (this.returned || 0) + 1; this.played.push('LOCOMOTION'); this.currentClipKey = 'LOCOMOTION'; },
    _getBonusAD() { return (this.itemBonusAD || 0) + (this.bonusAD || 0); },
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
stubs.abilityHasteCooldown = (c, cd) => cd; // item_system.js(무거움)는 로드하지 않는다
stubs.healAlly = (src, t, amount) => { const b = t.hp; t.hp = Math.min(t.maxHp, t.hp + amount); return t.hp - b; };
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
const L = lolRangeToWorld;
// 창·갈퀴·얼음 지대 메시는 화면용이라 three.js 없이 흉내 낸다.
const fakeObj = () => ({ position: new Vector3(), scale: { x: 1, y: 1, z: 1, set() {}, setScalar() {} }, rotation: {}, lookAt() {}, traverse() {}, parent: null });
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._wukongUpdate(dt); } };
const slowOf = (u, id) => { const e = (u.statusEffects || []).find((x) => x.id === id && x.expiresAt > now); return e ? e.value : 0; };
const hasType = (u, type) => (u.statusEffects || []).some((x) => x.type === type && x.expiresAt > now);


context._wukongMakeSpinRing = () => fakeObj();
const WK = ['Spell1', 'Spell2', 'Spell3', 'Spell4', 'Crit', 'Attack1', 'Attack2', 'Idle1', 'Run'];
// 데이터
{
  const d = CHAMPION_DATA.wukong;
  assert(d.stats.hp === 610 && d.stats.ad === 66 && d.stats.armor === 31 && d.stats.range === 175 && d.stats.moveSpeed === 340, '오공 기본 능력치');
  assert(d.Q.bonusDamageByLevel.join() === '20,45,70,95,120' && d.Q.bonusAdRatio === 0.5 && d.Q.cooldown.join() === '8,7.5,7,6.5,6', 'Q 수치');
  assert(d.R.cooldown.join() === '130,110,90' && d.R.radius === 315 && d.R.maxHpPercentPerSecByLevel.join() === '4,6,8', 'R 수치');
}
// 패시브: 방어력(레벨 보간)·중첩, 만료
{
  const c = makeChamp('wukong', WK);
  c.champLevel = 1; assert(near(c._wukongPassiveArmor(), 4.5), '패시브 1레벨 방어력 4.5');
  c.champLevel = 18; assert(near(c._wukongPassiveArmor(), 10), '패시브 18레벨 방어력 10');
  const e = makeEnemy(0, L(100));
  for (let i = 0; i < 7; i++) c._wukongOnHitEnemy(e);
  assert(c._wukong.stacks === 5 && near(c._wukongPassiveArmor(), 60), '패시브 최대 5중첩 = 6배');
  step(c, 5.05);
  assert(c._wukong.stacks === 4, '5초 뒤 1중첩 감소(FallOffRate 1)');
  step(c, 1);
  assert(c._wukong.stacks === 3, '그 뒤 1초마다 1중첩씩');
  step(c, 3.1);
  assert(c._wukong.stacks === 0 && near(c._wukongPassiveArmor(), 10), '모두 사라지면 기본 방어력');
  c.hp = 1000; step(c, 5);
  assert(near(c.hp, 1000 + 2000 * 0.0035, 0.05), '5초마다 최대 체력 0.35% 회복');
}
// Q: 강화 평타 - 추가 피해·방어력 감소·사거리, Q 재사용 대기시간 감소
{
  const c = makeChamp('wukong', WK, { itemBonusAD: 40 });
  const e = makeEnemy(0, L(100)); setEnemies(e);
  c._wukongCastQ(null);
  assert(c.mp === 1000 - 20 && c._wukongQArmed() && c._wukongRangeBonusLol() === 135, 'Q: 마나 20, 강화 6초, 사거리 +135');
  assert(c.attackOverrides.some((o) => o.id === 'wukongQ' && o.clips.join() === 'Crit'), 'Q: Crit(게임 데이터 MonkeyKingQAttack) 평타 대체');
  const dmg = taken(e, () => c._wukongOnBasicAttackHit(e, 'wukongQ'));
  assert(near(dmg, 20 + 0.5 * 40), 'Q: 추가 물리 피해 20 + 추가 공격력 50%');
  assert(hasType(e, 'ARMOR_SHRED') && near(slowOf(e, 'wukongQ_shred'), 0.10), 'Q: 방어력 10% 감소');
  assert(!c._wukongQArmed() && c._wukongRangeBonusLol() === 0, 'Q: 한 번 쓰면 끝');
  c.cooldowns.Q = 5; c._wukongOnBasicAttackHit(e, null);
  assert(near(c.cooldowns.Q, 4.5), '평타 적중마다 Q 재사용 대기시간 0.5초 감소');
}
// 분신 몸·보상은 화면·보상 시스템 없이 흉내 낸다
CharacterController.prototype._wukongCloneBody = function(pos) {
  const o = { position: new Vector3(pos.x, 0, pos.z), quaternion: { setFromUnitVectors() {}, copy() {} }, userData: { wkModel: null }, traverse() {}, add() {} };
  o.parent = { remove(x) { if (x.parent === this) x.parent = null; } };
  return o;
};
const rewards = [];
stubs.grantGold = (c, n) => { rewards.push(['gold', c, n]); return n; };
stubs.gainExperience = (c, n) => rewards.push(['exp', c, n]);
stubs.rewardGameActive = () => true;
const cloneOf = (c) => c._wukong.clone && c._wukong.clone.unit;
// W: 돌진(최대 300)·투명 1초·분신 4초
{
  const c = makeChamp('wukong', WK);
  setEnemies();
  c._wukongCastW(new Vector3(L(1000), 0, 0));
  const ds = c._dashState;
  assert(ds && near(ds.to.x, L(300), 1e-6), 'W: 커서 쪽으로 최대 300 돌진');
  assert(context.unitIsInvisible(c) && cloneOf(c), 'W: 투명 + 분신 유닛');
  assert(c.phaseCancelable === true, 'W: 돌진 중에도 다른 스킬을 쓸 수 있다');
  step(c, 1.1);
  assert(!context.unitIsInvisible(c), 'W: 투명 1초');
  step(c, 3);
  assert(!c._wukong.clone && context.wukongCloneUnits.length === 0, 'W: 분신 4초 뒤 사라짐(목록에서도)');
  c.cooldowns.W = 0; c.root.position.set(0, 0, 0); c._wukongCastW(new Vector3(L(10), 0, 0));
  assert(near(c._dashState.to.x, L(100), 1e-6), 'W: 최소 100은 간다');
  c._wukongRemoveClone();
}
// 분신 유닛: 적의 대상 목록에 들어가고, 체력은 오공의 현재 체력, 방어력은 오공 값
{
  const c = makeChamp('wukong', WK); c.hp = 1234; c.stats.armor = 77;
  setEnemies();
  c._wukongCastW(new Vector3(L(200), 0, 0));
  const u = cloneOf(c);
  assert(u.hp === 1234 && u.maxHp === 2000 && u.isChampion && u.team === 'BLUE', '분신: 체력 = 오공의 현재 체력, 대상 지정상 챔피언');
  step(c, 0.05);
  assert(u.armor === 77, '분신: 방어력 = 오공 방어력');
  const foe = makeEnemy(L(100), 0); foe.championId = 'garen';
  setController(foe);
  assert(context.getAllEnemyUnits().includes(u), '분신: 적 팀의 대상 목록에 들어간다(때릴 수 있다)');
  setController(c);
  assert(!context.getAllEnemyUnits().includes(u), '분신: 아군은 대상으로 못 잡는다');
  // 챔피언에게 맞으면 체력이 깎이고, 처치하면 골드 25·경험치 44
  context.applyDamage(u, { rawDamage: 200, damageType: 'TRUE', source: foe });
  assert(near(u.hp, 1034), '분신: 피해를 받는다');
  rewards.length = 0;
  context.applyDamage(u, { rawDamage: 5000, damageType: 'TRUE', source: foe });
  assert(!c._wukong.clone && rewards.some((r) => r[0] === 'gold' && r[1] === foe && r[2] === 25) && rewards.some((r) => r[0] === 'exp' && r[2] === 44), '분신 처치: 골드 25·경험치 44');
}
// 분신: 포탑 피해에 바로 죽는다
{
  const c = makeChamp('wukong', WK); setEnemies();
  c._wukongCastW(new Vector3(L(200), 0, 0));
  const u = cloneOf(c);
  context.applyDamage(u, { rawDamage: 1, damageType: 'TRUE', source: { isTurret: true, team: 'RED' }, canDamageStructures: true });
  assert(u.hp === 0 && !c._wukong.clone, '분신: 포탑 피해 1로도 즉사');
}
// 분신 평타 대상: 오공이 평타하는 대상 → 오공이 마지막으로 피해를 준 적 → 가까운 적
{
  const c = makeChamp('wukong', WK);
  const near1 = makeEnemy(L(100), 0), b = makeEnemy(0, L(200)), last = makeEnemy(-L(150), 0);
  setEnemies(near1, b, last);
  c._wukongCastW(new Vector3(L(500), 0, L(2000)));
  const cl = c._wukong.clone;
  assert(c._wukongClonePickTarget(cl) === near1, '분신: 아무 정보 없으면 사거리 안 가장 가까운 적');
  c._wukong.lastHit = last;
  assert(c._wukongClonePickTarget(cl) === last, '분신: 오공이 마지막으로 피해를 준 적 우선');
  c.currentTarget = b; c.state = STATE.ATTACK;
  assert(c._wukongClonePickTarget(cl) === b, '분신: 오공이 평타하는 대상 최우선');
  c.currentTarget = null; c.state = 'IDLE'; c._wukong.lastHit = null;
  const h0 = near1.hp; step(c, 1.5);
  assert(h0 - near1.hp > 0 && near((h0 - near1.hp) % (100 * 0.35), 0, 1e-6), '분신 평타: 공격력 35%');
  const far = makeEnemy(L(500), 0); setEnemies(far);
  assert(c._wukongClonePickTarget(cl) === null, '분신: 사거리(275) 밖은 안 친다');
  c._wukongRemoveClone();
}
// Q: 분신의 다음 평타 강화 + 평타 타이머 초기화
{
  const c = makeChamp('wukong', WK); setEnemies();
  c._wukongCastW(new Vector3(L(200), 0, 0));
  const cl = c._wukong.clone; cl.nextAttackAt = now + 5000;
  c._wukongCastQ(null);
  assert(cl.qArmed && cl.nextAttackAt <= now, 'Q: 분신 강화 + 평타 타이머 초기화');
  c._wukongRemoveClone();
}
// 투명: 평타 시작이 아니라 선딜이 끝나 맞는 순간 깨진다. E로는 안 깨진다.
{
  const c = makeChamp('wukong', WK);
  const t = makeEnemy(0, L(300)); setEnemies(t);
  c._wukongCastW(new Vector3(L(200), 0, 0)); c._dashState = null; c.currentActionKey = null;
  assert(c._wukongBeforeAttack() && context.unitIsInvisible(c), '평타 시작으로는 투명이 안 깨진다');
  c.currentTarget = t; c.root.position.set(0, 0, 0); c._wukongCastE(null);
  assert(c._dashState && context.unitIsInvisible(c), 'E로는 투명이 안 깨진다');
  c._wukongOnBasicAttackHit(t, null);
  assert(!context.unitIsInvisible(c), '평타가 맞는 순간 투명이 깨진다');
  c._wukongRemoveClone();
}
// E: 대상 + 주변 2명(분신), 마법 피해, 공격 속도
{
  const c = makeChamp('wukong', WK);
  const t = makeEnemy(0, L(500)), a = makeEnemy(L(300), L(500)), b = makeEnemy(-L(300), L(500)), far = makeEnemy(0, L(1500)), x = makeEnemy(L(500), L(500), { isChampion: false });
  setEnemies(t, a, b, far, x);
  const gaeu = context.getAllEnemyUnits; context.getAllEnemyUnits = () => [t, a, b, far, x];
  c.currentTarget = t;
  c._wukongCastE(null);
  assert(c._dashState && c._dashState.follow && c._dashState.follow.target === t, 'E: 대상에게 따라가는 돌진');
  assert(c.played.includes('Spell1'), 'E: 돌진 동작 Spell1');
  assert(c._wukong.ghosts.length === 2 && c._wukong.ghosts.every((g) => g.target === a || g.target === b), 'E: 주변 챔피언 2명에게 분신');
  const h = [t.hp, a.hp, b.hp];
  c.root.position.set(0, 0, L(500) - L(75)); c._dashState.onArrive();
  step(c, 1);
  assert(near(h[0] - t.hp, 80) && near(h[1] - a.hp, 80) && near(h[2] - b.hp, 80), 'E: 셋 다 80 마법 피해');
  assert(far.hp === 3000 && x.hp === 3000, 'E: 범위 밖·네 번째는 안 맞음');
  assert(near(getAttackSpeedBuffPercent(c), 0.4) || near(getAttackSpeedBuffPercent(c), 40), 'E: 공격 속도 +40%');
  context.getAllEnemyUnits = gaeu;
}
// E: 사거리 밖이면 안 쓴다
{
  const c = makeChamp('wukong', WK);
  const t = makeEnemy(0, L(800)); setEnemies(t); c.currentTarget = t;
  c._wukongCastE(null);
  assert(!c._dashState && c.mp === 1000, 'E: 650 밖이면 시전 안 함');
}
// R: 2초 회전, 0.25초마다 피해, 피해마다 패시브 중첩, 두 번째 사용과 재사용 대기시간
{
  const c = makeChamp('wukong', WK);
  const e = makeEnemy(0, L(200)), out = makeEnemy(0, L(500)); setEnemies(e, out);
  c._wukongCastR(null);
  assert(c.mp === 900 && c.cooldowns.R === 0 && c._wukongSpinning(), 'R: 마나 100, 재사용 대기시간은 아직');
  assert(!c._wukongBeforeAttack(), 'R: 도는 동안 평타 없음');
  assert(context.isGhosted(c), 'R: 도는 동안 유체화');
  const h0 = e.hp; step(c, 0.55);
  assert(c._wukong.stacks === 2, 'R: 피해 틱마다 패시브 1중첩');
  step(c, 1.5);
  const per = (1.375 * 100 + 0.04 * 3000) * 0.25;
  assert(near(h0 - e.hp, per * 8, 1e-3), 'R: 8번 틱(초당 공격력 137.5% + 최대 체력 4%)');
  assert(out.hp === 3000, 'R: 반경 밖 안 맞음');
  assert(!c._wukongSpinning() && !context.isGhosted(c), 'R: 2초 뒤 끝(유체화도 끝)');
  c._wukongCastR(null);
  assert(!c._wukongSpinning(), 'R: 끝나고 1초 안엔 두 번째 못 씀');
  step(c, 1.05);
  c._wukongCastR(null);
  assert(c.mp === 900 && c.cooldowns.R === 0 && c._wukongSpinning(), 'R: 두 번째는 비용 없음(재사용 대기시간은 끝난 뒤)');
  step(c, 2.1);
  assert(c.cooldowns.R === 130, 'R: 두 번째 회전이 끝나면 재사용 대기시간 130');
}
// R: 0.5초 뒤 다시 누르면 끝난다(그 전엔 무시). 8초 안에 두 번째를 안 쓰면 재사용 대기시간
{
  const c = makeChamp('wukong', WK); setEnemies();
  c._wukongCastR(null); step(c, 0.3); c._wukongCastR(null);
  assert(c._wukongSpinning(), 'R: 0.5초 전엔 다시 눌러도 계속 돈다');
  step(c, 0.3); c._wukongCastR(null);
  assert(!c._wukongSpinning() && c.cooldowns.R === 0, 'R: 0.5초 뒤 다시 누르면 끝(재사용 대기시간은 아직)');
  step(c, 8);
  assert(c.cooldowns.R > 0 && c._wukong.rWindowUntil === 0, 'R: 8초 지나면 재사용 대기시간 시작');
}
// R: 처음 0.3초는 다른 스킬 못 씀, 그 뒤 Q는 회전을 끊는다
{
  const c = makeChamp('wukong', WK); setEnemies();
  c._wukongCastR(null); step(c, 0.1);
  c._wukongCastQ(null);
  assert(!c._wukongQArmed() && c._wukongSpinning(), 'R: 0.3초 안엔 Q 못 씀');
  step(c, 0.3); c._wukongCastQ(null);
  assert(c._wukongQArmed() && !c._wukongSpinning(), 'R: 0.3초 뒤 Q를 쓰면 회전이 끊긴다');
}
// R 중 W: 회전이 분신에게 넘어간다. 공중에 뜸은 같은 사용에서 오공·분신 통틀어 대상마다 한 번. 넘겨받은 분신 회전은 Q로 끊긴다.
{
  const c = makeChamp('wukong', WK);
  const e = makeEnemy(0, L(200)); setEnemies(e);
  c._wukongCastR(null); step(c, 0.3);
  assert(hasType(e, 'KNOCKUP'), 'R: 처음 맞은 적 띄우기');
  e.statusEffects.length = 0;
  step(c, 0.1); c._wukongCastW(new Vector3(L(300), 0, 0));
  const cl = c._wukong.clone;
  assert(!c._wukongSpinning() && cl && cl.spin && cl.spin.transferred, 'R 중 W: 회전이 분신에게 넘어간다');
  step(c, 0.6);
  assert(!hasType(e, 'KNOCKUP'), 'R: 분신 회전은 이미 띄운 적을 다시 안 띄운다');
  c._wukongCastQ(null);
  assert(!cl.spin, '넘겨받은 분신 회전은 Q로 끊긴다');
  c._wukongRemoveClone();
}
// 사망: 분신·회전 정리
{
  const c = makeChamp('wukong', WK);
  c._wukongCastW(new Vector3(L(200), 0, 0)); c._dashState = null; c.currentActionKey = null; c._wukongCastR(null);
  c._wukongOnDeath();
  assert(!c._wukong.clone && !c._wukong.spin && !context.unitIsInvisible(c) && c.cooldowns.R > 0 && context.wukongCloneUnits.length === 0, '사망 시 정리');
}
// 194차: W 분신 몸 재질(원작 W_copy_01 - 초록 몸 텍스처). 아군 쪽에서만, W 분신에만(E 잔상 제외), 분신이 사라지면 멈춘다.
{
  const src = read('src/champions/wukong.js');
  const data = JSON.parse(read('assets/lolvfx/data/monkeyking_skin0.json')).vfx;
  const copy = Object.values(data).find((v) => v && v.particleName === 'MonkeyKing_Base_W_copy_01');
  const mo = copy && copy.complexEmitterDefinitionData[0].materialOverrideDefinitions[0];
  assert(mo && /monkeyking_base_tx_cm_copy\.tex$/.test(mo.baseTexture), 'W 분신: 원작 재질 덮어쓰기 정의(tx_cm_copy)');
  assert(fs.existsSync(path.join(ROOT, 'assets/lolvfx/assets/characters/monkeyking/skins/base/particles/monkeyking_base_tx_cm_copy.png')), 'W 분신: 덮어쓰기 텍스처 파일');
  const fn = src.slice(src.indexOf('_wukongCloneCopyFx = function'), src.indexOf('};', src.indexOf('_wukongCloneCopyFx = function')));
  assert(/_wukongViewTeam\(\)/.test(fn) && /'MonkeyKing_Base_W_copy_01', 'model'/.test(fn) && /untilDetached: true/.test(fn), 'W 분신: 아군 쪽에서만 몸에 붙여 재생');
  assert((src.match(/this\._wukongCloneCopyFx\(body\)/g) || []).length === 2, 'W 분신: 방장 쪽 W·참가자 쪽 분신 몸에서 부른다(E 잔상은 안 부른다)');
  assert(/wkCopyFx\.stop\(true\)/.test(src), 'W 분신: 분신이 사라지면 멈춘다');
  const q = Object.values(data).find((v) => v && v.particleName === 'MonkeyKing_Base_Q_Tar_debuff_01');
  assert(q.complexEmitterDefinitionData.filter((e) => /^Ring/.test(e.emitterName)).length === 2, 'Q 방어력 감소: 반달 고리 둘을 90도 돌려 닫힌 고리');
  // 264차: 공식 영상 재대조
  const sysOf = (n) => Object.values(data).find((v) => v && v.particleName === n);
  const emsOf = (n) => (sysOf(n).complexEmitterDefinitionData || []).map((e) => e.emitterName);
  assert(sysOf('MonkeyKing_Base_Q_Swing') && /'Q_Swing', 'bone'/.test(src) && /onAttackSwingStart\(c, info\) \{ if \(info && info\.overrideId === 'wukongQ'\)/.test(src), '264차: Q 내려치기 금빛 자국(여의봉 양 끝)');
  const sm = sysOf('MonkeyKing_Base_Q_Swing').complexEmitterDefinitionData.find((e) => e.emitterName === 'Smear');
  assert(sm && JSON.stringify(sm.birthScale0 || sm).includes('26') && emsOf('MonkeyKing_Base_Q_Swing').includes('Sparks'), '266차: Q 자국은 가는 선(폭 26)과 불티');
  assert(/onAttackSwingStart\(this, \{ attackHand, key, overrideId, windup \}\)/.test(read('src/core/controller_combat.js')), '264차: 스윙 시작 훅에 선딜 전달');
  assert(emsOf('MonkeyKing_Base_Q_Buf_A').includes('CastStar') && emsOf('MonkeyKing_Base_Q_Buf_B').includes('CastStar'), '264차: Q 켤 때 여의봉 끝 별빛');
  assert(emsOf('MonkeyKing_Base_E_tar_01').includes('Ink') && emsOf('MonkeyKing_Base_E_Mis_self_01').includes('Puffs'), '264차: E 검붉은 연기 가닥·근두운 구름 뭉치');
  const sp5 = sysOf('MonkeyKing_Base_R_Cas_01').complexEmitterDefinitionData.find((e) => e.emitterName === 'staff_spin5');
  assert(sp5 && sp5.birthColor.constantValue[3] < 0.2, '264차: R 가운데 별빛 옅게');
  const sh = sysOf('MonkeyKing_Base_Q_Tar_debuff_01').complexEmitterDefinitionData.find((e) => e.emitterName === 'Shield');
  assert(sh && JSON.stringify(sh).includes('75'), '264차: 금 간 방패는 대상 몸 옆');
}
