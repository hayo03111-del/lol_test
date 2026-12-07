// 175차 블리츠크랭크(blitzcrank.js) 테스트: 게임 데이터 수치, 패시브 마나 보호막, Q 로켓 손(맞힘·끌어오기·빗나감·손 숨김), W 폭주, E 강철 주먹, R 감전 표식·정전기장.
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
  'src/champions/blitzcrank.js',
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
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
const L = lolRangeToWorld;
// 손·사슬 메시는 화면용이라 three.js 없이 흉내 낸다(위치·크기·방향만 받는 객체).
const fakeObj = () => ({ position: new Vector3(), scale: { set() {}, setScalar() {} }, lookAt() {}, getObjectByName: () => null, traverse() {}, parent: null });
CharacterController.prototype._blitzMakeFist = function() { return { fist: fakeObj(), chain: fakeObj() }; };
const BLITZ_CLIPS = ['Spell1', 'Spell2', 'Spell3', 'Spell4', 'Attack1', 'Attack2'];
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._blitzUpdate(dt); tickPull(dt); } };
// 공용 강제 이동(tickPullEffects - champion_glb_loader.js)은 무거워 로드하지 않는다 - 같은 보간만 흉내 낸다.
function tickPull(dt) {
  for (const u of stubs.placedDummies) {
    const p = u._pullState; if (!p) continue;
    p.elapsed += dt; const t = Math.min(1, p.elapsed / p.duration);
    u.mesh.position.lerpVectors(p.from, p.to, t);
    if (t >= 1) u._pullState = null;
  }
}
// 데이터: CommunityDragon blitzcrank.bin 값(1~5랭크 / 궁극기 1~3랭크)
{
  const d = CHAMPION_DATA.blitzcrank;
  assert(d.stats.hp === 600 && d.stats.hpGrowth === 109 && d.stats.ad === 62 && d.stats.adGrowth === 3.5 && d.stats.armor === 37 && d.stats.range === 125 && d.stats.moveSpeed === 325 && d.stats.mana === 267, '블리츠크랭크 기본 능력치(게임 데이터)');
  assert(d.Q.damageByLevel.join() === '110,160,210,260,310' && d.Q.apRatio === 1.2 && d.Q.cooldown.join() === '20,19,18,17,16' && d.Q.range === 1079 && d.Q.width === 140 && d.Q.missileSpeed === 1800, 'Q 수치');
  assert(d.W.moveSpeedPercentByLevel.join() === '60,65,70,75,80' && d.W.attackSpeedPercentByLevel.join() === '30,40,50,60,70' && d.W.cooldown === 15, 'W 수치');
  assert(d.E.totalAdRatio === 2 && d.E.apRatio === 0.25 && d.E.knockupSec === 1 && d.E.cooldown.join() === '7,6.5,6,5.5,5', 'E 수치');
  assert(d.R.damageByLevel.join() === '275,400,525' && d.R.cooldown.join() === '60,40,20' && d.R.radius === 600 && d.R.passiveDamageByLevel.join() === '50,100,150', 'R 수치');
}
// 패시브: 체력 30% 아래 → 현재 마나 35% 보호막 10초, 90초 재사용 대기
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS); c.mp = 400;
  c.hp = c.maxHp * 0.5; c._blitzUpdate(0.016);
  assert(getShieldById(c, 'blitzP') === 0, '패시브: 체력 50%면 발동하지 않음');
  c.hp = c.maxHp * 0.29; c._blitzUpdate(0.016);
  assert(Math.abs(getShieldById(c, 'blitzP') - 140) < 1e-6, '패시브: 체력 29% → 마나 400의 35% = 140 보호막');
  c.shieldEntries.length = 0; advance(30000); c._blitzUpdate(0.016);
  assert(getShieldById(c, 'blitzP') === 0, '패시브: 90초 재사용 대기 중에는 다시 발동하지 않음');
  advance(61000); c._blitzUpdate(0.016);
  assert(getShieldById(c, 'blitzP') > 0, '패시브: 90초 뒤 다시 발동');
}
// Q: 0.25초 시전 → 손이 날아가 처음 맞은 적에게 피해 + 블리츠크랭크 앞까지 끌어옴
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS);
  const near1 = makeEnemy(0, L(500)), far1 = makeEnemy(0, L(800));
  setEnemies(far1, near1);
  c._blitzCastQ(new Vector3(0, 0, L(1000)));
  assert(c.played.includes('Spell1') && !c._blitz.hook, 'Q: 시전 동작(Spell1), 0.25초 전에는 손이 나가지 않음');
  advance(260);
  assert(c._blitz.hook && c._blitz.hook.phase === 'out', 'Q: 0.25초 뒤 손 발사');
  step(c, 0.35);
  assert(near1.hp < near1.maxHp && far1.hp === far1.maxHp, 'Q: 처음 맞은 대상만 피해(뒤 대상은 맞지 않음)');
  assert(Math.abs((near1.maxHp - near1.hp) - 110) < 1e-6, 'Q: 1랭크 피해 110(마법 저항 0)');
  assert(c._blitz.hook.phase === 'pull' && near1._pullState, 'Q: 맞힌 대상을 끌어온다(공용 강제 이동)');
  step(c, 0.6);
  const gap = Math.hypot(near1.mesh.position.x, near1.mesh.position.z);
  assert(Math.abs(gap - (c.collisionRadius + near1.collisionRadius)) < 1e-6, 'Q: 블리츠크랭크 바로 앞(두 몸이 맞닿는 거리)까지 끌려옴');
  step(c, 1.0);
  assert(!c._blitz.hook, 'Q: 끌어온 뒤 손이 돌아와 끝남');
}
// Q 빗나감: 사거리 끝(1079)까지 갔다가 돌아온다. 손이 나가 있는 동안 다시 쓸 수 없다.
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS); setEnemies(makeEnemy(L(500), L(500)));
  c._blitzCastQ(new Vector3(0, 0, L(300))); advance(260);
  step(c, 0.5);
  c.cooldowns.Q = 0; const mpBefore = c.mp; c._blitzCastQ(new Vector3(0, 0, L(300)));
  assert(c.mp === mpBefore, 'Q: 손이 나가 있는 동안 다시 쓸 수 없음(마나도 쓰지 않음)');
  let farZ = 0; for (let i = 0; i < 12; i++) { step(c, 1 / 60); farZ = Math.max(farZ, c._blitz.hook.pos.z); }
  assert(c._blitz.hook.phase === 'return' && Math.abs(farZ - L(1079)) < 1e-6, 'Q: 빗나가면 사거리 1079 끝까지 갔다가 돌아옴');
  step(c, 1.0);
  assert(!c._blitz.hook, 'Q: 돌아오면 끝');
}
// W: 이동 속도 60%에서 2.5초에 걸쳐 10%로, 공격 속도 30% 5초, 끝나면 30% 둔화 1.5초
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS);
  c._blitzCastW();
  assert(Math.abs(getMoveSpeedBuffPercent(c) - 0.6) < 1e-6 && Math.abs(getAttackSpeedBuffPercent(c) - 0.3) < 1e-6, 'W: 처음 이동 속도 +60%, 공격 속도 +30%');
  advance(1250);
  assert(Math.abs(getMoveSpeedBuffPercent(c) - 0.35) < 1e-3, 'W: 1.25초 뒤 이동 속도 +35%(선형 감소)');
  advance(2000);
  assert(Math.abs(getMoveSpeedBuffPercent(c) - 0.1) < 1e-6 && Math.abs(getAttackSpeedBuffPercent(c) - 0.3) < 1e-6, 'W: 2.5초 뒤부터 이동 속도 +10% 유지, 공격 속도 그대로');
  advance(1800); c._blitzUpdate(0.016);
  assert(getMoveSpeedBuffPercent(c) === 0 && getAttackSpeedBuffPercent(c) === 0 && Math.abs(getSlowPercent(c) - 0.3) < 1e-6, 'W: 5초 뒤 끝나고 30% 둔화');
  advance(1600);
  assert(getSlowPercent(c) === 0, 'W: 둔화는 1.5초');
}
// E: 강화 평타 - 공격력 100% 추가(총 200%) + 공중에 뜸 1초, 한 번만
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS); const t = makeEnemy(0, L(100)); setEnemies(t);
  c._blitzCastE();
  assert(c._blitzEArmed() && c.attackOverrides.some((o) => o.id === 'blitzE' && o.clips[0] === 'Spell3'), 'E: 다음 평타를 Spell3 동작으로 강화');
  const dmg = taken(t, () => c._blitzOnBasicAttackHit(t, 'blitzE'));
  assert(Math.abs(dmg - 100) < 1e-6, 'E: 적중 시 추가 물리 피해 = 공격력 100(평타 100%와 합쳐 200%)');
  assert(getStatus(t, 'blitzE_knockup') && getStatus(t, 'blitzE_knockup').type === 'KNOCKUP', 'E: 공중에 뜸');
  assert(!c._blitzEArmed() && !c.attackOverrides.some((o) => o.id === 'blitzE'), 'E: 한 번 쓰면 사라짐');
  assert(taken(t, () => c._blitzOnBasicAttackHit(t, null)) === 0, 'E: 다음 평타는 강화되지 않음');
}
// R 기본 지속 효과: R을 배웠고 재사용 대기 중이 아니면 평타 대상에 표식 → 1초 뒤 감전
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS, { maxMp: 500 }); const t = makeEnemy(0, L(100)); setEnemies(t);
  c.skillLevels.R = 1; c.stats.abilityPower = 100;
  c._blitzOnBasicAttackHit(t, null);
  assert(c._blitz.zaps.has(t), 'R 지속: 평타 대상에 표식');
  advance(900); c._blitzUpdate(0.016);
  assert(t.hp === t.maxHp, 'R 지속: 1초 전에는 감전하지 않음');
  advance(150);
  const dmg = taken(t, () => c._blitzUpdate(0.016));
  assert(Math.abs(dmg - (50 + 0.3 * 100 + 0.02 * 500)) < 1e-6, 'R 지속: 1초 뒤 50 + 주문력 30% + 최대 마나 2% 마법 피해');
  c.cooldowns.R = 10; c._blitzOnBasicAttackHit(t, null);
  assert(!c._blitz.zaps.has(t), 'R 지속: R이 재사용 대기 중이면 표식 없음');
  const c0 = makeChamp('blitzcrank', BLITZ_CLIPS); c0.skillLevels.R = 0; c0._blitzOnBasicAttackHit(t, null);
  assert(!c0._blitz.zaps.has(t), 'R 지속: R을 배우지 않았으면 표식 없음');
}
// R 사용: 0.25초 뒤 반경 600 적에게 피해 + 침묵 0.5초 + 보호막 파괴(범위 밖은 영향 없음)
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS);
  const inR = makeEnemy(0, L(500)), outR = makeEnemy(0, L(800)); setEnemies(inR, outR);
  addShield(inR, 'x', 300, 10);
  context.findEnemiesInRadius = (center, r) => [inR, outR].filter((u) => Math.hypot(u.mesh.position.x - center.x, u.mesh.position.z - center.z) <= L(r) + 1e-9).map((unit) => ({ unit }));
  c._blitzCastR();
  assert(c.played.includes('Spell4') && inR.hp === inR.maxHp, 'R: 시전 동작(Spell4), 0.25초 전에는 판정 없음');
  advance(260);
  assert(Math.abs((inR.maxHp - inR.hp) - 275) < 1e-6 && getShieldById(inR, 'x') === 0, 'R: 보호막을 먼저 없애고 275 피해(보호막이 피해를 막지 않음)');
  assert(isSilenced(inR) && outR.hp === outR.maxHp, 'R: 범위 안은 침묵, 범위 밖은 영향 없음');
  assert(c.cooldowns.R > 0 && !c._blitzRPassiveOn(), 'R: 쓰면 재사용 대기 - 기본 지속 효과도 꺼짐');
}
// 사망: 손·강화 평타·감전 표식 정리, 패시브 재사용 대기는 유지
{
  const c = makeChamp('blitzcrank', BLITZ_CLIPS); setEnemies(makeEnemy(0, L(3000)));
  c._blitzCastQ(new Vector3(0, 0, L(300))); advance(260); c._blitzCastE(); c._blitz.passiveReadyAt = now + 50000;
  c._blitzOnDeath();
  assert(!c._blitz.hook && !c._blitzEArmed() && c._blitz.zaps.size === 0 && c._blitz.passiveReadyAt === now + 50000, '사망: 손·강화 평타·표식 정리, 패시브 재사용 대기 유지');
}
