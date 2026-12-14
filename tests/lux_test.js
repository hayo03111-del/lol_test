// 207차: 럭스 전투 로직 테스트(위키 대조) - combat_core_bugfix_test.js와 같은 방식으로
// 실제 character_controller.js + lux.js를 로드하고, 무거운 생성자는
// 부르지 않고 Object.create(CharacterController.prototype)로 뼈대만 만든다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');

function assert(cond, msg) {
  if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; }
  else console.log('ok:', msg);
}

let now = 1000000;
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
  lerp(v,t){this.x+=(v.x-this.x)*t;this.y+=(v.y-this.y)*t;this.z+=(v.z-this.z)*t;return this;}
  applyQuaternion(){return this;}
  lerpVectors(a,b,t){this.x=a.x+(b.x-a.x)*t;this.y=a.y+(b.y-a.y)*t;this.z=a.z+(b.z-a.z)*t;return this;}
}
const ARENA = 50;
const stubs = {
  performance: { now: () => now },
  console,
  setTimeout: () => 0, clearTimeout: () => {},
  controller: null,
  PLAYER_TEAM: 'BLUE', ENEMY_TEAM: 'RED',
  getArmorShredPercent: () => 0, getMagicDamageReductionPercent: () => 0, getMrShredFlat: () => 0,
  itemSystemTick: () => {}, updateBars: () => {}, updateSkillUI: () => {}, refreshUnitCcTags: () => {},
  showSkillToast: () => {},
  damageEnemy: (enemy, dmg) => { enemy.hp = Math.max(0, enemy.hp - dmg); },
  placedDummies: [],
  getAllyChampions: () => stubs.allies || [],
  luxLolPlay: () => true, luxLolVfxActive: () => true, luxLolStop: () => {},
  allies: [],
  vfx: { spawn: () => {} },
  document: { getElementById: () => null },
  window: { HOWLING_ABYSS_MAP: {
    isInsidePlayableArea: (p) => Math.abs(p.x) <= ARENA && Math.abs(p.z) <= ARENA,
    clampPosition: (p) => { p.x = Math.max(-ARENA, Math.min(ARENA, p.x)); p.z = Math.max(-ARENA, Math.min(ARENA, p.z)); return p; },
  } },
  THREE: { Vector3, LoopOnce: 2200, MathUtils: { clamp: (v, a, b) => Math.max(a, Math.min(b, v)) } },
};
const context = vm.createContext(stubs);
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
vm.runInContext([
  read('src/core/00_global_constants.js'),
  read('src/core/01_status_effect_system.js'), read('src/core/shield_system.js'),
  read('src/core/01_hit_detection.js'),
  read('src/champions/champion_data.js'),
  read('src/champions/champion_ability_database.js'),
  read('src/core/character_controller.js'),
  read('src/core/controller_movement.js'),
  read('src/core/controller_combat.js'),
  read('src/core/controller_casting.js'),
  read('src/core/controller_lifecycle.js'),
  read('src/champions/lux.js'),
].join('\n') + `
this.CharacterController = CharacterController;
this.CHAMPION_DATA = CHAMPION_DATA;
this.STATE = STATE;
this.lolRangeToWorld = lolRangeToWorld;
this.getSlowPercent = getSlowPercent;
this.hasStatus = hasStatus;
this.getStatus = getStatus;
this.getCollisionRadius = getCollisionRadius;
this.tickStatusEffects = typeof tickStatusEffects === 'function' ? tickStatusEffects : null;
this.setController = (c) => { controller = c; };
this.getShieldById = getShieldById;
this.luxSlotBlockedByR = luxSlotBlockedByR;
this.CHAMPION_CAST_RULES = CHAMPION_CAST_RULES;
this.CHAMPION_ATTACK_HOOKS = CHAMPION_ATTACK_HOOKS;
this.CHAMPION_CONTROLLER_HOOKS = CHAMPION_CONTROLLER_HOOKS;
`, context);
const { CharacterController, CHAMPION_DATA, lolRangeToWorld, getStatus, setController, getShieldById, luxSlotBlockedByR, CHAMPION_CAST_RULES, CHAMPION_ATTACK_HOOKS } = context;
const D = CHAMPION_DATA.lux;
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

function makeLux(overrides = {}) {
  const c = Object.create(CharacterController.prototype);
  Object.assign(c, {
    championId: 'lux', team: 'BLUE', isChampion: true,
    root: { position: new Vector3(0, 0, 0), quaternion: {}, rotation: { y: 0 } },
    hp: 2000, maxHp: 2000, mp: 1000, maxMp: 1000, shield: 0, statusEffects: [],
    champLevel: 1, skillLevels: { Q: 1, W: 5, E: 1, R: 1 },
    cooldowns: { Q: 0, W: 0, E: 0, R: 0 },
    stats: { attackDamage: 60, abilityPower: 100, armor: 30, magicResist: 30, attackRange: 550 },
    collisionRadius: 0.5, attackOverrides: [], subStates: {},
    abilityResolver: { championId: 'lux' },
    state: 'IDLE', currentActionKey: null, currentPhase: null, currentTarget: null,
    _actionTimers: [],
    clips: ['Spell1', 'Spell2', 'Spell3', 'Spell4'].map((name) => ({ name, duration: 1 })), played: [],
    playFirstAvailable(names) { this.played.push(names[0]); }, faceDirectionInstant() {}, setState(s) { this.state = s; },
    _clearActionTimers() {}, _resumeAfterAction() {}, _payCost() { return true; },
  }, overrides);
  c._luxReset();
  setController(c);
  return c;
}
function makeAlly(x, z) {
  const pos = new Vector3(x, 0, z);
  return { isChampion: true, team: 'BLUE', hp: 1000, maxHp: 1000, shield: 0, statusEffects: [], collisionRadius: 0.1, mesh: { position: pos }, root: { position: pos } };
}
function makeEnemy(x, z) {
  const pos = new Vector3(x, 0, z);
  return { isChampion: true, team: 'RED', hp: 5000, maxHp: 5000, armor: 0, magicResist: 0, statusEffects: [], collisionRadius: 0.5, mesh: { position: pos }, root: { position: pos } };
}
function step(c, sec, dt = 1 / 60) { for (let t = 0; t < sec; t += dt) { now += dt * 1000; c._luxUpdate(dt); } }

// --- 데이터(위키 대조) ---
assert(D.stats.adGrowth === 3.3, '럭스 공격력 성장 3.3(위키 Module:ChampionData)');
assert(D.passive.apRatio === 0.35, '럭스 패시브 AP 35%');
assert(D.Q.apRatio === 0.75, '럭스 Q AP 75%');
{
  const c = makeLux({ champLevel: 18 }); const e = makeEnemy(0, 3);
  c._luxMark(e); const hp0 = e.hp; c._luxDetonateMark(e);
  assert(near(hp0 - e.hp, 200 + 35), `패시브 18레벨: 200 + AP 35% = 235 (실제 ${hp0 - e.hp})`);
}

// --- W: 대상마다 최대 2번, 앞 보호막에 더하고 지속시간 갱신 ---
{
  const c = makeLux(); const a = makeAlly(1, 0);
  const one = 100 + 0.4 * 100;
  const wand = { id: 1, lvl: 5, leg: 0 };
  c._luxShieldUnit(a, wand);
  now += 2000;
  wand.leg = 1; c._luxShieldUnit(a, wand);
  assert(near(a.shield, 2 * one), `W 2번째: 앞 보호막에 더해 ${2 * one} (실제 ${a.shield})`);
  now += 2000; // 첫 보호막 기준 4초 - 갱신됐으므로 남아 있어야 한다
  if (typeof context.tickShields === 'function') context.tickShields(a);
  const leftAfter = a.shieldEntries.filter((e) => String(e.id).startsWith('luxW:') && e.expiresAt > now).reduce((s, e) => s + e.amount, 0);
  assert(near(leftAfter, 2 * one), `W: 두 번째 통과가 지속시간을 갱신(첫 통과 4초 뒤에도 ${leftAfter})`);
  const c2 = makeLux(); const b = makeAlly(1, 0); const w2 = { id: 2, lvl: 5, leg: 0 };
  c2._luxShieldUnit(b, w2); c2._luxShieldUnit(b, { id: 3, lvl: 5, leg: 0 });
  const r3 = c2._luxShieldUnit(b, { id: 4, lvl: 5, leg: 1 });
  assert(r3 === false && near(b.shield, 2 * one), `W: 3번째는 효과 없음(최대 2중첩, 실제 ${b.shield})`);
}

// --- W 지팡이: 나갈 때 느려지고 돌아올 때 빨라진다, 끝까지 가는 시간은 거리/2400 ---
{
  const c = makeLux(); stubs.allies = [];
  c._luxCastW(new Vector3(0, 0, 50), true);
  const wand = c._lux.wands[0];
  assert(wand && c.shield > 0, 'W: 시전 시간 시작에 바로 던지고 럭스가 보호막을 받는다');
  const L = lolRangeToWorld(D.W.range), V = lolRangeToWorld(D.W.missileSpeed);
  step(c, 0.05);
  const p1 = Math.hypot(wand.pos.x, wand.pos.z);
  step(c, 0.05); const p2 = Math.hypot(wand.pos.x, wand.pos.z);
  let t = 0.1; while (c._lux.wands[0] && c._lux.wands[0].leg === 0 && t < 2) { step(c, 1 / 60); t += 1 / 60; }
  assert(Math.abs(t - L / V) < 0.04, `W: 끝까지 ${(L / V).toFixed(3)}초(실제 ${t.toFixed(3)})`);
  assert(p1 > V * 0.05 * 1.05, `W: 처음엔 2400보다 빠르다(0.05초에 ${p1.toFixed(3)} > ${(V * 0.05).toFixed(3)})`);
  const a0 = c._lux.wands[0].pos.clone(); step(c, 0.05); const s1 = Math.hypot(c._lux.wands[0].pos.x - a0.x, c._lux.wands[0].pos.z - a0.z);
  const a1 = c._lux.wands[0].pos.clone(); step(c, 0.2); const a2 = c._lux.wands[0] && c._lux.wands[0].pos.clone();
  const s2 = a2 ? Math.hypot(a2.x - a1.x, a2.z - a1.z) / 4 : Infinity;
  assert(s2 > s1, `W: 돌아올 때 빨라진다(${s1.toFixed(3)} → ${s2.toFixed(3)} / 0.05초)`);
  step(c, 2);
  assert(c._lux.wands.length === 0, 'W: 돌아와서 사라진다');
}

// --- W: 돌아온 자리 주변 아군(110 안)도 받는다 ---
{
  const c = makeLux(); const a = makeAlly(lolRangeToWorld(100), 0); stubs.allies = [a];
  c._luxCastW(new Vector3(0, 0, -50), true); // 아군과 다른 방향으로
  const before = a.shield;
  step(c, 2);
  assert(a.shield > before, `W: 돌아온 자리 110 안 아군 보호막(${a.shield})`);
  stubs.allies = [];
}

// --- W: 럭스가 죽으면 나가던 지팡이는 끝까지 가서 사라진다(돌아오지 않는다) ---
{
  const c = makeLux(); stubs.allies = [];
  c._luxCastW(new Vector3(0, 0, 50), true);
  step(c, 0.1);
  c.hp = 0; c.state = context.STATE.DEAD;
  context.CHAMPION_CONTROLLER_HOOKS.lux.onDeath(c);
  assert(c._lux.wands.length === 1, 'W: 죽어도 나가던 지팡이는 남는다');
  step(c, 0.6);
  assert(c._lux.wands.length === 0, 'W: 끝에서 사라진다');
  const c2 = makeLux(); c2._luxCastW(new Vector3(0, 0, 50), true); step(c2, 0.6);
  assert(c2._lux.wands[0] && c2._lux.wands[0].leg === 1, '(준비) 돌아오는 중');
  c2.hp = 0; c2.state = context.STATE.DEAD; context.CHAMPION_CONTROLLER_HOOKS.lux.onDeath(c2);
  assert(c2._lux.wands.length === 0, 'W: 돌아오던 지팡이는 죽으면 바로 사라진다');
}

// --- R: 시전 중 Q·W·E(첫 시전) 막기, E 재사용은 허용 ---
{
  const c = makeLux();
  c._luxCastR(new Vector3(0, 0, 50), true);
  assert(c.currentActionKey === 'luxR' && c.currentPhase === 'STARTUP', '(준비) R 시전 중');
  assert(luxSlotBlockedByR(c, 'Q') && luxSlotBlockedByR(c, 'W') && luxSlotBlockedByR(c, 'E'), 'R 시전 중 Q·W·E 첫 시전 막힘');
  c._lux.zone = { ready: true };
  assert(!luxSlotBlockedByR(c, 'E'), 'R 시전 중에도 E 재사용(터뜨리기)은 된다');
  assert(CHAMPION_CAST_RULES.lux.beforeGate(c, 'Q') === true, '시전 규칙: R 중 Q 입력은 버린다');
  c._lux.zone = null;
  c.currentPhase = 'RECOVERY';
  assert(!luxSlotBlockedByR(c, 'Q'), 'R 발사 뒤에는 Q 가능');
}

// --- R: 1초 미만 남은 표식은 1.25초로, 평타 선딜 시작은 0.25초로 ---
{
  const c = makeLux(); const e = makeEnemy(0, 5); const far = makeEnemy(0, lolRangeToWorld(6000));
  c._luxMark(e); c._luxMark(far);
  now += 5500; // 0.5초 남음
  c._luxCastR(new Vector3(0, 0, 50), true);
  assert(near(c._lux.marks.get(e) - now, 1250), 'R 시전: 0.5초 남은 표식 → 1.25초');
  assert(near(c._lux.marks.get(far) - now, 500), 'R 시전: 5000 밖 표식은 그대로');
  const c2 = makeLux(); const t = makeEnemy(0, 3); c2._luxMark(t);
  now += 5900; c2.currentTarget = t;
  CHAMPION_ATTACK_HOOKS.lux.onAttackSwingStart(c2, {});
  assert(near(c2._lux.marks.get(t) - now, 250), '평타 선딜 시작: 0.1초 남은 표식 → 0.25초');
  now += 0; const c3 = makeLux(); const t3 = makeEnemy(0, 3); c3._luxMark(t3); c3.currentTarget = t3;
  CHAMPION_ATTACK_HOOKS.lux.onAttackSwingStart(c3, {});
  assert(near(c3._lux.marks.get(t3) - now, 6000), '평타 선딜 시작: 넉넉히 남은 표식은 그대로');
}
