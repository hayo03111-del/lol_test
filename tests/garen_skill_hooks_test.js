// 191차: 가렌 스킬 연결 지점(CHAMPION_SKILL_HOOKS.garen, garen.js) 테스트.
// 예전엔 공용 _castQ/W/E/R(controller_casting.js) 안의 if (championId === 'garen') 분기였던 동작을 garen.js로 옮겼다.
// 실제 소스를 VM에 올려(하네스는 olaf_test.js와 같다) 가렌 Q·W·E·R을 입력 경로(castAbility)로 써 보고 결과를 확인한다.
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
const active = (u, id) => (u.statusEffects || []).some((e) => e.id === id && e.expiresAt > now);
function garen() {
  const c = makeChamp('garen', GAREN_CLIPS);
  c.fx = []; c._garenFxPlay = (k) => c.fx.push(k);
  c.actionData = { hasRChannel: false, rCast: { clips: ['Spell4'], startup: 0.435, recovery: 0.3, duration: 1, dmg: 0, cancelable: false } };
  c.sequencePlayer = { isPlaying: false, cancel() {}, stop() {} };
  c.root.quaternion = { clone() { return { invert() { return this; } }; } };
  c.skillLevels = { Q: 3, W: 3, E: 3, R: 2 }; c.champLevel = 9;
  return c;
}
const cd = CHAMPION_DATA.garen;
// 연결 지점 표
{
  const hooks = vm.runInContext('CHAMPION_SKILL_HOOKS.garen', context);
  assert(hooks && typeof hooks.empowerQCast === 'function' && hooks.empowerQUsesDataWindow && hooks.empowerQResumeIfIdle
    && typeof hooks.eChannelStart === 'function' && typeof hooks.eChannelTick === 'function'
    && typeof hooks.rCastStart === 'function' && hooks.ownVfx(null, 'R') && !hooks.ownVfx(null, 'Q') && typeof hooks.eChannelEnd === 'function' && typeof hooks.rOnHit === 'function', '연결 지점: garen.js가 Q·E·R 칸을 채운다');
  const s = read('src/core/controller_casting.js');
  assert(!/championId === 'garen'|championId !== 'garen'/.test(s.replace(/^\s*\/\/.*$/gm, '')), '공용 시전 파일 코드에 가렌 분기가 남아 있지 않다(주석 제외)');
}
// Q(결단): 이동 속도 버프, 강화 평타 4.5초, 서브 상태, 원작 이펙트
{
  const c = garen(); const e = makeEnemy(0, L(150)); setEnemies(e);
  c.castAbility('Q', null);
  assert(active(c, 'garenQ_ms') && c.cooldowns.Q > 0, 'Q: 이동 속도 버프, 재사용 대기시간');
  const ov = c.attackOverrides.find((o) => o.id === 'Q');
  assert(ov && c.isSubStateActive('Q'), 'Q: 다음 평타 강화 예약(서브 상태 Q)');
  assert(c.fx.join() === 'qCast,qSword', 'Q: 원작 이펙트(시전·검)');
  assert(cd.Q.enhancedWindow === 4.5, 'Q: 강화 평타 유효 시간 데이터 4.5초');
}
{
  const c = garen(); const e = makeEnemy(0, L(150)); setEnemies(e); c.currentTarget = e;
  c.castAbility('Q', null);
  assert(c.resumed === 1, 'Q: 행동 없이 대상이 있으면 바로 재교전(강화 평타가 곧바로 나가게)');
}
// W(용기): 행동 상태를 바꾸지 않고 즉시 보호막·피해 감소·강인함
{
  const c = garen(); c.currentActionKey = 'eChannel'; c.currentPhase = 'ACTIVE';
  c.castAbility('W', null);
  assert(active(c, 'garenW_dr') && active(c, 'garenW_tenacity') && c.shield > 0 && c.cooldowns.W > 0, 'W: 피해 감소·강인함·보호막');
  assert(c.currentActionKey === 'eChannel' && c.fx.join() === 'wCast', 'W: E 회전을 끊지 않음, 원작 이펙트');
  const s = garen(); context.applyStatus(s, { id: 'sil', type: 'SILENCE', duration: 1, value: 1 });
  s.castAbility('W', null);
  assert(!active(s, 'garenW_dr') && s.cooldowns.W === 0, 'W: 침묵 중에는 안 나감');
}
// E(심판): 회전 중 유령화, 범위 안 모든 적 피해, 미니언 75%, 챔피언만 방어력 감소, 회전 끝나면 유령화 해제
{
  const c = garen();
  const a = makeEnemy(0, L(100)), m = makeEnemy(0, L(-100), { isChampion: false, isMinion: true }), far = makeEnemy(0, L(900));
  setEnemies(a, m, far);
  c.castAbility('E', new Vector3(0, 0, L(300)));
  assert(c.currentActionKey === 'eChannel' && active(c, 'garenE_ghost') && c.fx[0] === 'eSpin', 'E: 회전 시작 - 유령화, 회전 고리');
  tick(c, 3.5);
  const dA = a.maxHp - a.hp, dM = m.maxHp - m.hp;
  assert(dA > 0 && dM > 0 && far.hp === far.maxHp, 'E: 범위 안 적은 맞고 먼 적은 안 맞음');
  assert(Math.abs(dM / dA - 0.75 / 1.25) < 0.02, 'E: 미니언은 75%, 가장 가까운 챔피언은 25% 추가(같은 거리)');
  assert(active(a, 'garenE_shred') && !active(m, 'garenE_shred'), 'E: 챔피언만 6타 뒤 방어력 감소');
  assert(c.currentActionKey === null && !active(c, 'garenE_ghost'), 'E: 회전이 끝나면 유령화 해제');
}
// R(데마시아의 정의): 대상 드러내기, 잃은 체력 비례 고정 피해, 판정 전에 죽은 대상에게는 피해 없음
{
  const c = garen(); const e = makeEnemy(0, L(300), { hp: 1200 }); setEnemies(e); c.currentTarget = e;
  reveals.length = 0;
  c.castAbility('R', null);
  assert(reveals.length === 1 && reveals[0][0] === e && reveals[0][1] === 1, 'R: 시전 시작 시 대상을 1초 드러냄');
  advance(1500);
  const lvl = 2, expect = cd.R.baseDamageByLevel[lvl - 1] + (3000 - 1200) * cd.R.missingHpPercentByLevel[lvl - 1] / 100;
  assert(Math.abs((1200 - e.hp) - expect) < 1e-6, 'R: 기본 피해 + 잃은 체력 비례 고정 피해');
  assert(c.fx.join() === 'rCast,rImpact', 'R: 원작 이펙트(손 섬광·내리꽂는 검)');
  const c2 = garen(); const e2 = makeEnemy(0, L(300), { hp: 1200 }); setEnemies(e2); c2.currentTarget = e2;
  c2.castAbility('R', null); e2.hp = 0; advance(1500);
  assert(e2.hp === 0 && !c2.fx.includes('rImpact'), 'R: 판정 전에 죽은 대상에게는 피해 없음');
}
// E 회전 중 R: 회전을 끝내고 일반 R
{
  const c = garen(); const e = makeEnemy(0, L(200), { hp: 1500 }); setEnemies(e); c.currentTarget = e;
  c.castAbility('E', null); tick(c, 1.0);
  c.castAbility('R', null); tick(c, 1.5);
  assert(c.fx.includes('rImpact') && !active(c, 'garenE_ghost') && c.cooldowns.R > 0, 'E 회전 중 R: 회전을 끝내고 R 적중');
}
