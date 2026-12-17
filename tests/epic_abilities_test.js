// 255차: 에픽 몬스터 특수 능력(드래곤 공격·바론·전령·공허 유충)을 node에서 점검한다.
// 수치: CommunityDragon sru_dragon_*/sru_baron/sru_riftherald/sru_horde_mini .bin + 위키 Baron Nashor·Rift Herald·Voidgrub camp.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

class V3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new V3(this.x, this.y, this.z); }
}
class Obj { constructor() { this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0 }; this.scale = new V3(1, 1, 1); this.scale.setScalar = () => {}; this.children = []; }
  add(c) { this.children.push(c); c.parent = this; } remove(c) { this.children = this.children.filter((x) => x !== c); } }
const THREE = { Group: Obj, Mesh: Obj, Vector3: V3, CylinderGeometry: function () {}, MeshStandardMaterial: function () {} };

const dealt = [], statuses = [];
const ctx = {
  console, Math, JSON, Object, Array, Set, Map, Infinity, isFinite, String, DataView, Uint16Array, Uint32Array, THREE,
  performance: { now: () => 0 },
  DAMAGE_TYPE: { PHYSICAL: 'PHYSICAL', MAGICAL: 'MAGICAL', TRUE: 'TRUE' },
  PLAYER_TEAM: 'BLUE', getTurretGameTimeSec: () => 0,
  GAME_MAP_ID: 'sr', srLolToWorld: ([x, z]) => ({ x: x / 100, z: z / 100 }), srWorldToLol: (p) => [p.x * 100, p.z * 100],
  lolRangeToWorld: (x) => x / 100,
  getWorldPosition: (e) => (e.root ? e.root.position : e.mesh ? e.mesh.position : e.position),
  getCollisionRadius: (e) => (e.collisionRadius != null ? e.collisionRadius : e.radius || 0),
  applyDamage: (t, r) => { dealt.push({ t, r }); const v = r.rawDamage; t.hp -= v; return v; },
  applyStatus: (t, e) => { statuses.push({ t, e }); },
  calculateDamage: (r) => r.rawDamage,
};
vm.createContext(ctx);
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
vm.runInContext(src('src/world/jungle_system.js') + '\n' + src('src/world/epic_abilities.js') + '\nthis.M = () => jungleMonsters; this.adv = (s) => { _jungleSimTime += s; };', ctx);
const champs = [];
ctx.listChampionUnits = () => champs;
const mk = (team, x, z, extra = {}) => { const c = { championId: 'garen', isChampion: true, team, hp: 2000, maxHp: 2000, collisionRadius: 0.65, root: { position: new V3(x, 0, z) }, ...extra }; champs.push(c); return c; };
const mon = (kind, x = 50, z = 50, lv = 1) => vm.runInContext('createJungleMonster', ctx)(kind, [x * 100, z * 100], [x * 100, z * 100 + 100], { def: { leash: 2000, units: [] }, alive: [] }, lv);
const ev = (s) => vm.runInContext(s, ctx);
const reset = () => { dealt.length = 0; statuses.length = 0; champs.length = 0; };

// 1. 드래곤 공격: 공격력 100% + 대상 현재 체력 비율(.bin PercentCurrentHealthRatio)
reset();
const fire = mon('sru_dragon_fire');
const a = mk('BLUE', 54, 50), b = mk('BLUE', 54, 52.5), c = mk('RED', 54, 58);
ev('epicOnAttack')(fire, a);
assert(near(dealt[0].r.rawDamage, fire.attackDamage + 2000 * 0.05) && dealt[0].r.isBasicAttack, '화염 드래곤: 공격력 + 현재 체력 5%');
assert(dealt.some((x) => x.t === b) && !dealt.some((x) => x.t === c), '화염 드래곤: 대상 주변 350 광역(밖은 안 맞음)');
reset();
const earth = mon('sru_dragon_earth'); const t1 = mk('BLUE', 52, 50);
ev('epicOnAttack')(earth, t1);
assert(near(dealt[0].r.rawDamage, earth.attackDamage + 2000 * 0.07), '대지 드래곤: 현재 체력 7%');
reset();
const water = mon('sru_dragon_water'); const t2 = mk('BLUE', 52, 50);
ev('epicOnAttack')(water, t2);
assert(statuses.some((s) => s.t === t2 && s.e.type === 'SLOW' && s.e.value === 0.3 && s.e.duration === 2), '바다 드래곤: 공격이 30% 2초 둔화(위키)');
// 마법공학: 4번째 공격마다 최대 4명에게 튀는 번개 + 40% 둔화 2초(줄어듦)
reset();
const hex = mon('sru_dragon_hextech');
const h1 = mk('BLUE', 52, 50), h2 = mk('BLUE', 55, 50), h3 = mk('BLUE', 58, 50), h4 = mk('BLUE', 61, 50), h5 = mk('BLUE', 64, 50);
for (let i = 0; i < 3; i++) ev('epicOnAttack')(hex, h1);
assert(!statuses.some((s) => s.e.id === 'sru_dragon_hextech_Attack2_Slow'), '마법공학: 1~3번째 공격은 번개 없음');
ev('epicOnAttack')(hex, h1);
const slowed = statuses.filter((s) => s.e.id === 'sru_dragon_hextech_Attack2_Slow');
assert(slowed.length === 4 && slowed.every((s) => s.e.value === 0.4 && s.e.duration === 2 && s.e.decayLinear) && !slowed.some((s) => s.t === h5), '4번째 공격: 700 안 최대 4명, 40% 둔화 2초');
reset();
const chem = mon('sru_dragon_chemtech'); chem.state = 'combat'; chem.hp = chem.maxHp * 0.5;
assert(near(ev('epicAttackSpeedMult')(chem), 2), '화학공학: 체력 50%면 추가 공속 100%(잃은 체력 1%당 2%)');
chem.hp = 1; assert(near(ev('epicAttackSpeedMult')(chem), 3, 1e-3), '화학공학: 추가 공속 최대 200%(ASMax 2)');
const air = mon('sru_dragon_air'); air.state = 'combat'; air.aggroTarget = mk('BLUE', 55, 50);
assert(near(ev('epicMoveSpeedMult')(air), 1.5), '바람 드래곤: 1200 안 대상 추격 이동 속도 +50%');
reset();
const elder = mon('sru_dragon_elder', 50, 50, 13); const e1 = mk('BLUE', 53, 50), e2 = mk('BLUE', 50, 60);
ev('epicOnAttack')(elder, e1);
assert(dealt.some((x) => x.t === e2), '장로 드래곤: 1500 안 두 번째 챔피언에게도 숨결');

// 2. 내셔 남작
reset();
const baron = mon('sru_baron', 50, 50, 11); baron.state = 'combat';
const bA = mk('BLUE', 50, 55), bB = mk('BLUE', 51, 56);
baron.aggroTarget = bA;
ev('epicOnAttack')(baron, bA);
assert(ev('epicCorruptionStacks')(bA) >= 1 && statuses.some((s) => s.t === bA && s.e.type === 'ARMOR_SHRED_FLAT') && statuses.some((s) => s.e.type === 'MR_SHRED'), '공허 부식: 방어력·마법 저항력 감소 중첩');
assert(dealt.some((x) => x.r.damageType === 'MAGICAL' && near(x.r.rawDamage, baron.attackDamage * 0.35)), '부식: 공격력 35% 추가 마법 피해');
const g = ev('epicDamageTaken')(baron, bA, 100, {});
const g2 = ev('epicDamageTaken')(baron, bB, 100, {});
assert(g === 50 && g2 === 100, '바론의 시선: 마지막으로 친 대상에게서 받는 피해 50%');
for (let i = 0; i < 5; i++) ev('epicOnAttack')(baron, bA);
assert(baron._epic.pendingAbility === true, '6번째 공격 → 능력 준비');
ev('_epicSt')(baron).cycleIdx = 3; // 다음 능력 = 촉수 띄우기
assert(ev('epicTick')(baron, 0.016) === true && baron._epic.cast.kind === 'tentacle', '능력 시전 중에는 평타 없음(촉수)');
statuses.length = 0;
ctx.adv(1.3); ev('epicTick')(baron, 0.016);
assert(statuses.some((s) => s.t === bA && s.e.type === 'KNOCKUP' && s.e.duration === 1.25), '촉수: 1.25초 뒤 대상 자리 띄우기 1.25초');
ctx.adv(0.1); ev('epicTick')(baron, 0.016);
assert(!baron._epic.cast, '시전 끝');
// 뒤쪽이 더 많으면 뒤쪽 가시(기절 0.5초)
reset();
baron.body.rotation.y = 0; // +z를 본다
const r1 = mk('BLUE', 50, 47.6), r2 = mk('BLUE', 50.5, 47.4), f1 = mk('BLUE', 50, 55);
assert(ev('epicBaronRearHeavy')(baron) === true, '뒤쪽 유닛이 더 많다');
ev('epicBaronStartAbility')(baron, f1);
assert(baron._epic.cast.kind === 'rear', '→ 뒤쪽 가시');
ctx.adv(0.4); ev('epicTick')(baron, 0.016);
assert(statuses.some((s) => s.t === r1 && s.e.type === 'STUN' && s.e.duration === 0.5) && !statuses.some((s) => s.t === f1 && s.e.type === 'STUN'), '뒤쪽 가시: 뒤 유닛 0.5초 기절');
// 사냥꾼 형태: 챔피언마다 현재 체력 20%, 이어서 맞을수록 절반
reset(); baron._epic.cast = null;
const hA = mk('BLUE', 52, 52), hB = mk('BLUE', 48, 52);
baron._epic.form = 'hunting'; baron._epic.cycleIdx = 1; baron.body.rotation.y = 0;
ev('epicBaronStartAbility')(baron, hA);
ctx.adv(1); ev('epicTick')(baron, 0.016);
const hd = dealt.filter((x) => x.r.damageType === 'MAGICAL').map((x) => x.r.rawDamage).sort((p, q) => q - p);
assert(hd.length === 2 && near(hd[0], 400) && near(hd[1], 200), '사냥꾼 바론 번개: 현재 체력 20%, 다음 대상은 절반');

// 3. 협곡의 전령
reset();
const her = mon('sru_riftherald', 50, 50, 9); her.body.rotation.y = 0;
const front = mk('BLUE', 50, 52), back = mk('BLUE', 50, 48);
assert(ev('epicHeraldEyeHit')(her, front, { isBasicAttack: true }) === 0, '앞에서 친 평타는 눈을 못 맞힌다');
assert(near(ev('epicHeraldEyeHit')(her, back, { isBasicAttack: true }), her.maxHp * 0.12), '뒤에서 친 평타: 최대 체력 12% 추가');
assert(ev('epicHeraldEyeHit')(her, back, { isBasicAttack: true }) === 0, '눈은 6초 동안 닫힌다');
ctx.adv(6.1);
assert(ev('epicHeraldEyeOpen')(her), '6초 뒤 다시 열린다');
her.hp = her.maxHp * 0.1;
assert(!ev('epicHeraldEyeOpen')(her), '체력 15% 아래에서는 열리지 않는다');
her.hp = her.maxHp;
const m1 = { isMinion: true, hp: 1000, maxHp: 1000, mesh: { position: new V3(50, 0, 52) }, radius: 0.5 };
ev('epicOnAttack')(her, m1);
assert(near(dealt[0].r.rawDamage, (her.attackDamage + 1000 * 0.2) * 1.5), '전령 평타: 현재 체력 20% 추가, 챔피언 아니면 50% 더');
assert(ev('epicCcImmune')(her) && ev('epicCcImmune')(baron), '전령·바론은 군중 제어 면역');
her.state = 'combat'; her.aggroTarget = front; her._epic.firstDamager = front;
assert(ev('epicTick')(her, 0.016) && her._epic.cast.kind === 'charge', '전투 시작: 돌진 준비 2.5초');
reset(); champs.push(front);
ctx.adv(2.6); for (let i = 0; i < 20; i++) { ctx.adv(0.02); ev('epicTick')(her, 0.02); }
assert(dealt.some((x) => x.t === front && near(x.r.rawDamage, her.attackDamage * 2)) && front._pullState, '돌진: 경로의 적에게 200% 공격력 + 옆으로 밀침');
her._epic.cast = null; her.hp = her.maxHp * 0.65;
ev('epicTick')(her, 0.016);
assert(her._epic.cast && her._epic.cast.kind === 'swipe', '체력 66% 아래: 휘두르기(HeraldSpinAttack 0.66)');

// 4. 공허 유충
reset();
const camp = { def: { leash: 800, units: [] }, alive: [] };
const mkG = (x) => { const u = vm.runInContext('createJungleMonster', ctx)('sru_horde', [x * 100, 5000], [x * 100, 5100], camp, 7); camp.alive.push(u); return u; };
const g1 = mkG(50), g2b = mkG(52), g3 = mkG(54);
g2b.hp = g2b.maxHp * 0.5;
const before = g2b.hp;
const heals = ev('epicGrubDefensive')(g1);
const expect = g2b.maxHp * 0.3 + (g2b.maxHp - before) * 0.3;
assert(heals.length === 2 && near(g2b.hp, before + expect), '방어 수단: 30% 최대 + 30% 잃은 체력 회복');
assert(g3.maxHp > 1300 && near(g3.hp, g3.maxHp), '넘친 회복은 추가 체력');
g2b.state = 'combat'; g2b._epic.hordeAt = Infinity; const h0 = g2b.hp; // 이 유충은 무리 부르기를 미룬다
ev('epicTick')(g2b, 5);
assert(near(h0 - g2b.hp, expect / 2, 1e-3), '회복한 만큼 10초에 걸쳐 스스로 피해');
const n0 = ctx.M().length;
g3.state = 'combat'; g3.aggroTarget = mk('BLUE', 54, 51);
ev('epicTick')(g3, 0.016);
const mites = ctx.M().filter((u) => u.kind === 'sru_horde_mini');
assert(ctx.M().length === n0 + 4 && mites.length === 4 && mites.every((m) => m.state === 'combat' && m.maxHp === 180 + 30 * 6), '무리: 공허 진드기 4마리(체력 180+30/레벨)');
ev('epicTick')(g3, 0.016);
assert(ctx.M().filter((u) => u.kind === 'sru_horde_mini').length === 4, '12초 안에는 더 부르지 않는다');
for (let i = 0; i < 7; i++) for (const m of mites) if (!m.isDead) ev('epicTick')(m, 1);
assert(mites.every((m) => m.isDead), '진드기는 6초에 걸쳐 체력이 줄어 사라진다');

console.log(`epic_abilities_test: ${pass} passed`);
