// 259차: 원작 시야(이동 격자 시야 막힘 칸·벽 가림), 원작 머리 위 체력바 배치(uibase.bin·gameplay.bin), 미니언 밀기 버프(위키)를 node에서 점검한다.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
const src = (f) => fs.readFileSync(path.join(root, f), 'utf8');
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } clone() { return new V3(this.x, this.y, this.z); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } }

// ---------- 1. 시야 막힘 칸(원작 VisionPathingFlags: Wall(2)이고 TransparentWall(64)이 아닌 칸)
const ctx = { THREE: { Vector3: V3 }, Buffer, console, Math };
vm.createContext(ctx);
const consts = src('src/core/00_global_constants.js');
const pick = (s, re) => { const m = s.match(re); if (!m) throw new Error('not found ' + re); return m[0]; };
vm.runInContext([pick(consts, /const BASE_UNIT = [^\n]+/), pick(consts, /const ATTACK_RANGE = [^\n]+/), pick(consts, /const WORLD_DISTANCE_SCALE = [^\n]+/), pick(consts, /function lolRangeToWorld[^\n]+/)].join('\n'), ctx);
const sr = src('src/world/summoners_rift.js');
vm.runInContext(src('src/world/summoners_rift_data.js') + '\n' + sr.slice(0, sr.indexOf('// ---------- 바닥 텍스처')) + '\nthis.g = createSrNavGrid(SR_NAV); this.SR_NAV = SR_NAV; this.srLolToWorld = srLolToWorld; this.srWorldToLol = srWorldToLol;', ctx);
const g = ctx.g;
assert(ctx.SR_NAV.sight, 'SR_NAV에 원작 시야 막힘 칸(sight)이 들어 있다');
assert(g.sight && g.sight.length === g.cx * g.cy, '시야 칸 배열 크기 = 격자 크기');
let sightN = 0, walkBlock = 0;
for (let i = 0; i < g.sight.length; i++) { sightN += g.sight[i]; if (g.sight[i] && g.walk[i]) walkBlock++; }
assert(sightN > 10000 && sightN < g.cx * g.cy, `시야를 막는 칸 ${sightN}개`);
assert(walkBlock === 0, '걸을 수 있는 칸은 시야를 막지 않는다');
let notSight = 0; for (let i = 0; i < g.sight.length; i++) if (!g.walk[i] && !g.sight[i]) notSight++;
assert(notSight > 0, `벽 가장자리(투명 벽) ${notSight}칸은 걸을 수 없어도 시야를 막지 않는다`);
assert(typeof g.lineOfSightLol === 'function' && typeof g.sightPolygonLol === 'function', '격자에 시야선·시야 다각형');
// 트인 곳: 같은 칸끼리, 짧은 거리 → 보인다
const cellC = (i) => [(i % g.cx + 0.5) * g.cell, (Math.floor(i / g.cx) + 0.5) * g.cell];
const lolOfCell = (cx, cy) => g.cellCenterLol ? g.cellCenterLol(cx, cy) : null;
// 걸을 수 있는 칸 둘 사이에 시야 막힘 칸이 끼어 있는 쌍을 찾는다(정글 벽)
let found = null;
for (let i = 0; i < g.sight.length && !found; i += 7) {
  if (!g.walk[i]) continue;
  const ix = i % g.cx, iy = Math.floor(i / g.cx);
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    // 한쪽 방향으로 막힘 칸 2개 이상을 지나 다시 걸을 수 있는 칸이 나오는가
    let k = 1, blocked = 0;
    while (k < 14) { const j = (iy + dy * k) * g.cx + ix + dx * k; if (j < 0 || j >= g.sight.length) break; if (g.sight[j]) blocked++; else if (g.walk[j] && blocked >= 2) { found = [i, j]; break; } k++; }
    if (found) break;
  }
}
assert(found, '벽을 사이에 둔 두 칸 찾기');
// cellOfLol 규약에 맞춰 칸 가운데 LoL 좌표를 구한다
const centerOf = (idx) => { const ix = idx % g.cx, iy = Math.floor(idx / g.cx); for (const [x, z] of [[(ix + 0.5) * g.cell + (g.minX || 0), (iy + 0.5) * g.cell + (g.minZ || 0)]]) if (g.cellOfLol(x, z) === idx) return [x, z]; for (let x = 0; x < 15000; x += 25) for (let z = 0; z < 15000; z += 25) if (g.cellOfLol(x, z) === idx) return [x + 12, z + 12]; return null; };
const A = centerOf(found[0]), B = centerOf(found[1]);
assert(A && B, '칸 가운데 좌표');
assert(g.lineOfSightLol(A[0], A[1], B[0], B[1]) === false && g.lineOfSightLol(B[0], B[1], A[0], A[1]) === false, '벽 너머 칸은 보이지 않는다(양방향)');
assert(g.lineOfSightLol(A[0], A[1], A[0] + 1, A[1] + 1) === true, '같은 칸은 보인다');
// 강(트인 곳) 두 점
assert(g.lineOfSightLol(7400, 7400, 7400 + 400, 7400 - 400) === true, '강 가운데 트인 곳 400 거리는 보인다');
// 시야 다각형: 벽 쪽으로는 짧고, 트인 쪽은 반지름까지
const poly = g.sightPolygonLol(A[0], A[1], 1200, 96);
assert(poly.length === 96, '시야 다각형 96줄기');
const dists = poly.map(([x, z]) => Math.hypot(x - A[0], z - A[1]));
assert(Math.min(...dists) < 1200 * 0.8, '벽에 막힌 줄기는 반지름보다 짧다');
assert(Math.max(...dists) <= 1200 + 1e-6, '줄기는 반지름을 넘지 않는다');
const open = g.sightPolygonLol(7400, 7400, 800, 96).map(([x, z]) => Math.hypot(x - 7400, z - 7400));
assert(Math.min(...open) > 300, '강 한가운데서는 대부분 트여 있다');

// ---------- 2. 시야 시스템이 시야선을 쓴다(구조물·다각형 시야 예외)
const vsrc = src('src/core/vision_system.js');
const fnOf = (s, name) => { const i = s.indexOf('function ' + name + '('); if (i < 0) throw new Error(name); let d = 0, j = s.indexOf('{', i); for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}' && --d === 0) break; } return s.slice(i, j + 1); };
const vctx = { GAME_MAP_ID: 'sr', brushSystem: { _cellBrushMap: { nav: g } }, srWorldToLol: ctx.srWorldToLol };
vm.createContext(vctx);
vm.runInContext(fnOf(vsrc, 'visionSightGrid') + '\n' + fnOf(vsrc, 'visionSourceSeesPoint'), vctx);
const grid = vctx.visionSightGrid();
assert(grid === g, '협곡에서는 시야 격자를 쓴다');
const wA = ctx.srLolToWorld(A), wB = ctx.srLolToWorld(B);
assert(vctx.visionSourceSeesPoint({ position: wA }, wB, grid) === false, '와드·챔피언 시야는 벽 너머를 못 본다');
assert(vctx.visionSourceSeesPoint({ position: wA, poly: [[0, 0]] }, wB, grid) === true, '다각형 시야(페이라이트 영역)는 벽을 따지지 않는다');
assert(vctx.visionSourceSeesPoint({ position: wA, ignoresWalls: true }, wB, grid) === true, '벽 무시 시야는 벽 너머도 본다');
vctx.GAME_MAP_ID = 'ha';
assert(vctx.visionSightGrid() === null, '칼바람에서는 시야 격자 없음(기존 원형 시야)');

// ---------- 3. 원작 머리 위 체력바 배치(uibase.bin) 값
const L = JSON.parse(src('assets/ux/hpbar/fhb_layout.json'));
const r = (e) => [e.x, e.y, e.w, e.h];
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 1e-6);
assert(same(r(L.champ.ChampFHB_Border_Default), [0, 0, 136, 29]), '챔피언 바 테두리 136x29');
assert(same(r(L.champ.ChampHP_BarTextureGreen), [27, 6, 105, 11]), '챔피언 체력 칸 (27,6) 105x11');
assert(same(L.champ.ChampHP_BarTextureGreen.uv.slice(0, 2), [147, 4]) && same(L.champ.ChampHP_BarTextureRed.uv.slice(0, 2), [147, 16]) && same(L.champ.ChampHP_BarTextureBlue.uv.slice(0, 2), [147, 64]), '체력 칸 텍스처: 자신 초록·적 빨강·아군 파랑');
assert(same(r(L.champ.ChampPAR_BarTextureBlue), [27, 20, 105, 3]), '자원 칸 (27,20) 105x3');
assert(same(r(L.champ.ChampFHB_LevelBox_Default_Red), [3, 3, 21, 23]) && same(L.champ.ChampFHB_LevelBox_Default_Red.uv.slice(0, 2), [351, 4]), '적 레벨 상자');
assert(same(r(L.champ.ChampHP_Tick).slice(2), [2, 11]) && same(r(L.champ.ChampHP_MicroTick).slice(2), [1, 6]), '큰 눈금 2x11, 작은 눈금 1x6');
assert(same(r(L.minionS.MinionSmallFHB_Border_Default).slice(2), [62, 6]) && same(r(L.minionS.MinionSmallHP_BarTexture), [1, 1, 60, 4]), '작은 미니언 바 62x6, 칸 60x4');
assert(same(r(L.struct.StructureFHB_Border_Default).slice(2), [152, 23]) && same(r(L.struct.StructureHP_BarTexture), [4, 4, 143, 10]), '구조물 바 152x23, 칸 143x10');
assert(same(r(L.obj.ObjFHB_Border_Default).slice(2), [152, 43]) && same(r(L.obj.ObjHP_BarTexture), [4, 21, 143, 12]), '몬스터 바 152x43, 칸 143x12');
assert(same(r(L.epic.EpicFHB_Border_Default).slice(2), [192, 48]) && same(r(L.epic.EpicHP_BarTexture), [12, 21, 168, 13]), '에픽 바 192x48, 칸 168x13');
assert(fs.existsSync(path.join(root, 'assets/ux/hpbar/fhb_atlas.png')) && fs.statSync(path.join(root, 'assets/ux/hpbar/fhb_atlas.png')).size > 10000, '원작 체력바 아틀라스');
const css = src('assets/ux/hpbar/fhb.css');
assert(/fhb_atlas\.png\) -147(\.0)?px -4(\.0)?px/.test(css), 'CSS가 원작 아틀라스 좌표(초록 체력 147,4)를 쓴다');
assert(src('index.html').includes('assets/ux/hpbar/fhb.css'), 'index.html이 체력바 CSS를 불러온다');
// 작은 눈금 수(gameplay.bin MicroTickPerStandardTickData)
const hctx = {}; vm.createContext(hctx);
const hsrc = src('src/rendering/champion_healthbar.js');
vm.runInContext(pick(hsrc, /const CHAMP_BAR_MICRO_TICKS = [^\n]+/) + '\n' + pick(hsrc, /function champBarMicroTicks[^\n]+/) + '\nthis.f = champBarMicroTicks;', hctx);
for (const [hp, n] of [[600, 9], [2999, 9], [3000, 7], [3600, 6], [4500, 5], [5500, 4], [6500, 3], [7500, 2], [8500, 2], [9500, 1], [12000, 0]]) assert(hctx.f(hp) === n, `최대 체력 ${hp} → 작은 눈금 ${n}`);
assert(same(L.champTicks.map((t) => t[1]), [7, 6, 5, 4, 3, 2, 2, 1, 0]), '눈금 표가 원작 자료와 같다');

// ---------- 4. 미니언 밀기 버프(위키 Minion Pushing)
const msrc = src('src/world/minion_system.js');
const champs = [], turrets = [];
const mctx = { GAME_MAP_ID: 'sr', PLAYER_TEAM: 'BLUE', Math, Set, turrets, placedAllies: [], listChampionUnits: () => champs,
  TURRET_TYPE: { OUTER1: 'outer1', OUTER2: 'outer2', INHIBITOR: 'inhibitor', NEXUS_TWIN: 'nexusTwin', NEXUS_WELL: 'nexusWell' } };
vm.createContext(mctx);
vm.runInContext(pick(msrc, /const SR_MINION_PUSH_START_SEC = [^\n]+/) + '\n' + fnOf(msrc, 'srTeamAvgLevel') + '\n' + fnOf(msrc, 'srLaneTurretsLost') + '\n' + fnOf(msrc, 'srMinionPushingFactors'), mctx);
const pf = (a, t, sec = 400) => mctx.srMinionPushingFactors(a, t, sec);
const blueM = { isMinion: true, team: 'BLUE', lane: 'C' }, redM = { isMinion: true, team: 'RED', lane: 'C' };
champs.push({ team: 'BLUE', champLevel: 9 }, { team: 'RED', champLevel: 7 });
let f = pf(blueM, redM);
assert(Math.abs(f.damageMult - 1.1) < 1e-9 && f.damageDiv === 1, '레벨 우위 2, 포탑 우위 0 → 주는 피해 +10%');
f = pf(redM, blueM);
assert(f.damageMult === 1 && f.damageDiv === 1, '포탑 우위 0이면 받는 피해 감소 없음(1 + 0)');
assert(pf(blueM, redM, 200).damageMult === 1, '3:30 전에는 없다');
turrets.push({ team: 'RED', lane: 'C', type: 'outer1', destroyed: true }, { team: 'RED', lane: 'C', type: 'outer2', destroyed: true }, { team: 'RED', lane: 'C', type: 'nexusTwin', destroyed: true });
f = pf(blueM, redM);
assert(Math.abs(f.damageMult - (1 + (0.05 + 0.05 * 2) * 2)) < 1e-9, '포탑 우위 2(넥서스 포탑 제외) → (5% + 10%) × 2 = +30%');
f = pf(redM, blueM);
assert(Math.abs(f.damageDiv - 5) < 1e-9, '받는 피해 ÷ (1 + 2 × 2) = ÷5');
assert(pf({ ...blueM, lane: 'L' }, { ...redM, lane: 'L' }).damageMult === 1.1, '다른 라인은 그 라인 포탑만 센다');
champs[0].champLevel = 18; champs[1].champLevel = 1;
assert(Math.abs(pf(blueM, redM).damageMult - (1 + 0.15 * 3)) < 1e-9, '레벨 우위는 최대 3');
assert(pf(blueM, { ...redM, isMinion: false }).damageMult === 1, '미니언끼리만');
assert(pf(blueM, { ...blueM }).damageMult === 1, '같은 팀 없음');
mctx.GAME_MAP_ID = 'ha';
assert(pf(blueM, redM).damageMult === 1, '협곡 전용');

// ---------- 5. 공성 미니언 포탑 피해 84%(위키 Siege minion)
const esrc = src('src/core/exp_level_system.js');
assert(/const MINION_SIEGE_TURRET_DAMAGE_PERCENT = 0\.84;/.test(esrc) && /MINION_TYPE\.SIEGE \? \{ \.\.\.dmg, rawDamage: dmg\.rawDamage \* MINION_SIEGE_TURRET_DAMAGE_PERCENT \}/.test(esrc), '공성 미니언은 포탑에 84%');
assert(/srMinionPushingFactors\(result\.source, minion/.test(esrc), '미니언끼리 피해에 밀기 버프가 붙는다');

console.log(`\n${pass} assertions passed`);
