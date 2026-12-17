// 258차: 협곡 2026 시즌 규칙(아타칸 없음) - 포탑 플레이팅·보루·수정 과성장·외곽 약화·보상, 미니언 원작 성장식·이동 속도·경험치 나눔.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } clone() { return new V3(this.x, this.y, this.z); } add(o) { this.x += o.x; this.y += o.y; this.z += o.z; return this; } }
const ctx = { THREE: { Vector3: V3 }, console, Math, performance: { now: () => ctx.__nowMs }, __nowMs: 1e6 };
vm.createContext(ctx);
vm.runInContext(`
var GAME_MAP_ID = 'sr';
var __t = 0; function getTurretGameTimeSec() { return __t; } function turretNowMs() { return __t * 1000; }
var TURRET_TYPE = { OUTER1: 'outer1', OUTER2: 'outer2', INHIBITOR: 'inhibitor', NEXUS_TWIN: 'nexusTwin', NEXUS_WELL: 'nexusWell' };
var TURRET_DATA = { outer1: { goldReward: 50 }, outer2: { goldReward: 25 }, inhibitor: { goldReward: 25 }, nexusTwin: { goldReward: 50 } };
var TURRET_ATTACK_RANGE_LOL = 750;
function lolRangeToWorld(v) { return v; }
function getWorldPosition(u) { return u.pos; }
function getHorizontalDistance(a, b) { return Math.hypot(a.x - b.x, a.z - b.z); }
function getCollisionRadius() { return 0; }
function isChampionAlive(c) { return c.hp > 0; }
var __champs = []; function listChampionUnits() { return __champs; }
var __gold = new Map(); function grantGold(c, a) { __gold.set(c, (__gold.get(c) || 0) + a); return a; }
function isStructureProtected() { return false; }
function isDoubleArmorActive(t) { return !!t.__backdoor; }
var minions = [];
`, ctx);
vm.runInContext(read('src/world/sr_season_2026.js') + '\nthis.SR26 = SR26;', ctx);
const R = (code) => vm.runInContext(code, ctx);

// 1. 플레이팅(5장, 90/75/55/30%) + 장당 지역 골드 120 + 보루 중첩(30 + 850 안 적 챔피언당 4)
R(`var blueA = { team: 'BLUE', hp: 1000, champLevel: 1, root: { position: { x: 300, z: 0 } } };
var blueB = { team: 'BLUE', hp: 1000, champLevel: 1, root: { position: { x: 5000, z: 0 } } };
__champs = [blueA, blueB];
var T = { isTurret: true, type: 'outer1', team: 'RED', hp: 9000, maxHp: 9000, pos: new THREE.Vector3() };
sr26InitTurret(T);`);
assert(R('T._sr26Plates') === 5, '외곽 포탑 플레이팅 5장');
R('T.hp = 8000; sr26AfterTurretDamage(T)');
assert(R('T._sr26Plates') === 4 && R('__gold.get(blueA)') === 120 && !R('__gold.has(blueB)'), '90% 아래: 1장 깨짐, 1200 안 챔피언만 120');
assert(R('sr26BulwarkStacks(T)') === 1 && R('sr26BulwarkBonus(T)') === 34, '보루 1중첩 = 30 + 적 1명 × 4');
R('T.hp = 2000; sr26AfterTurretDamage(T)');
assert(R('T._sr26Plates') === 1 && R('__gold.get(blueA)') === 480, '한 번에 75·55·30% 문턱을 넘으면 3장 더(총 4장, 480골드)');
assert(R('sr26BulwarkStacks(T)') === 4 && R('sr26BulwarkBonus(T)') === 136, '보루 최대 4중첩 = 4 × 34');
R('__t = 21'); assert(R('sr26BulwarkStacks(T)') === 0, '보루는 20초 뒤 사라진다');
R('__champs = [blueA, blueB]; blueB.root.position = { x: 100, z: 0 }; T.hp = 9000; T._sr26Plates = 5; T._sr26Bulwark = []; T.hp = 8000; sr26AfterTurretDamage(T)');
assert(R('sr26BulwarkBonus(T)') === 38, '적 2명이면 30 + 8');

// 2. 외곽 포탑 약화: 12~15분 매분 골드 -10·저항 -15(최대 -40·-60)
for (const [t, steps] of [[600, 0], [660, 0], [719, 0], [720, 1], [840, 3], [900, 4], [2000, 4]]) assert(R(`sr26DecaySteps(${t})`) === steps, `약화 단계 ${t}s → ${steps}`);
assert(R('sr26TurretGlobalGold(T, 0)') === 50 && R('sr26TurretGlobalGold(T, 900)') === 10 && R('sr26OuterResistLoss(900)') === 60, '외곽 골드 50 → 10, 저항 -60');
assert(R("sr26TurretGlobalGold({ type: 'outer2' }, 900)") === 25, '내부 포탑은 약화 없음(25)');

// 3. 수정 과성장: 1:40 이후 나타나고, 최소 60초 → 240초 동안 최대로, 레벨 1: 2~3.3% · 18: 8.8~18.9%
R('__t = 0; var U = { isTurret: true, type: "outer2", team: "RED", hp: 5000, maxHp: 5000, pos: new THREE.Vector3() }; sr26InitTurret(U); __champs = [blueA]; blueA.root.position = { x: 2000, z: 0 };');
R('__t = 99; sr26TickOvergrowth(U)'); assert(R('U._sr26Og.shownAt') === null, '1:39에는 아직 없음');
R('blueA.root.position = { x: 300, z: 0 }; __t = 100; sr26TickOvergrowth(U)'); assert(R('U._sr26Og.shownAt') === null, '적이 근처에 있으면 미뤄진다');
R('blueA.root.position = { x: 2000, z: 0 }; __t = 130; sr26TickOvergrowth(U)'); assert(R('U._sr26Og.shownAt') === 130, '적이 떠나면 나타난다');
assert(near(R("sr26OvergrowthPct(U, 'BLUE', 150)"), 0.02), '레벨 1, 처음 60초는 2%');
assert(near(R("sr26OvergrowthPct(U, 'BLUE', 280)"), 0.02 + 0.013 * 0.5), '미뤄진 시간도 세어 150초째(최소 60 + 90/240) 중간값');
R('blueA.champLevel = 18');
assert(near(R("sr26OvergrowthPct(U, 'BLUE', 400)"), 0.189), '레벨 18, 5분 뒤 18.9%');
R('U.__backdoor = true'); assert(R('sr26ConsumeOvergrowth(U, blueA)') === 0 && R('U._sr26Og.shownAt') === 130, '백도어 보호 중에는 소모되지 않음');
R('U.__backdoor = false; __t = 400'); assert(near(R('sr26ConsumeOvergrowth(U, blueA)'), 0.189 * 5000), '챔피언 평타로 소모 - 최대 체력 18.9% 고정 피해');
assert(R('U._sr26Og.shownAt') === null && R('U._sr26Og.readyAt') === 490, '소모 뒤 90초 재생성 대기');
assert(R('sr26ConsumeOvergrowth(U, blueA)') === 0, '없으면 추가 피해 없음');

// 4. 근접 챔피언 +20%, 재생 한계
assert(R("sr26IncomingDamageMult(T, { source: { championId: 'garen' }, isRanged: false })") === 1.2 && R("sr26IncomingDamageMult(T, { source: { championId: 'ashe' }, isRanged: true })") === 1, '근접 챔피언만 +20%');
assert(R("sr26IncomingDamageMult(T, { source: { isMinion: true } })") === 1, '미니언은 그대로');
assert(R("sr26RegenCap({ type: 'inhibitor', hp: 1000, maxHp: 4750 })") === 0.3 && R("sr26RegenCap({ type: 'inhibitor', hp: 2000, maxHp: 4750 })") === 0.75 && R("sr26RegenCap({ type: 'nexusTwin', hp: 3000, maxHp: 3500 })") === 1, '재생 한계 억제기 30/75/100%');
assert(R("sr26RegenCap({ type: 'nexusTwin', hp: 1000, maxHp: 3500 })") === 0.4, '넥서스 포탑 40%');

// 5. 파괴 보상: 전역 50(약화 반영) + 지역(마지막 플레이팅 120 + 첫 포탑 300)
R('__gold = new Map(); __t = 300; blueA.root.position = { x: 100, z: 0 }; blueB.root.position = { x: 9000, z: 0 }; __champs = [blueA, blueB]; T._sr26Plates = 1; var controller = null;');
R('sr26RewardTurretDestroyed(T)');
assert(R('__gold.get(blueA)') === 50 + 420 && R('__gold.get(blueB)') === 50, '첫 포탑: 전역 50 + 근처 챔피언 120 + 300');
R('__gold = new Map(); T._sr26Plates = 1; sr26RewardTurretDestroyed(T)');
assert(R('__gold.get(blueA)') === 170, '두 번째부터는 첫 포탑 보너스 없음');
assert(ctx.SR26.startingGold === 500 && ctx.SR26.passiveGoldStartSec === 65 && near(ctx.SR26.passiveGoldPer5s, 10.2) && ctx.SR26.killGoldByLevel[17] === 420 && ctx.SR26.firstBloodGold === 100, 'map11 CLASSIC 골드 상수');

// 6. 원작 자료 대조: map11.bin CLASSIC 값과 같은지(받아 둔 원작 메시 포함)
assert(fs.existsSync(path.join(root, 'assets/jungle/turretovergrowth.bin')) && fs.existsSync(path.join(root, 'assets/jungle/turretovergrowth_skin48_tx_cm.webp')), '수정 과성장 원작 메시·텍스처');
assert(/turretovergrowth: 'turretovergrowth_skin48_tx_cm'/.test(read('src/world/jungle_system.js')), '메시 텍스처 연결');

// 7. 미니언(원작 캐릭터 bin + 위키 성장식)
const m = vm.createContext({ console, Math, THREE: { Vector3: V3 }, performance: { now: () => 0 } });
vm.runInContext(`var GAME_MAP_ID = 'sr'; var SR_WAVE = { WaveSpawnIntervalSecs: 30, InitialSpawnTimeSecs: 30, UpgradeIntervalSecs: 90 }; var __t = 0; function getTurretGameTimeSec() { return __t; }`, m);
const ms = read('src/world/minion_system.js');
vm.runInContext(ms.slice(ms.indexOf('const MINION_TYPE'), ms.indexOf('function getMinionGoldValue')) + ms.slice(ms.indexOf('function getMinionGoldValue')).split('\n}\n')[0] + '\n}\nthis.MINION_TYPE = MINION_TYPE;', m);
const M = (c) => vm.runInContext(c, m);
assert(M("getMinionStats('melee', 30).maxHp") === 465 && M("getMinionStats('caster', 30).maxHp") === 284, '0:30 첫 강화: 근거리 465·원거리 284');
assert(M("getMinionStats('melee', 840).maxHp") === 430 + 35 * 10 && M("getMinionStats('melee', 840).ad") === 11 + 3 * 5, '14:00 근거리 체력 780·공격력 26');
assert(M("getMinionStats('caster', 840).ad") === 19.5 + 7.5 + 20, '원거리 공격력 1~5 강화 +1.5, 뒤로 +4');
assert(M("getMinionStats('siege', 30).maxHp") === 835 && M("getMinionStats('super', 30).ad") === 185 && M("getMinionStats('super', 30).armor") === 100, '공성·슈퍼 원작 기본값');
// 259차: 위키 Siege minion - 강화 14까지 +1.5, 15부터 +4(최대 126)
{ const sec = (n) => 30 + (n - 1) * 90; const ad = (n) => M(`getMinionStats('siege', ${sec(n)}).ad`);
  assert(Math.abs(ad(14) - (36 + 1.5 * 14)) < 1e-9 && Math.abs(ad(15) - (36 + 21 + 4)) < 1e-9 && Math.abs(ad(16) - (36 + 21 + 8)) < 1e-9, '공성 미니언 공격력: 강화 15부터 +4');
  assert(ad(60) === 126, '공성 미니언 공격력 최대 126'); }
assert(M("getMinionGoldValue({ type: 'siege', spawnedAt: 30 }, 30)") === 50 && M("getMinionGoldValue({ type: 'siege', spawnedAt: 840 }, 840)") === 59 && M("getMinionGoldValue({ type: 'siege', spawnedAt: 1500 }, 1500)") === 66, '공성 골드 50 → 59(14:00) → 66(25:00) - 위키 웨이브 골드 표');
assert(M("getMinionGoldValue({ type: 'melee', spawnedAt: 900 }, 900)") === 20 && M("getMinionGoldValue({ type: 'caster', spawnedAt: 900 }, 900)") === 14, '근거리 20·원거리 14');
assert(M('getMinionMoveSpeedLol(0)') === 350 && M('getMinionMoveSpeedLol(660)') === 375 && M('getMinionMoveSpeedLol(1600)') === 450, '이동 속도 350 → 450(11·16·21·26분)');
M("var side = { isMinion: true, lane: 'L', spawnWaveIndex: 2, spawnedAt: 60 }; __t = 60;");
assert(M('srSidelaneBonusLol(side)') === 111, '두 번째 웨이브 측면 라인 +111');
M('__t = 67.5'); assert(M('srSidelaneBonusLol(side)') === 96, '7초 뒤 -15');
M('__t = 86'); assert(M('srSidelaneBonusLol(side)') === 0, '25초 뒤 사라짐');
assert(M("srSidelaneBonusLol({ isMinion: true, lane: 'C', spawnWaveIndex: 3, spawnedAt: 90 })") === 0 && M("srSidelaneBonusLol({ isMinion: true, lane: 'R', spawnWaveIndex: 1, spawnedAt: 30 })") === 0, '미드·첫 웨이브는 없음');
M("var side4 = { isMinion: true, lane: 'R', spawnWaveIndex: 4, spawnedAt: 120 }; __t = 120;");
assert(M('srSidelaneBonusLol(side4)') === 102, '웨이브마다 4.5씩 줄어든다');

// 8. 협곡 미니언 경험치 나눔(V26.01)
const ex = read('src/core/exp_level_system.js');
assert(/SR_MINION_EXP_SHARE = \{ 1: 1\.0, 2: 0\.65, 3: 0\.433, 4: 0\.325, 5: 0\.26, 6: 0\.217 \}/.test(ex) && /shareExperience\(baseExp, near, 'minion'\)/.test(ex), '미니언 경험치 나눔 100/65/43.3/32.5/26/21.7%');
const rw = read('src/core/reward_system.js');
assert(/sr26RewardTurretDestroyed/.test(rw) && /SR26\.passiveGoldPer5s/.test(rw) && /SR26\.killGoldByLevel/.test(rw) && /GAME_MAP_ID === 'sr'\) continue;/.test(rw), '보상 시스템 협곡 분기 연결');
assert(!/atakhan/i.test(read('src/world/rift_systems.js') + read('src/world/jungle_system.js') + read('src/world/epic_abilities.js')), '아타칸 없음(V26.01 삭제)');
console.log(`sr_season_2026_test: ${pass} assert 통과`);
