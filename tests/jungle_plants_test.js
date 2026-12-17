// 254차: 정글 식물(폭발 꽃·꿀열매·정찰 식물)을 node에서 점검한다. 수치는 위키 Jungle plants, 자리는 Map11 PlantLoc.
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
class Obj { constructor() { this.position = new V3(); this.rotation = { x: 0, y: 0, z: 0 }; this.scale = new V3(1, 1, 1); this.scale.setScalar = () => {}; this.children = []; this.parent = null; }
  add(c) { this.children.push(c); c.parent = this; } remove(c) { this.children = this.children.filter((x) => x !== c); c.parent = null; } }
const THREE = { Group: Obj, Mesh: Obj, Vector3: V3, CylinderGeometry: function () {}, MeshStandardMaterial: function () {} };

let gameSec = 0;
const statuses = [], reveals = [];
const ctx = {
  console, Math, JSON, Object, Array, Set, Map, Infinity, isFinite, String, DataView, Uint16Array, Uint32Array, THREE,
  performance: { now: () => 0 },
  DAMAGE_TYPE: { PHYSICAL: 'PHYSICAL', MAGICAL: 'MAGICAL', TRUE: 'TRUE' },
  PLAYER_TEAM: 'BLUE',
  getTurretGameTimeSec: () => gameSec,
  GAME_MAP_ID: 'sr', srLolToWorld: ([x, z]) => ({ x: x / 100, z: z / 100 }), srWorldToLol: (p) => [p.x * 100, p.z * 100],
  lolRangeToWorld: (x) => x / 100,
  getWorldPosition: (e) => (e.root ? e.root.position : e.mesh ? e.mesh.position : e.position),
  getCollisionRadius: (e) => (e.collisionRadius != null ? e.collisionRadius : e.radius || 0),
  applyStatus: (t, e) => { statuses.push({ t, e }); },
  visionSystem: { enabled: true, revealUnit: (u, sec, team) => reveals.push({ u, sec, team }), isPointVisibleTo: () => true },
};
vm.createContext(ctx);
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
vm.runInContext(src('src/world/jungle_system.js') + '\n' + src('src/world/jungle_plants.js') + '\nthis.P = () => junglePlants; this.M = () => jungleMonsters;', ctx);
const champs = [];
ctx.listChampionUnits = () => champs;
const mk = (team, x, z, extra = {}) => { const c = { championId: 'garen', isChampion: true, team, hp: 500, maxHp: 1000, mp: 0, maxMp: 400, champLevel: 1, collisionRadius: 0.65, root: { position: new V3(x, 0, z), rotation: { y: 0 } }, ...extra }; champs.push(c); return c; };
const R = vm.runInContext('JUNGLE_PLANT_RULES', ctx), S = vm.runInContext('SR_PLANT_SPOTS', ctx), D = vm.runInContext('JUNGLE_UNIT_DATA', ctx);
const tick = (dt) => { gameSec += dt; vm.runInContext('junglePlantsTick', ctx)(dt, gameSec); };
const plantsOf = (t) => ctx.P().filter((p) => p.plantType === t);

// 1. 자리·종류(Map11 PlantLoc): 폭발 꽃 8(안쪽 4·바깥쪽 4), 정찰 식물 사분면 4(자리 6), 꿀열매 강 위·아래 묶음
assert(S.blast.length === 8 && S.blast.filter((b) => b.inner).length === 4, '폭발 꽃 자리 8곳(안쪽 4·바깥쪽 4)');
assert(S.scryer.length === 4 && S.scryer.reduce((n, q) => n + q.spots.length, 0) === 6, '정찰 식물 사분면 4, 자리 6곳');
assert(S.scryerLate.length === 10 && /lateOpenSec: 900, lateRespawn: \[90, 120\]/.test(fs.readFileSync(path.join(__dirname, '..', 'src/world/jungle_plants.js'), 'utf8')), '258차: 15:00·원소 협곡 변환 뒤 열리는 원작 PlantLocLateBloom 10곳(재생성 90~120초)');
assert(S.honey.top.reduce((n, c) => n + c.length, 0) === 24 && S.honey.bottom.reduce((n, c) => n + c.length, 0) === 22, '꿀열매 자리: 위쪽 강 24, 아래쪽 강 22(PlantLoc8~55)');
// 원작 CharacterRecords: 체력 1, unitTags에 Special_UntargetableBySpells. skinScale 0.7/0.7/0.5.
for (const k of ['sru_plant_satchel', 'sru_plant_health', 'sru_plant_vision']) assert(D[k].hp === 1 && D[k].col === 80 && D[k].gold === 0 && D[k].exp === 0, `${k} 체력 1·유닛 반경 80·보상 없음`);
assert(vm.runInContext('JUNGLE_SKIN_SCALE.sru_plant_vision', ctx) === 0.5 && vm.runInContext('JUNGLE_SKIN_SCALE.sru_plant_satchel', ctx) === 0.7, '식물 skinScale(원작 skin0)');

// 2. 시간표: 정찰 식물 3:00~3:30, 안쪽 폭발 꽃 1:15~1:25, 봉오리 60초 뒤 식물
vm.runInContext('_plantRand = () => 0.5; junglePlantsInit()', ctx);
tick(74);
assert(plantsOf('blast').length === 0, '1:14 - 폭발 꽃 없음');
tick(6);
assert(plantsOf('blast').length === 4 && plantsOf('blast').every((p) => p._bud && p.isUntargetable), '1:20 - 안쪽 폭발 꽃 4개 봉오리(대상 지정 불가)');
assert(vm.runInContext('junglePlantsTargetableFor', ctx)('BLUE').length === 0, '봉오리는 평타 대상 후보가 아니다');
tick(60);
assert(plantsOf('blast').length === 4 && plantsOf('blast').every((p) => !p._bud && !p.isUntargetable), '60초 뒤 다 자란 폭발 꽃');
assert(ctx.M().every((m) => !m.isJunglePlant), '식물은 몬스터 목록(스킬·포탑·미니언 대상)에 없다');
tick(195 - gameSec);
assert(plantsOf('scryer').length === 4, '3:15 - 정찰 식물 사분면마다 하나');
const scL = plantsOf('scryer').find((p) => p._plantSlot.id === 'scryerL');
assert(near(scL.mesh.position.x, 36.51) && near(scL.mesh.position.z, 85.81), '첫 정찰 식물은 사이드 라인 쪽 자리(PlantLoc56)');
tick(375 - gameSec);
assert(plantsOf('honey').length === 2, '6:15 - 꿀열매 강 위·아래 하나씩');
const honeyTop = plantsOf('honey').find((p) => p._plantSlot.half === 'top');
assert(honeyTop._cluster < 2, '첫 꿀열매는 바론 둥지에 가까운 묶음');
assert(vm.runInContext('honeyUnlockedClusters', ctx)(360) === 2 && vm.runInContext('honeyUnlockedClusters', ctx)(360 + 240 * 4) === 6, '꿀열매 자리: 6:00 둥지 근처 2묶음 → 라인 쪽으로 늘어남');
tick(560 - gameSec);
assert(plantsOf('blast').length === 8, '9:15 - 바깥쪽 폭발 꽃까지 8개');

// 3. 폭발 꽃: 반경 325 안 유닛(때린 챔피언 포함)을 꽃에서 900 떨어진 곳으로 1초 동안 날린다
const blast = plantsOf('blast').find((p) => !p._bud && p._plantSlot.id === 'blastL1');
const bp = blast.mesh.position;
const atk = mk('BLUE', bp.x + 1.5, bp.z, {});
const ally = mk('BLUE', bp.x, bp.z - 3.0, {});
const far = mk('RED', bp.x + 5, bp.z, {});
assert(vm.runInContext('junglePlantHit', ctx)(blast, atk) === true, '폭발 꽃: 평타 한 번에 터진다');
assert(blast.isDead && !ctx.P().includes(blast), '터진 꽃은 목록에서 빠진다');
assert(atk._pullState && near(atk._pullState.to.x, bp.x + 9) && near(atk._pullState.to.z, bp.z) && atk._pullState.duration === 1 && atk._pullState.overTerrain, '때린 챔피언도 꽃 반대쪽 900으로(지형을 넘어)');
assert(ally._pullState && near(ally._pullState.to.z, bp.z - 9), '반경 안 아군도 날아간다');
assert(!far._pullState, '반경(325) 밖은 그대로');
const slot = blast._plantSlot;
assert(slot.nextAt >= gameSec + 300 && slot.nextAt <= gameSec + 420, '안쪽 폭발 꽃 재생성 5~7분');
champs.length = 0;

// 4. 꿀열매: 열매 5개 30초, 먹으면 체력 max(3.5%, 8+6×레벨) + 마나 6%, 35% 둔화 0.25초
const hf = plantsOf('honey').find((p) => !p._bud) || (tick(0), null);
assert(hf, '다 자란 꿀열매');
const eater = mk('BLUE', 0, 0, { hp: 500, maxHp: 1000, mp: 0, maxMp: 400, champLevel: 1 });
const eaterFar = mk('RED', 0, 0, {});
eater.root.position.set(hf.mesh.position.x + 20, 0, hf.mesh.position.z + 20); eaterFar.root.position.set(hf.mesh.position.x + 40, 0, hf.mesh.position.z);
vm.runInContext('junglePlantHit', ctx)(hf, eater);
const fruits = vm.runInContext('junglePlantsState()', ctx).fruits;
assert(fruits.length === 5 && fruits.every((f) => near(f.expiresAt, gameSec + 30)), '꿀열매: 열매 5개, 30초');
const f0 = fruits[0];
statuses.length = 0;
eater.root.position.set(f0.pos.x, 0, f0.pos.z);
tick(0.01);
assert(near(eater.hp, 535) && near(eater.mp, 24), '열매 하나: 체력 max(35, 14) = 35, 마나 6% = 24');
assert(statuses.some((s) => s.t === eater && s.e.type === 'SLOW' && s.e.value === 0.35 && s.e.duration === 0.25), '먹으면 35% 둔화 0.25초');
assert(vm.runInContext('junglePlantsState()', ctx).fruits.length === 4, '먹은 열매는 사라진다');
assert(vm.runInContext('junglePlantHoneyHeal', ctx)({ maxHp: 300, champLevel: 18 }) === 116, '18레벨 최소 회복 116(8 + 6×18)');
tick(30);
assert(vm.runInContext('junglePlantsState()', ctx).fruits.length === 0, '30초 뒤 남은 열매도 사라진다');
champs.length = 0;

// 5. 정찰 식물: 때린 챔피언이 바라보는 쪽 부채꼴 - 적 챔피언 3초, 그 밖의 적 12초 드러냄, 아군·뒤쪽은 아니다
const sc = plantsOf('scryer').find((p) => !p._bud);
const sp = sc.mesh.position;
const hitter = mk('BLUE', sp.x - 1.5, sp.z, {});
const foeAhead = mk('RED', sp.x + 8, sp.z + 1, {});
const foeBehind = mk('RED', sp.x - 8, sp.z, {});
const allyAhead = mk('BLUE', sp.x + 6, sp.z, {});
ctx.M().push({ isJungleMonster: true, kind: 'sru_gromp', mesh: { position: new V3(sp.x + 10, 0, sp.z - 1) }, radius: 1.2, isDead: false, team: 'NEUTRAL' });
reveals.length = 0;
vm.runInContext('junglePlantHit', ctx)(sc, hitter);
const rv = (u) => reveals.find((r) => r.u === u);
assert(rv(foeAhead) && rv(foeAhead).sec === 3 && rv(foeAhead).team === 'BLUE', '앞쪽 적 챔피언 3초 드러냄');
assert(!rv(foeBehind) && !rv(allyAhead), '뒤쪽 적·아군은 드러내지 않는다');
assert(reveals.some((r) => r.u.kind === 'sru_gromp' && r.sec === 12), '앞쪽 몬스터(챔피언 아님) 12초 드러냄');
assert(sc._plantSlot.nextAt >= gameSec + 200 && sc._plantSlot.nextAt <= gameSec + 260, '정찰 식물 재생성 200~260초(V26.01 위키)');

// 6. 스킬은 식물을 맞히지 못한다(평타 전용), 정리
assert(vm.runInContext('junglePlantHit', ctx)({ isJunglePlant: true, _bud: true }, hitter) === false, '봉오리는 터지지 않는다');
vm.runInContext('junglePlantsClear()', ctx);
assert(ctx.P().length === 0 && vm.runInContext('junglePlantsState()', ctx).slots.length === 0, '초기화하면 식물·자리 타이머가 비워진다');

console.log(`jungle_plants_test: ${pass} passed`);
