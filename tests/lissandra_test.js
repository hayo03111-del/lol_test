// 181차 리산드라(lissandra.js) 테스트: 게임 데이터 수치, Q 얼음창·파편, W 서릿발, E 갈퀴·순간이동, R 얼음 무덤(적·자신)·검은 얼음, 패시브 얼음 노예.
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
  'src/champions/lissandra.js',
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
for (const k of ['_lissMakeSpear', '_lissMakeDisc', '_lissMakeTomb', '_lissMakeThrall']) context[k] = () => fakeObj();
const LISS_CLIPS = ['Spell1', 'Lissandra_Spell2.anm', 'Spell3', 'Spell3_Port', 'Spell4', 'Spell4_Self', 'Attack1', 'Attack2'];
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._lissUpdate(dt); } };
const slowOf = (u, id) => { const e = (u.statusEffects || []).find((x) => x.id === id && x.expiresAt > now); return e ? e.value : 0; };
const hasType = (u, type) => (u.statusEffects || []).some((x) => x.type === type && x.expiresAt > now);

// 데이터: CommunityDragon lissandra.bin 값(1~5랭크 / 궁극기 1~3랭크)
{
  const d = CHAMPION_DATA.lissandra;
  assert(d.stats.hp === 620 && d.stats.hpGrowth === 110 && d.stats.ad === 55 && d.stats.adGrowth === 2.7 && d.stats.armor === 22 && d.stats.range === 550 && d.stats.moveSpeed === 325 && d.stats.mana === 475 && d.stats.attackSpeed === 0.656, '리산드라 기본 능력치(게임 데이터)');
  assert(d.Q.damageByLevel.join() === '80,115,150,185,220' && d.Q.apRatio === 0.75 && d.Q.cooldown.join() === '7,6,5,4,3' && d.Q.slowPercentByLevel.join() === '20,24,28,32,36' && d.Q.range === 725 && d.Q.width === 150 && d.Q.missileSpeed === 2200, 'Q 수치');
  assert(d.W.damageByLevel.join() === '70,105,140,175,210' && d.W.apRatio === 0.7 && d.W.rootSecByLevel.join() === '1.25,1.35,1.45,1.55,1.65' && d.W.radius === 450 && d.W.cooldown.join() === '10,9.5,9,8.5,8', 'W 수치');
  assert(d.E.damageByLevel.join() === '70,105,140,175,210' && d.E.apRatio === 0.6 && d.E.cooldown.join() === '24,21,18,15,12' && d.E.range === 1025 && d.E.missileSpeed === 850, 'E 수치');
  assert(d.R.damageByLevel.join() === '150,250,350' && d.R.apRatio === 0.75 && d.R.cooldown.join() === '120,100,80' && d.R.enemyStunSec === 1.5 && d.R.selfStasisSec === 2.5 && d.R.healByLevel.join() === '100,150,200' && d.R.slowPercentByLevel.join() === '45,60,75', 'R 수치');
  const c = makeChamp('lissandra', LISS_CLIPS);
  const lv = (n) => { c.champLevel = n; return c._lissPassiveLevelDamage(); };
  assert(lv(1) === 120 && lv(12) === 340 && lv(13) === 370 && lv(18) === 520, '패시브 피해: 레벨 1 120 → 12 340 → 13 370 → 18 520(게임 데이터 계산식)');
}
// Q: 처음 맞은 적에게 피해·둔화, 파편이 뒤쪽 적도 맞힌다
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const front = makeEnemy(0, L(400)), behind = makeEnemy(0, L(800)), side = makeEnemy(L(300), L(600));
  setEnemies(front, behind, side);
  const hp0 = [front.hp, behind.hp, side.hp];
  c._lissCastQ(new Vector3(0, 0, 10));
  assert(c.currentActionKey === 'lissQ' && c.played.includes('Spell1'), 'Q: Spell1 시전 동작');
  advance(250); step(c, 0.8);
  assert(near(hp0[0] - front.hp, 80, 1e-6), 'Q: 처음 맞은 적 80 마법 피해(1랭크, 주문력 0)');
  assert(near(slowOf(front, 'lissQ_slow'), 0.20), 'Q: 1랭크 20% 둔화');
  assert(near(hp0[1] - behind.hp, 80, 1e-6) && near(slowOf(behind, 'lissQ_slow'), 0.20), 'Q: 파편이 뒤쪽(800) 적에게 같은 피해·둔화');
  assert(side.hp === hp0[2], 'Q: 옆으로 벗어난 적은 맞지 않음');
  assert(c._liss.missiles.length === 0, 'Q: 창·파편이 끝나면 정리');
}
// Q: 빗나가면 725에서 사라진다(그 너머 적은 맞지 않는다)
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const far = makeEnemy(0, L(900)); setEnemies(far);
  c._lissCastQ(new Vector3(0, 0, 10)); advance(250); step(c, 1);
  assert(far.hp === far.maxHp && c._liss.missiles.length === 0, 'Q: 처음 맞은 적이 없으면 파편 없이 사거리 끝에서 사라짐');
}
// W: 반경 450 적에게 피해 + 속박(시전 시간 없음)
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const near1 = makeEnemy(L(300), 0), far1 = makeEnemy(L(700), 0); setEnemies(near1, far1);
  c.stats.abilityPower = 100;
  const d = taken(near1, () => c._lissCastW(null));
  assert(near(d, 70 + 70, 1e-6), 'W: 70 + 주문력 70% 즉시 피해');
  assert(hasType(near1, 'ROOT') && near(getStatus(near1, 'lissW_root').expiresAt - now, 1250, 1), 'W: 1랭크 1.25초 속박');
  assert(far1.hp === far1.maxHp && !hasType(far1, 'ROOT'), 'W: 반경 밖 적은 영향 없음');
  assert(c.currentActionKey == null, 'W: 행동을 잠그지 않음(즉시 시전)');
}
// E: 갈퀴가 지나가며 피해, 재사용하면 갈퀴 자리로 순간이동
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const a = makeEnemy(0, L(300)), b = makeEnemy(0, L(700)); setEnemies(a, b); // 240차: 갈퀴 반지름 125 + 판정 65 - 425 이동 시 615까지 닿는다
  c._lissCastE(new Vector3(0, 0, 10));
  assert(c.cooldowns.E > 0, 'E: 첫 시전에 재사용 대기 시작');
  advance(250); step(c, 0.5); // 0.5초 → 425 이동
  assert(near(a.maxHp - a.hp, 70, 1e-6) && b.hp === b.maxHp, 'E: 지나간 적(300)만 70 피해');
  const claw = c._liss.claw; assert(!!claw, 'E: 갈퀴가 날아가는 중');
  const expect = claw.traveled;
  const mp = c.mp;
  c._lissCastE(new Vector3(0, 0, 10));
  assert(near(c.root.position.z, expect, 1e-6) && c._liss.claw === null && c.mp === mp, 'E 재사용: 비용 없이 갈퀴 자리로 순간이동, 갈퀴는 사라짐');
  assert(c.played.includes('Spell3_Port'), 'E 재사용: Spell3_Port 동작');
  step(c, 1);
  assert(b.hp === b.maxHp, 'E: 순간이동 뒤 갈퀴가 더 날아가지 않음');
  const c2 = makeChamp('lissandra', LISS_CLIPS); setEnemies();
  c2._lissCastE(new Vector3(0, 0, 10)); advance(250); step(c2, 1.4);
  assert(c2._liss.claw === null, 'E: 1025를 다 가면(약 1.2초) 재사용 창이 닫힘');
  const z = c2.root.position.z; c2._lissCastE(new Vector3(0, 0, 10));
  assert(c2.root.position.z === z, 'E: 창이 닫힌 뒤에는 순간이동하지 않음');
}
// R(적): 커서 근처 적 챔피언을 1.5초 기절 + 검은 얼음 피해·둔화
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const t = makeEnemy(0, L(400)), other = makeEnemy(L(300), L(400)); setEnemies(t, other);
  c.currentTarget = t;
  c._lissCastR(new Vector3(0, 0, L(400)));
  assert(c.played.includes('Spell4'), 'R(적): Spell4 동작');
  advance(250);
  assert(hasType(t, 'STUN') && near(getStatus(t, 'lissR_stun').expiresAt - now, 1500, 1), 'R(적): 1.5초 기절');
  assert(near(t.maxHp - t.hp, 150, 1e-6) && near(other.maxHp - other.hp, 150, 1e-6), 'R: 대상 주변 550 안 적 모두 150 마법 피해');
  step(c, 0.1);
  assert(near(slowOf(other, 'lissR_slow'), 0.45), 'R: 검은 얼음 위 적 45% 둔화');
  step(c, 3);
  assert(c._liss.fields.length === 0, 'R: 얼음은 3초 뒤 사라짐');
  const c2 = makeChamp('lissandra', LISS_CLIPS); const far = makeEnemy(0, L(800)); setEnemies(far);
  c2.currentTarget = far; const mp = c2.mp;
  c2._lissCastR(new Vector3(0, 0, L(800)));
  assert(c2.mp === mp && c2.cooldowns.R === 0, 'R(적): 커서 아래 적이 사거리(550) 밖이면 쓰지 않음');
}
// R(자신): 커서 근처에 적이 없으면 자신에게 - 2.5초 경직(무적·대상 지정 불가) + 잃은 체력 비례 회복
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  const stale = makeEnemy(0, L(300)); setEnemies(stale);
  c.currentTarget = stale; c.hp = 1000; c.maxHp = 2000; c.stats.abilityPower = 100;
  c._lissCastR(new Vector3(L(500), 0, -L(500))); // 커서는 예전 대상에서 먼 곳
  assert(c.played.includes('Spell4_Self'), 'R(자신): Spell4_Self 동작');
  advance(250);
  assert(near(c.hp - 1000, (100 + 55) * 1.5, 1e-6), 'R(자신): (100 + 주문력 55%) × (1 + 잃은 체력 50%) 회복');
  assert(c.isUntargetable === true && hasType(c, 'STASIS'), 'R(자신): 경직 - 대상 지정 불가·행동 불가');
  assert(!hasType(stale, 'STUN') && near(stale.maxHp - stale.hp, 150 + 75, 1e-6), 'R(자신): 예전 대상은 기절하지 않고 검은 얼음 피해만');
  const hp = c.hp;
  assert(applyDamage(c, { rawDamage: 500, damageType: 'MAGICAL', source: stale }) === 0 && c.hp === hp, 'R(자신): 경직 중 피해를 받지 않음');
  step(c, 2.55);
  assert(c.isUntargetable === false, 'R(자신): 2.5초 뒤 경직이 풀림');
}
// 패시브: 근처에서 적 챔피언이 죽으면 얼음 노예 - 쫓아가며 둔화, 4초 뒤 폭발
{
  const c = makeChamp('lissandra', LISS_CLIPS);
  c.champLevel = 1;
  const dead = makeEnemy(L(500), 0, { hp: 0 }), live = makeEnemy(L(500), L(400)), farDead = makeEnemy(L(2000), 0, { hp: 0 });
  setEnemies(live);
  context.listChampionUnits = () => [c, dead, farDead]; // live는 placedDummies로 이미 적 목록에 있다
  context.lissandraOnChampionDeath(dead);
  context.lissandraOnChampionDeath(farDead);
  step(c, 0.05);
  assert(c._liss.thralls.length === 1, '패시브: 1350 안에서 죽은 적만 얼음 노예가 됨');
  assert(near(slowOf(live, 'lissP_slow'), 0.25), '패시브: 노예 근처 적 25% 둔화');
  const z0 = c._liss.thralls[0].pos.z;
  step(c, 1);
  assert(c._liss.thralls[0].pos.z > z0, '패시브: 노예가 살아 있는 적 쪽으로 움직임');
  const before = live.hp;
  step(c, 3.1);
  assert(c._liss.thralls.length === 0 && near(before - live.hp, 120, 1e-6), '패시브: 4초 뒤 폭발 - 레벨 1 120 마법 피해');
  const ally = makeEnemy(L(300), 0, { team: 'BLUE', hp: 0 });
  context.listChampionUnits = () => [c, ally];
  context.lissandraOnChampionDeath(ally); step(c, 0.05);
  assert(c._liss.thralls.length === 0, '패시브: 아군이 죽으면 생기지 않음');
}
// 정리: 다시 시작하면 날아가는 것·얼음·노예를 지운다
{
  const c = makeChamp('lissandra', LISS_CLIPS); setEnemies();
  c._lissCastE(new Vector3(0, 0, 10)); advance(250); step(c, 0.1);
  c._lissOnDeath();
  assert(c._liss.claw === null, '사망: 갈퀴(순간이동 창)를 거둠');
  c._lissCastQ(new Vector3(0, 0, 10)); advance(250);
  c._lissReset();
  assert(c._liss.missiles.length === 0 && c._liss.fields.length === 0 && c._liss.thralls.length === 0, '초기화: 전부 정리');
}
// 연결: 조준·직접 시전·봇 역할·온라인 상태 키·유닛 크기
{
  const src = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
  assert(/lissandra: \{ \/\/ 181차[\s\S]*?R: \{ type: 'unit'/.test(src('src/rendering/skill_aim_system.js')), '조준: R 대상 지정(없으면 자신)');
  assert(/\|liss\|/.test(src('src/net/net_session.js')), '온라인: _liss 상태 전송');
  assert(/lissandra: 'mage'/.test(src('src/core/bot_brain.js')), '봇 역할: 마법사');
  assert(/lissandra:\s+\{ selHeight: 250, pathing: 35, selection: 120, skinScale: 1\.12/.test(src('src/core/00_global_constants.js')), '유닛 크기(게임 데이터)');
  assert(fs.existsSync(path.join(ROOT, 'assets/champions/lissandra.glb')), '모델 파일');
}
