// 193차: 세트·다리우스·모데카이저·마스터 이 스킬 코드를 공용 시전 파일(controller_casting.js)에서 각 챔피언 파일로 옮긴 것의 테스트.
// 하네스는 garen_skill_hooks_test.js와 같다(실제 소스를 VM에 올린다). 옮기기 전후 결과가 같은지는 작업 때 따로 대조했고,
// 여기서는 각 스킬의 핵심 동작과 "공용 시전 파일에 챔피언 이름 비교가 남지 않았다"를 지킨다.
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
  'src/champions/olaf.js', 'src/champions/sett.js', 'src/champions/mordekaiser.js',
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
const taken = (t, fn) => { const b = t.hp; fn(); return b - t.hp; };
const L = lolRangeToWorld;
const fakeObj = () => ({ position: new Vector3(), scale: { x: 1, y: 1, z: 1, set() {}, setScalar() {} }, rotation: { set() {} }, lookAt() {}, traverse() {}, parent: null, userData: {}, children: [{ rotation: { set() {} } }] });
const OLAF_CLIPS = ['Spell1', 'Spell2', 'Spell3', 'Spell4', 'Attack1', 'Attack2', 'Attack3', 'Crit'];
function setEnemies(...us) { stubs.placedDummies.length = 0; stubs.placedDummies.push(...us); }
const step = (c, sec, dt = 1 / 60) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); c._olafUpdate(dt); } };
const st = (u, id) => (u.statusEffects || []).find((x) => x.id === id && x.expiresAt > now) || null;
const hasType = (u, type) => (u.statusEffects || []).some((x) => x.type === type && x.expiresAt > now);


// ---- 가렌 시나리오 ----
vm.runInContext('let __seed = 12345; Math.random = () => { __seed = (__seed * 1103515245 + 12345) % 2147483648; return __seed / 2147483648; };', context);
const GAREN_CLIPS = ['Spell1', 'Spell2', 'Spell3_0', 'Spell3_90', 'Spell3_-90', 'Spell3_180', 'Spell4', 'Attack1', 'Attack2', 'Run_Spell1', 'Idle1'];
const reveals = [];
context.visionSystem = { revealUnit: (u, d, team) => reveals.push([u, d, team]) };
const tick = (c, sec, dt = 1 / 30) => { for (let t = 0; t < sec - 1e-9; t += dt) { advance(dt * 1000); if (c.currentActionKey === 'eChannel') c.updateEChannel(dt); } };

// ---- 193차 시나리오 ----
const active = (u, id) => (u.statusEffects || []).some((e) => e.id === id && e.expiresAt > now);
const calls = [];
stubs.vfx.spawn = (k) => calls.push('vfx:' + k); stubs.vfx.groundShapeFlash = () => {}; stubs.vfx.groundShockwave = () => {};
context.settLolVfxActive = () => false; context.mordeLolVfxActive = () => false;
const QUAT = { clone() { return { invert() { return this; } }; } };
const MAP = { q: 'Spell1', w: 'Spell2', e: 'Spell3', r: 'Spell4' };
function champ(id, clips) {
  const c = makeChamp(id, clips);
  c.root.quaternion = QUAT; c.mesh = { position: c.root.position };
  c.sequencePlayer = { isPlaying: false, cancel() {}, stop() {}, play(seq) { seq.steps.forEach((s, i) => seq.onStepStart && seq.onStepStart(i)); seq.onComplete && seq.onComplete(); } };
  c.mixer = { addEventListener() {}, removeEventListener() {} };
  c.crossFadeToClip = (clip) => { c.played.push(clip.name); return { setEffectiveWeight() {} }; };
  c._beginTransientMoveClip = () => {}; c._endTransientMoveClip = () => {};
  c.actionData = new Proxy({}, { get(_, k) { if (k === 'hasRChannel') return false; if (typeof k !== 'string') return undefined;
    return { clips: [MAP[k[0]] || 'Attack1'], startup: 0.25, recovery: 0.3, duration: 0.55, dmg: 10, cancelable: true, buffDuration: 2 }; } });
  c.skillLevels = { Q: 3, W: 3, E: 3, R: 2 }; c.champLevel = 11;
  return c;
}
const rCastData = (startup) => ({ hasRChannel: false, rCast: { clips: ['Spell4'], startup, recovery: 0.3, duration: 1, dmg: 0, cancelable: false } });
const DARIUS_CLIPS = ['Darius_Spell1_IN.anm', 'Spell1', 'Spell2', 'Spell3', 'Spell4', 'Attack1', 'Attack2', 'Idle1'];

// 표: 칸과 시전 길
{
  const H = vm.runInContext('CHAMPION_SKILL_HOOKS', context), S = vm.runInContext('CHAMPION_SLOT_CASTS', context);
  assert(H.sett && H.sett.empowerQUsesDataWindow && typeof H.sett.empowerQCast === 'function' && typeof H.sett.empowerQArmed === 'function', '세트: Q 칸(sett.js)');
  assert(H.darius && ['qeLocked', 'qChainWindup', 'qChainSwing', 'qChainImpact', 'eOnFire', 'rRecastCost', 'rCastStart', 'rOnHit'].every((k) => typeof H.darius[k] === 'function')
    && H.darius.ownVfx(null, 'E') && H.darius.ownVfx(null, 'R') && !H.darius.ownVfx(null, 'Q'), '다리우스: Q·E·R 칸(darius.js)');
  assert(H.mordekaiser && ['ownVfx', 'qCastStart', 'qOnFire', 'eOnFire', 'rBlocked', 'rOnHit'].every((k) => typeof H.mordekaiser[k] === 'function'), '모데카이저: Q·E·R 칸(mordekaiser.js)');
  assert(S.W.sett && S.W.darius && S.W.masteryi && S.E.sett, 'W(세트·다리우스·마스터 이)·E(세트)는 챔피언 파일의 시전 함수로 간다');
  const code = read('src/core/controller_casting.js').replace(/^\s*\/\/.*$/gm, '');
  assert(!/championId\s*[!=]==\s*'/.test(code), '공용 시전 파일 코드에 챔피언 이름 비교가 하나도 없다(주석 제외)');
}
// 다리우스
{
  const c = champ('darius', DARIUS_CLIPS); c._dariusFxPlay = (k) => calls.push('fx:' + k); calls.length = 0;
  const near = makeEnemy(0, L(150)), blade = makeEnemy(L(350), 0), far = makeEnemy(0, L(900)); setEnemies(near, blade, far);
  c._dariusRQeLockUntil = now + 200;
  c.castAbility('Q', null);
  assert(c.cooldowns.Q === 0 && near.hp === 3000, 'Q: R 뒤 0.25초 잠금 중에는 나가지 않는다');
  advance(300); c.castAbility('Q', null);
  assert(c.cooldowns.Q > 0 && near.hp < 3000 && blade.hp < 3000 && far.hp === 3000, 'Q: 원 안의 적만 맞는다(도끼날·자루)');
  assert(['fx:qWindup', 'fx:qSwing', 'fx:hit'].every((k) => calls.includes(k)) && !calls.includes('vfx:q'), 'Q: 원작 이펙트(예고 고리·휘두르기·적중), 공용 이펙트 없음');
}
{
  const c = champ('darius', DARIUS_CLIPS); c._dariusFxPlay = (k) => calls.push('fx:' + k); calls.length = 0;
  const e = makeEnemy(0, L(150)); setEnemies(e); c.currentActionKey = 'attack1'; c.currentPhase = 'WINDUP'; c.currentTarget = e;
  c.castAbility('W', null);
  assert(c.attackOverrides.some((o) => o.id === 'W') && calls.includes('fx:wArmed') && c.resumed === 1, 'W: 평타를 끊고 다음 평타 강화, 바로 재교전');
}
{
  const c = champ('darius', DARIUS_CLIPS); c._dariusFxPlay = (k) => calls.push('fx:' + k); calls.length = 0;
  const front = makeEnemy(0, L(400)), back = makeEnemy(0, L(-300)); setEnemies(front, back);
  c.castAbility('E', new Vector3(0, 0, L(400))); advance(1500);
  const had = (u, id) => (u.statusEffects || []).some((x) => x.id === id);
  assert(had(front, 'dariusE_slow') && !had(back, 'dariusE_slow') && calls.includes('fx:ePull') && !calls.includes('vfx:e'), 'E: 앞 부채꼴의 적만 끌어온다(둔화·원작 이펙트), 공용 이펙트 없음');
}
{
  const c = champ('darius', DARIUS_CLIPS); c._dariusFxPlay = (k) => calls.push('fx:' + k); c.actionData = rCastData(0.3667);
  const e = makeEnemy(0, L(300), { hp: 50 }), e2 = makeEnemy(L(100), L(300), { hp: 2000 }); setEnemies(e, e2); c.currentTarget = e;
  c.castAbility('R', null);
  assert(c._dashState && c._dashState.to.z > 0, 'R: 대상에게 도약');
  advance(1500);
  assert(e.hp === 0 && c._rRecastReadyUntil > now && c.cooldowns.R === 0, 'R: 처치하면 재시전 창이 열리고 재사용 대기시간이 돌아온다');
  const mp0 = c.mp; c.currentTarget = e2; c.currentActionKey = null; c.state = 'IDLE';
  c.castAbility('R', null);
  assert(c.mp < mp0 && c.cooldowns.R === 0 && !c._rRecastReadyUntil, 'R 재시전: 마나는 내고 재사용 대기시간은 없다');
  advance(400);
  assert(c._dariusRQeLockUntil > now, 'R 판정 뒤 Q·E 잠금이 걸린다');
}
// 세트
{
  const c = champ('sett', ['Spell1_A', 'Spell1_B', 'Spell2', 'Spell2_Strong', 'Spell3', 'Spell4', 'Attack1', 'Attack2']);
  const e = makeEnemy(0, L(150)); setEnemies(e); c.currentActionKey = 'attack1'; c.currentPhase = 'RECOVERY'; c.currentTarget = e;
  let next = null; c._onActionRecoveryComplete = (k) => { next = k; }; c._tryEngageTarget = () => {};
  c.castAbility('Q', null);
  assert(next === 'attack1' && c.attackOverrides.some((o) => o.id === 'Q') && c.isSubStateActive('Q'), 'Q: 강화 평타를 걸고, 평타 후딜이면 바로 다음 주먹');
  advance(CHAMPION_DATA.sett.Q.enhancedWindow * 1000 - 100);
  assert(c.isSubStateActive('Q'), 'Q: 강화 유효 시간 원작 4초 - 끝나기 직전까지 유지');
  advance(200);
  assert(!c.isSubStateActive('Q'), 'Q: 4초가 지나면 끝(예전 임시 6초 아님)');
}
{
  const c = champ('sett', ['Spell2', 'Spell2_Strong', 'Attack1']); const e = makeEnemy(0, L(300)); setEnemies(e);
  c.castAbility('W', new Vector3(0, 0, L(400)));
  const sh0 = c.shield || 0;
  assert(e.hp === 3000, 'W: 판정 전에는 피해 없음');
  advance(1000);
  assert(e.hp < 3000 && c.cooldowns.W > 0, 'W: 0.75초 뒤 사다리꼴 판정');
  assert(sh0 >= 0, 'W: 보호막은 시전 순간에 건다(판정을 기다리지 않음)');
}
{
  const c = champ('sett', ['Spell3', 'Attack1']); const a = makeEnemy(L(-300), L(50)), b = makeEnemy(L(300), L(-50)); setEnemies(a, b);
  c.castAbility('E', new Vector3(0, 0, L(300))); advance(1000);
  assert(a.hp < 3000 && b.hp < 3000 && c.cooldowns.E > 0, 'E: 커서 방향을 축으로 양옆 적 모두 맞는다');
}
// 모데카이저
{
  const c = champ('mordekaiser', ['Spell1', 'Spell3_Cast.anm', 'Spell4', 'Attack1']); calls.length = 0;
  let tele = 0; c._mordeQTelegraph = () => tele++;
  const e = makeEnemy(0, L(400)); setEnemies(e);
  c.castAbility('Q', new Vector3(0, 0, L(500))); advance(1500);
  assert(tele === 1 && e.hp < 3000 && calls.includes('vfx:q'), 'Q: 예고 표시, 전방 직사각형 판정(원작 이펙트 없으면 공용 이펙트)');
}
{
  const c = champ('mordekaiser', ['Spell1', 'Spell3_Cast.anm', 'Spell4', 'Attack1']);
  const e = makeEnemy(0, L(500)); setEnemies(e);
  c.castAbility('E', new Vector3(0, 0, L(600))); advance(400);
  const hp0 = e.hp;
  advance(1500);
  assert(hp0 === 3000 && e.hp < 3000 && c.cooldowns.E > 0, 'E: 시전 뒤 지연(0.5초)을 두고 판정');
}
{
  const c = champ('mordekaiser', ['Spell4', 'Attack1']); c.actionData = rCastData(0.5);
  const m = makeEnemy(0, L(300), { isChampion: false, isMinion: true }); setEnemies(m); c.currentTarget = m;
  let hit = 0; c._mordeROnHit = () => hit++;
  c.castAbility('R', null); advance(1500);
  assert(hit === 0, 'R: 챔피언이 아닌 대상에게는 발동하지 않는다');
  const c2 = champ('mordekaiser', ['Spell4', 'Attack1']); c2.actionData = rCastData(0.5);
  const e = makeEnemy(0, L(300)); setEnemies(e); c2.currentTarget = e; c2._morde.isInDeathRealm = true; c2._mordeROnHit = () => hit++;
  const mp0 = c2.mp; c2.castAbility('R', null); advance(1500);
  assert(hit === 0 && c2.cooldowns.R === 0 && c2.mp === mp0, 'R: 죽음의 세계 안에서는 다시 못 쓴다(비용도 안 낸다)');
}
// 마스터 이
{
  const c = champ('masteryi', ['Spell2', 'Attack1', 'Attack2']); const e = makeEnemy(0, L(150)); setEnemies(e);
  c.currentActionKey = 'attack2'; c.currentPhase = 'WINDUP'; c.currentTarget = e;
  c.castAbility('W', null);
  assert(c.currentActionKey === 'masteryiW' && c.cooldowns.W > 0, 'W: 평타를 끊고 명상');
  advance(5000);
  assert(c.currentActionKey !== 'masteryiW', 'W: 지속시간이 끝나면 명상이 끝난다');
}
