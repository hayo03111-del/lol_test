// 195차: 공용 평타 파일(controller_combat.js)의 챔피언별 분기를 각 챔피언 파일의 CHAMPION_ATTACK_HOOKS로 옮긴 것의 테스트.
// 하네스는 four_champ_skill_hooks_test.js와 같다. 옮기기 전후 결과가 같은지는 작업 때 실제 빌드로 따로 대조했다(27명, 702줄).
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


// ---- 195차: 평타 연결 지점 ----
const skillVal = vm.runInContext('skillVal', context);
const H = vm.runInContext('CHAMPION_ATTACK_HOOKS', context);
const QUAT = { clone() { return { invert() { return this; } }; } };
// 표와 공용 파일
{
  const code = read('src/core/controller_combat.js').replace(/^\s*\/\/.*$/gm, '');
  assert(!/championId\s*[!=]==\s*'/.test(code), '공용 평타 파일 코드에 챔피언 이름 비교가 하나도 없다(주석 제외)');
  const ids = ['aatrox', 'ahri', 'ashe', 'blitzcrank', 'chogath', 'darius', 'ezreal', 'garen', 'gwen', 'leesin', 'lissandra', 'lux', 'masteryi', 'mordekaiser',
    'nautilus', 'nilah', 'olaf', 'ornn', 'renekton', 'sett', 'shen', 'varus', 'vex', 'wukong', 'yasuo', 'yone'];
  const missing = ids.filter((id) => !new RegExp(`CHAMPION_ATTACK_HOOKS\\.${id} = \\{`).test(read(`src/champions/${id}.js`)));
  assert(missing.length === 0, `챔피언 26명이 자기 파일에서 평타 칸을 채운다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
  const known = new Set(['replaceAttackSwing', 'beforeAttackSwing', 'canStartAttackSwing', 'beforeAttackPick', 'attackHandIndex', 'comboAttackData', 'attackWindup',
    'onAttackSwingStart', 'onAttackRelease', 'replaceAttackRelease', 'adjustAttackResult', 'attackProjectileFx', 'meleeDealt', 'onHit', 'deferOverrideConsume',
    'onStructureHit', 'structureOverrideBonus', 'honeyFruit']);
  const bad = Object.entries(H).flatMap(([id, h]) => Object.keys(h).filter((k) => !known.has(k)).map((k) => id + '.' + k));
  assert(bad.length === 0, `칸 이름은 모두 공용 파일이 부르는 이름이다(오타 방지)${bad.length ? ' - ' + bad.join(',') : ''}`);
}
// 세트: 손 순서·오른손 선딜
{
  const c = makeChamp('sett', ['Attack1', 'Attack2']); c.root.quaternion = QUAT; c.comboIndex = 3;
  const q = { id: 'Q' };
  assert(H.sett.attackHandIndex(c, q) === 0 && H.sett.attackHandIndex(c, q) === 1 && H.sett.attackHandIndex(c, q) === 0, 'Q 강화 평타는 왼손 → 오른손 → 왼손');
  assert(H.sett.attackHandIndex(c, null) === 1 && H.sett.attackHandIndex(c, { id: 'X' }) === 1, '그 밖의 스윙은 콤보 순서(좌우 교대)');
  const mult = CHAMPION_DATA.sett.passive.rightHandAttackSpeedMultiplier;
  assert(mult > 1 && Math.abs(H.sett.attackWindup(c, 0.4, 'RIGHT') - 0.4 / mult) < 1e-9 && H.sett.attackWindup(c, 0.4, 'LEFT') === 0.4, '오른손은 선딜만 짧다');
}
// 가렌·다리우스: 강화 평타 소모 시점, 구조물 추가 피해
{
  assert(H.garen.deferOverrideConsume.includes('Q') && H.darius.deferOverrideConsume.includes('W'), '가렌 Q·다리우스 W는 실제 적중 때 소모');
  const g = makeChamp('garen', ['Attack1', 'Spell1']); g.root.quaternion = QUAT;
  g.attackOverrides = [{ id: 'Q', clips: ['Spell1'], oneShot: true, usesRemaining: 1 }];
  g._consumeAttackOverride(g.attackOverrides[0]);
  assert(g.attackOverrides.length === 1 && g.attackOverrides[0].usesRemaining === 1, '가렌 Q: 스윙 시작에는 소모하지 않는다');
  const cd = CHAMPION_DATA.garen, lvl = Math.max(1, g.skillLevels.Q || 1);
  const expect = skillVal(cd.Q.damageByLevel, lvl) + cd.Q.adRatio * g.stats.attackDamage;
  const got = []; g._onStructureBasicAttackHit({ isTurret: true, hp: 1000 }, 'Q', (u, r) => got.push(r.rawDamage));
  assert(got.length === 1 && Math.abs(got[0] - expect) < 1e-9 && g.attackOverrides.length === 0, '가렌 Q: 포탑에도 추가 피해, 그때 소모');
  assert(H.garen.structureOverrideBonus(g, 'W', cd) === null, '가렌: Q가 아닌 강화는 구조물 추가 피해 없음');
  const d = makeChamp('darius', ['Attack1']); const dcd = CHAMPION_DATA.darius;
  assert(Math.abs(H.darius.structureOverrideBonus(d, 'W', dcd) - d.stats.attackDamage * skillVal(dcd.W.bonusAdRatioByLevel, Math.max(1, d.skillLevels.W || 1))) < 1e-9, '다리우스 W: 구조물 추가 피해');
  const o = makeChamp('olaf', ['Attack1']); o.attackOverrides = [{ id: 'Z', clips: ['Attack1'], oneShot: true, usesRemaining: 1 }];
  o._consumeAttackOverride(o.attackOverrides[0]);
  assert(o.attackOverrides.length === 0, '미루는 칸이 없는 챔피언의 1회 강화는 스윙 시작에 소모');
}
// 야스오: R 뒤 치명타만 추가 방어력 무시
{
  const c = makeChamp('yasuo', ['Attack1']); c._yasuo.rArmorBuffUntil = now + 1000;
  const r1 = { bonusArmorIgnorePercent: 0 }, r2 = { bonusArmorIgnorePercent: 0 };
  H.yasuo.adjustAttackResult(c, r1, true); H.yasuo.adjustAttackResult(c, r2, false);
  assert(r1.bonusArmorIgnorePercent === CHAMPION_DATA.yasuo.R.armorIgnoreBonusPercent && r2.bonusArmorIgnorePercent === 0, '야스오: R 뒤 치명타만 추가 방어력 무시');
}
// 꿀열매: 칸이 없으면 0
{
  const c = makeChamp('garen', ['Attack1']);
  assert(c.consumeHoneyFruit() === 0, '꿀열매: 레넥톤이 아니면 아무 일도 없다');
}
