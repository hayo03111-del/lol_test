// 185차 올라프(olaf.js) 테스트: 게임 데이터 수치, 패시브 공격 속도·생명력 흡수, Q 도끼(관통·둔화·방어력 감소·꽂힘·줍기), W 보호막·공속, E 고정 피해·체력 소모·환급·평타 감소, R 정화·면역·공격력·연장.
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
  'src/champions/olaf.js',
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
  c._olafMakeAxe = () => fakeObj(); // 186차: 모델에서 떼어 낸 도끼(브라우저 점검에서 본다)
  setController(c);
  return c;
}
function makeEnemy(x, z, overrides = {}) {
  const pos = new Vector3(x, 0, z);
  return Object.assign({ isChampion: true, team: 'RED', hp: 3000, maxHp: 3000, armor: 0, magicResist: 0, statusEffects: [], collisionRadius: 0.5, mesh: { position: pos }, root: { position: pos } }, overrides);
}

stubs.scene = { add() {}, remove() {} };
stubs.abilityHasteCooldown = (c, cd) => cd; // item_system.js(무거움)는 로드하지 않는다
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
const L = lolRangeToWorld;
const fakeObj = () => ({ position: new Vector3(), scale: { x: 1, y: 1, z: 1, set() {}, setScalar() {} }, rotation: { set() {} }, lookAt() {}, traverse() {}, parent: null, userData: {}, children: [{ rotation: { set() {} } }] });
const OLAF_CLIPS = ['Spell1', 'Spell2', 'Spell3', 'Spell4', 'Attack1', 'Attack2', 'Attack3', 'Crit'];
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._olafUpdate(dt); } };
const st = (u, id) => (u.statusEffects || []).find((x) => x.id === id && x.expiresAt > now) || null;
const hasType = (u, type) => (u.statusEffects || []).some((x) => x.type === type && x.expiresAt > now);

// 데이터: CommunityDragon olaf.bin 값(1~5랭크 / 궁극기 1~3랭크)
{
  const d = CHAMPION_DATA.olaf;
  assert(d.stats.hp === 645 && d.stats.hpGrowth === 119 && d.stats.ad === 68 && d.stats.adGrowth === 4.7 && d.stats.armor === 35 && d.stats.mr === 32
    && d.stats.range === 125 && d.stats.moveSpeed === 350 && d.stats.mana === 316 && d.stats.attackSpeed === 0.72 && d.stats.attackSpeedRatio === 0.694, '올라프 기본 능력치(게임 데이터)');
  assert(d.Q.damageByLevel.join() === '70,120,170,220,270' && d.Q.cooldown === 9 && d.Q.mana.join() === '50,55,60,65,70' && d.Q.range === 1000 && d.Q.minRange === 425 && d.Q.width === 180 && d.Q.pickupRadius === 250 && d.Q.impactRadius === 100 && d.Q.monsterBonusByLevel.join() === '20,45,70,95,120' && d.Q.missileSpeed === 1600
    && d.Q.slowPercentByLevel.join() === '30,35,40,45,50' && d.Q.shredPercent === 20 && d.Q.pickupCooldownSec === 2.5, 'Q 수치');
  assert(d.W.cooldown.join() === '16,15,14,13,12' && d.W.attackSpeedPercentByLevel.join() === '40,50,60,70,80' && d.W.shieldByLevel.join() === '10,40,70,100,130' && d.W.shieldMissingHpRatio === 0.175, 'W 수치');
  assert(d.E.cooldown.join() === '11,10,9,8,7' && d.E.damageByLevel.join() === '70,115,160,205,250' && d.E.adRatio === 0.5 && d.E.range === 325 && d.E.healthCostPercent === 0.4, 'E 수치');
  assert(d.R.cooldown.join() === '100,90,80' && d.R.passiveResistByLevel.join() === '10,15,20' && d.R.flatAdByLevel.join() === '10,20,30' && d.R.totalAdRatio === 0.25 && d.R.durationSec === 3 && d.R.extendSec === 2.5, 'R 수치');
}
// 패시브: 잃은 체력 비례, 체력 30% 이하에서 최대(레벨 1 공속 50%·흡수 8%, 레벨 18 100%·25%)
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  c.maxHp = 1000; c.hp = 1000;
  assert(c._olafPassiveAsBonus() === 0 && context.olafPassiveLifeSteal(c) === 0, '패시브: 체력 가득이면 0');
  c.hp = 300;
  assert(near(c._olafPassiveAsBonus(), 0.5) && near(context.olafPassiveLifeSteal(c), 0.08), '패시브: 체력 30% - 레벨 1 최대(50%·8%)');
  c.hp = 100;
  assert(near(c._olafPassiveAsBonus(), 0.5), '패시브: 30% 아래도 최대에서 멈춤');
  c.hp = 650;
  assert(near(c._olafPassiveAsBonus(), 0.25), '패시브: 체력 65%(잃은 체력이 최대치의 절반) - 25%');
  c.hp = 300; c.champLevel = 18;
  assert(near(c._olafPassiveAsBonus(), 1.0) && near(context.olafPassiveLifeSteal(c), 0.25), '패시브: 레벨 18 최대 100%·25%');
}
// Q: 관통 도끼 - 경로의 적 모두 피해·둔화, 챔피언만 방어력 감소, 끝자리에 꽂힌다
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  c.itemBonusAD = 50;
  const a = makeEnemy(0, L(300)), b = makeEnemy(0, L(700)), minion = makeEnemy(L(10), L(500), { isChampion: false, isMinion: true }), side = makeEnemy(L(300), L(500));
  setEnemies(a, b, minion, side);
  c._olafCastQ(new Vector3(0, 0, L(1500))); // 사거리 밖 커서 → 1000
  assert(c.currentActionKey === 'olafQ' && c.played.includes('Spell1'), 'Q: Spell1 시전 동작');
  assert(c.cooldowns.Q === 9, 'Q: 재사용 대기시간 9초');
  advance(250); step(c, 0.7);
  assert(near(a.maxHp - a.hp, 70 + 50, 1e-6) && near(b.maxHp - b.hp, 120, 1e-6), 'Q: 경로의 적 모두 70 + 추가 공격력 100% 물리 피해');
  assert(minion.hp < minion.maxHp, 'Q: 미니언도 맞음');
  assert(side.hp === side.maxHp, 'Q: 옆으로 벗어난 적은 맞지 않음');
  const sa = st(a, 'olafQ_slow'), sb = st(b, 'olafQ_slow');
  assert(sa && near(sa.value, 0.3) && near(sa.duration, 1, 0.05), 'Q: 가까이(300) 맞은 적 30% 둔화 1초');
  assert(sb && near(sb.duration, 2, 0.05), 'Q: 700에서 맞은 적 둔화 2초(1초 + 400 넘어 75마다 0.25초 - 공식 위키)');
  assert(st(a, 'olafQ_shred') && near(st(a, 'olafQ_shred').value, 0.2) && !st(minion, 'olafQ_shred'), 'Q: 챔피언만 방어력 20% 감소');
  assert(c._olaf.missile === null && c._olaf.axe && near(c._olaf.axe.pos.z, L(1000), 1e-6), 'Q: 1000 끝에 도끼가 꽂힘');
}
// Q: 가까운 커서여도 425까지 날아간다
{
  const c = makeChamp('olaf', OLAF_CLIPS); setEnemies();
  c._olafCastQ(new Vector3(0, 0, L(100))); advance(250); step(c, 0.5);
  assert(c._olaf.axe && near(c._olaf.axe.pos.z, L(425), 1e-6), 'Q: 최소 425');
  // 202차(공식 위키): 최대 사거리보다 가까이 던지면 목표보다 50 더, 최대 사거리는 넘지 않는다
  const c2 = makeChamp('olaf', OLAF_CLIPS); setEnemies();
  c2._olafCastQ(new Vector3(0, 0, L(600))); advance(250); step(c2, 0.6);
  assert(c2._olaf.axe && near(c2._olaf.axe.pos.z, L(650), 1e-6), 'Q: 600에 던지면 650에 떨어짐');
  const c3 = makeChamp('olaf', OLAF_CLIPS); setEnemies();
  c3._olafCastQ(new Vector3(0, 0, L(980))); advance(250); step(c3, 0.8);
  assert(c3._olaf.axe && near(c3._olaf.axe.pos.z, L(1000), 1e-6), 'Q: 980에 던져도 1000을 넘지 않음');
}
// 202차(공식 위키): 폭 180(반폭 90), 떨어질 때 반경 100 추가 판정, 몬스터 추가 피해
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  const edge = makeEnemy(L(80), L(500)), far = makeEnemy(L(150), L(500)), endU = makeEnemy(L(40), L(1060)), mon = makeEnemy(0, L(300), { isChampion: false, isMonster: true });
  for (const u of [edge, far, endU]) u.collisionRadius = 0;
  mon.collisionRadius = 0;
  setEnemies(edge, far, endU, mon);
  c._olafCastQ(new Vector3(0, 0, L(1500))); advance(250); step(c, 0.7);
  assert(edge.hp < edge.maxHp && far.hp === far.maxHp, 'Q: 옆 80은 맞고(반폭 90) 150은 안 맞음');
  assert(endU.hp < endU.maxHp, 'Q: 떨어진 자리 반경 100 안의 적도 맞음');
  assert(near(mon.maxHp - mon.hp, 70 + 20 + c._getBonusAD(), 1e-6), 'Q: 몬스터 추가 피해 20(1랭크)');
}
// Q 줍기(202차, 공식 위키): 떨어진 뒤 2.5초로(지났으면 바로), 도끼는 사라진다. 줍지 않으면 떨어진 뒤 Q 재사용 대기시간만큼 남는다
{
  const c = makeChamp('olaf', OLAF_CLIPS); setEnemies();
  c._olafCastQ(new Vector3(0, 0, L(500)));
  advance(250); step(c, 0.4);
  const ax = c._olaf.axe; assert(!!ax, '줍기: 도끼가 꽂힘');
  const landedAgo = (now - ax.landedAt) / 1000;
  c.cooldowns.Q = 8; // 시험 하네스는 재사용 대기시간을 직접 줄이지 않는다
  c.root.position.set(0, 0, ax.pos.z);
  step(c, 1 / 60);
  assert(c._olaf.axe === null && near(c.cooldowns.Q, 2.5 - landedAgo - 1 / 60, 0.02), '줍기: 남은 재사용 대기시간 = 2.5 - 떨어진 뒤 지난 시간');
  const c2 = makeChamp('olaf', OLAF_CLIPS);
  c2._olafCastQ(new Vector3(0, 0, L(500))); advance(250); step(c2, 3);
  c2.cooldowns.Q = 5; c2.root.position.set(0, 0, c2._olaf.axe.pos.z); step(c2, 1 / 60);
  assert(c2.cooldowns.Q === 0, '줍기: 2.5초가 지났으면 바로 쓸 수 있음');
  const c3 = makeChamp('olaf', OLAF_CLIPS);
  c3._olafCastQ(new Vector3(0, 0, L(500))); advance(250); step(c3, 0.5);
  assert(!!c3._olaf.axe, '줍지 않음: 도끼가 남아 있음');
  c3.cooldowns.Q = 0; step(c3, 1 / 60);
  assert(!!c3._olaf.axe, '줍지 않음: Q를 다시 쓸 수 있어도 떨어진 뒤 9초까지는 남음');
  c3._olafCastQ(new Vector3(0, 0, L(-500))); advance(250); step(c3, 0.5);
  assert(c3._olaf.axes.length === 2, '도끼가 땅에 있어도 하나 더 던질 수 있음(둘 다 남음)');
  step(c3, 8.5);
  assert(c3._olaf.axes.length === 1, '먼저 떨어진 도끼는 떨어진 뒤 9초에 사라짐');
}
// W: 공속·보호막(잃은 체력 17.5%, 30% 아래는 최대), 평타 초기화, 즉시
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  c.maxHp = 2000; c.hp = 1000; c._attackReadyAt = now + 5000;
  c._olafCastW(null);
  assert(near(getShieldById(c, 'olafW'), 10 + 0.175 * 1000), 'W: 10 + 잃은 체력 17.5% 보호막');
  assert(near(getAttackSpeedBuffPercent(c), 0.4), 'W: 1랭크 공격 속도 40%');
  assert(c._attackReadyAt === 0, 'W: 평타 초기화');
  assert(c.currentActionKey == null && c.played.includes('Spell2'), 'W: 행동을 잠그지 않음(즉시), Spell2 동작');
  const c2 = makeChamp('olaf', OLAF_CLIPS); c2.maxHp = 2000; c2.hp = 100; c2._olafCastW(null);
  assert(near(getShieldById(c2, 'olafW'), 10 + 0.175 * 1400), 'W: 체력 30% 아래면 잃은 체력 70%로 계산(최대)');
}
// E: 고정 피해, 체력 소모 40%, 처치하면 환급, 사거리 325, 평타로 재사용 대기시간 1초 감소
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  const t = makeEnemy(0, L(250), { armor: 200 }); setEnemies(t);
  c.currentTarget = t; c.hp = 1500;
  c._olafCastE(null);
  assert(c.currentActionKey === 'olafE' && c.played.includes('Spell3'), 'E: Spell3 시전 동작');
  advance(260);
  const dmg = 70 + 0.5 * 100;
  assert(near(t.maxHp - t.hp, dmg, 1e-6), 'E: 70 + 총 공격력 50% 고정 피해(방어력 무시)');
  assert(near(1500 - c.hp, dmg * 0.4, 1e-6), 'E: 피해의 40% 체력 소모');
  assert(c.cooldowns.E === 11, 'E: 재사용 대기시간 11초');
  c._olafOnBasicAttackHit(t);
  assert(c.cooldowns.E === 10, 'E: 평타 한 번에 1초 감소');
  c._olafOnBasicAttackHit(makeEnemy(0, 0, { isChampion: false, isMonster: true }));
  assert(c.cooldowns.E === 8, 'E: 몬스터는 2초 감소');
  const c2 = makeChamp('olaf', OLAF_CLIPS);
  const weak = makeEnemy(0, L(200), { hp: 50, isChampion: false, isMinion: true }); setEnemies(weak);
  c2.currentTarget = weak; c2.hp = 1500; c2._olafCastE(null); advance(260);
  assert(weak.hp <= 0 && c2.hp === 1500, 'E: 처치하면 체력 소모를 돌려받음');
  const c3 = makeChamp('olaf', OLAF_CLIPS); const far = makeEnemy(0, L(600)); setEnemies(far);
  c3.currentTarget = far; c3._olafCastE(null);
  assert(c3.cooldowns.E === 0 && far.hp === far.maxHp, 'E: 사거리(325) 밖이면 쓰지 않음');
  const c4 = makeChamp('olaf', OLAF_CLIPS); c4.hp = 5; const t4 = makeEnemy(0, L(200)); setEnemies(t4); c4.currentTarget = t4; c4._olafCastE(null); advance(260);
  assert(c4.hp === 1, 'E: 체력 소모로는 죽지 않음(1 남김)');
}
// R: 정화·면역(둔화는 받는다), 공격력, 기본 지속 효과, 연장, 이동 속도
{
  const c = makeChamp('olaf', OLAF_CLIPS);
  const enemy = makeEnemy(0, L(300)); setEnemies(enemy);
  applyStatus(c, { id: 'enemyStun', type: 'STUN', duration: 2, value: 1, source: enemy });
  c._olafCastR(null);
  assert(!hasType(c, 'STUN'), 'R: 기절 중에도 쓰고 기절을 지움');
  assert(c.cooldowns.R === 100 && c.played.includes('Spell4'), 'R: 재사용 대기시간 100초, Spell4 동작');
  assert(applyStatus(c, { id: 'x', type: 'ROOT', duration: 1, value: 1, source: enemy }) === null && !hasType(c, 'ROOT'), 'R: 지속 중 속박 면역');
  assert(applyStatus(c, { id: 'y', type: 'KNOCKUP', duration: 1, value: 1, source: enemy }) === null, 'R: 공중에 뜸 면역');
  applyStatus(c, { id: 'z', type: 'SLOW', duration: 1, value: 0.3, source: enemy });
  assert(hasType(c, 'SLOW'), 'R: 둔화는 막지 않음');
  assert(near(c._olafRBonusAd(200), 10 + 50), 'R: 공격력 10 + 총 공격력 25%');
  assert(c._olafRResist() === 10, 'R: 기본 지속 효과 방어력·마법 저항력 10(1랭크)');
  assert(st(c, 'olafR_ms') && near(st(c, 'olafR_ms').value, 0.2) && near(st(c, 'olafR_ms').duration, 1), 'R: 1초 이동 속도 20%');
  const until = c._olaf.rUntil;
  c._olafOnBasicAttackHit(enemy);
  assert(near(c._olaf.rUntil - until, 0), 'R: 남은 시간이 2.5초보다 길면 늘지 않음(공식 위키 "by and up to 2.5")');
  step(c, 1.5);
  c._olafOnBasicAttackHit(enemy);
  assert(near(c._olaf.rUntil - now, 2500, 1), 'R: 남은 시간이 짧으면 2.5초까지 늘어남');
  c._olafOnBasicAttackHit(enemy);
  assert(near(c._olaf.rUntil - now, 2500, 1), 'R: 여러 번 맞혀도 계속 쌓이지 않음');
  const u2 = c._olaf.rUntil;
  c._olafOnBasicAttackHit(makeEnemy(0, 0, { isChampion: false, isMinion: true }));
  assert(c._olaf.rUntil === u2, 'R: 미니언 평타는 연장하지 않음');
  step(c, 2.6);
  assert(!c._olafRActive() && c._olafRBonusAd(200) === 0, 'R: 끝나면 공격력 보너스 없음');
  assert(applyStatus(c, { id: 'x2', type: 'STUN', duration: 1, value: 1, source: enemy }) !== null, 'R: 끝나면 다시 기절에 걸림');
}
// 사망·초기화
{
  const c = makeChamp('olaf', OLAF_CLIPS); setEnemies();
  c._olafCastR(null); c._olafOnDeath();
  assert(!c._olafRActive(), '사망: 라그나로크 끝');
  c._olafCastQ(new Vector3(0, 0, 10)); advance(250); step(c, 0.1);
  c._olafReset();
  assert(c._olaf.missile === null && c._olaf.axe === null, '초기화: 도끼 정리');
}
// 연결: 조준·직접 시전·면역·흡혈·온라인 상태 키·유닛 크기
{
  const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  assert(/olaf: \{ \/\/ 185차[\s\S]*?E: \{ type: 'unit'/.test(src('src/rendering/skill_aim_system.js')), '조준: Q 직선, E 대상 지정');
  {
    // 189차: 소스 문장 대신 실제 입력 경로로 확인한다(시전 규칙이 CHAMPION_CAST_RULES 표로 옮겨졌다).
    const s = makeChamp('olaf', OLAF_CLIPS); setEnemies();
    const sent = []; s._dispatchCast = (slot) => sent.push(slot);
    applyStatus(s, { id: 'stunTest', type: 'STUN', duration: 1, value: 1 });
    s._castAbilityImpl('R', null); s._castAbilityImpl('W', null);
    assert(sent.join() === 'R', '시전: R은 기절 중에도, W는 기절 중에는 막힘');
  }
  assert(/olafPassiveLifeSteal\(source\)/.test(src('src/core/item_system.js')), '흡혈: 패시브 생명력 흡수');
  assert(/CHAMPION_ATTACK_HOOKS\.olaf = \{[\s\S]{0,200}_olafOnBasicAttackHit/.test(src('src/champions/olaf.js')), '평타 적중 연결');
  assert(/\|olaf\|/.test(src('src/net/net_session.js')), '온라인: _olaf 상태 전송');
  assert(/olaf:\s+\{ selHeight: 191\.7, pathing: 35, selection: 111\.1, skinScale: 1\.2/.test(src('src/core/00_global_constants.js')), '유닛 크기(게임 데이터)');
  assert(fs.existsSync(path.join(ROOT, 'assets/champions/olaf.glb')), '모델 파일');
}
