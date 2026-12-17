// 247차: 소환사의 협곡 - 원작 이동 격자 해독·좌표 변환·길찾기·웨이브 설정을 node에서 점검한다(브라우저 없이).
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const root = path.join(__dirname, '..');
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } clone() { return new V3(this.x, this.y, this.z); } distanceTo(o) { return Math.hypot(this.x - o.x, this.y - o.y, this.z - o.z); } }
const ctx = { THREE: { Vector3: V3 }, Buffer, console, Math };
vm.createContext(ctx);
const consts = fs.readFileSync(path.join(root, 'src/core/00_global_constants.js'), 'utf8');
const pick = (src, re) => { const m = src.match(re); if (!m) throw new Error('not found ' + re); return m[0]; };
vm.runInContext([pick(consts, /const BASE_UNIT = [^\n]+/), pick(consts, /const ATTACK_RANGE = [^\n]+/), pick(consts, /const WORLD_DISTANCE_SCALE = [^\n]+/), pick(consts, /function lolRangeToWorld[^\n]+/)].join('\n'), ctx);
const data = fs.readFileSync(path.join(root, 'src/world/summoners_rift_data.js'), 'utf8');
const sr = fs.readFileSync(path.join(root, 'src/world/summoners_rift.js'), 'utf8');
vm.runInContext(data + '\n' + sr.slice(0, sr.indexOf('// ---------- 바닥 텍스처')) + '\nthis.__g = createSrNavGrid(SR_NAV); this.SR_NAV = SR_NAV; this.SR_WAVE = SR_WAVE; this.SR_STRUCTURES_LOL = SR_STRUCTURES_LOL; this.srLolToWorld = srLolToWorld; this.srWorldToLol = srWorldToLol; this.SR_MINION_PATHS_LOL = SR_MINION_PATHS_LOL; this.SR_NAV_OVERLAYS = SR_NAV_OVERLAYS; this.createSrNavGrid = createSrNavGrid;', ctx);
const g = ctx.__g;

// 1. 이동 격자(257차: 지금 원작 Map11.wad aipath.aimesh_ngrid v7): 295x296, 걸을 수 있는 칸 53,241, 풀숲 1,760(걸을 수 있는 칸 안), 강 5,123
assert(g.cx === 295 && g.cy === 296 && g.cell === 50, '격자 크기 295x296, 칸 50유닛');
const sum = (a) => a.reduce((s, v) => s + v, 0);
assert(sum(g.walk) === 53241, '걸을 수 있는 칸 53,241');
assert(sum(g.grass) > 1500 && sum(g.grass) <= 1782, '풀숲 칸(걸을 수 있는 곳만)');
assert(sum(g.river) === 5123, '강 칸 5,123');
assert(g.grassCells.length >= 20, `풀숲 덩어리 ${g.grassCells.length}개`);

// 2. 좌표 변환 왕복, 파랑이 -z
for (const p of [[0, 0], [7400, 7400], [14000, 1200], [560, 568]]) {
  const w = ctx.srLolToWorld(p), back = ctx.srWorldToLol(w);
  assert(Math.abs(back[0] - p[0]) < 1e-6 && Math.abs(back[1] - p[1]) < 1e-6, `좌표 왕복 ${p}`);
}
assert(ctx.srLolToWorld(ctx.SR_STRUCTURES_LOL.BLUE.nexus).z < 0 && ctx.srLolToWorld(ctx.SR_STRUCTURES_LOL.RED.nexus).z > 0, '파랑 넥서스 -z, 빨강 +z(기존 코드 규칙)');
const L = ctx.lolRangeToWorld(1);
assert(Math.abs(ctx.srLolToWorld([5846.0967, 6396.7505]).distanceTo(ctx.srLolToWorld([8955.434, 8510.48])) / L - 3759.8) < 0.2, '미드 외곽 포탑 사이 원작 거리 3,759.8');

// 3. 구조물: 팀마다 3라인 x (외곽·내부·억제기 포탑·억제기) + 넥서스 포탑 2 + 넥서스 + 분수
for (const t of ['BLUE', 'RED']) {
  const s = ctx.SR_STRUCTURES_LOL[t];
  assert(['L', 'C', 'R'].every((k) => s.lanes[k].outer && s.lanes[k].inner && s.lanes[k].inhibTurret && s.lanes[k].inhibitor && s.barracks[k]), `${t} 3라인 구조물·병영`);
  assert(s.nexusTurrets.length === 2 && s.nexus && s.fountain, `${t} 넥서스 포탑 2개·넥서스·분수`);
}

// 4. 걸을 수 있는 곳 판정·벽 밀어내기
const [bx, bz] = ctx.SR_MINION_PATHS_LOL.C[5]; // 미드 한가운데(7450,7450)
assert(g.isWalkableLol(bx, bz), '미드 한가운데는 걸을 수 있다');
const wallCell = g.walk.findIndex((v, i) => !v && g.depth[i] >= 3);
const [wx, wz] = g.cellCenterLol(wallCell), [qx, qz] = g.clampLol(wx, wz);
assert(g.isWalkableLol(qx, qz), '벽 속 점은 가장 가까운 걸을 수 있는 곳으로 밀린다');
assert(Math.hypot(qx - wx, qz - wz) <= (g.depth[wallCell] + 1.5) * 50 * Math.SQRT2, '밀어낸 거리는 벽 깊이만큼');

// 5. 길찾기: 파랑 분수 → 빨강 분수(원작 출현 지점), 모든 구간이 걸을 수 있는 직선
const [sx, sz] = [560, 568], [ex, ez] = [14114, 14181];
const p = g.findPathLol(sx, sz, ex, ez);
assert(p && p.length >= 2, `기지에서 기지까지 길이 있다(경유점 ${p && p.length})`);
let prev = g.clampLol(sx, sz), len = 0, ok = true;
for (const q of p) { if (!g.lineWalkableLol(prev[0], prev[1], q[0], q[1])) ok = false; len += Math.hypot(q[0] - prev[0], q[1] - prev[1]); prev = q; }
assert(ok, '경유점 사이는 모두 벽을 지나지 않는다');
assert(len > Math.hypot(ex - sx, ez - sz) && len < Math.hypot(ex - sx, ez - sz) * 1.15, `경로 길이 ${Math.round(len)}(직선의 1~1.15배)`);
// 벽을 사이에 둔 두 점: 직선은 막히고 길은 돌아간다
const a2 = [7800, 4000], b2 = [5500, 3500];
const [a2x, a2z] = g.clampLol(...a2), [b2x, b2z] = g.clampLol(...b2);
if (!g.lineWalkableLol(a2x, a2z, b2x, b2z)) { const p2 = g.findPathLol(a2x, a2z, b2x, b2z); assert(p2 && p2.length >= 2, '벽 너머로는 돌아가는 길'); }
else assert(true, '(이 두 점은 직선으로 이어진다)');

// 6. 웨이브(원작 map11.bin BarracksConfig): 첫 웨이브 30초, 30초 간격, 웨이브 안 0.8초, 강화 90초, 공성 [0,0,1]
assert(ctx.SR_WAVE.InitialSpawnTimeSecs === 30 && ctx.SR_WAVE.WaveSpawnIntervalSecs === 30, '첫 웨이브 0:30, 30초 간격');
assert(Math.abs(ctx.SR_WAVE.MinionSpawnIntervalSecs - 0.8) < 1e-6 && ctx.SR_WAVE.UpgradeIntervalSecs === 90, '웨이브 안 0.8초, 90초마다 강화');
assert(JSON.stringify(ctx.SR_WAVE.units.siege.schedule[0].counts) === '[0,0,1]', '공성 미니언 3웨이브마다');
assert(JSON.stringify(ctx.SR_WAVE.units.super.perInhibitorDown) === '[1,1,2]', '슈퍼 미니언: 억제기 1·2·3개 → 1·1·2마리');

// 7. 연결: 맵 선택·카메라·빌드 순서·라인별 보호
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'src/build_manifest.json'), 'utf8')).parts;
assert(manifest.indexOf('src/world/summoners_rift.js') < manifest.indexOf('src/world/howling_abyss.js') && manifest.indexOf('src/world/summoners_rift_data.js') < manifest.indexOf('src/world/summoners_rift.js'), '빌드 순서: 데이터 → 협곡 → 칼바람');
assert(/const GAME_MAP_ID = /.test(consts), 'GAME_MAP_ID(?map=sr)');
assert(/GAME_MAP_ID === 'sr' \? createSummonersRiftMap\(scene\) : createHowlingAbyssMap\(scene\)/.test(fs.readFileSync(path.join(root, 'src/world/howling_abyss.js'), 'utf8')), '맵 생성 분기');
const turret = fs.readFileSync(path.join(root, 'src/world/turret_system.js'), 'utf8');
assert(/function srIsStructureProtected/.test(turret) && /GAME_MAP_ID === 'sr'\) return srIsStructureProtected/.test(turret), '협곡 라인별 보호 순서');
assert(/maxHp: 9000/.test(turret) && /maxHp: 4750/.test(turret) && /maxHp: 3500/.test(turret), '협곡 포탑 체력(위키 현재 판)');
assert(/_navAim/.test(fs.readFileSync(path.join(root, 'src/core/controller_movement.js'), 'utf8')), '챔피언 이동이 길찾기 경유점을 따른다');
// 257차: 원소 협곡 이동 격자 덮어쓰기(원작 .ngrid_overlay) - 칸 수가 바뀌고, 라인 경로·구조물은 어느 원소에서도 걸을 수 있다.
{
  const O = ctx.SR_NAV_OVERLAYS;
  assert(O && ['fire', 'earth', 'water', 'chemtech'].every((k) => Array.isArray(O[k]) && O[k].length), '원소별 덮어쓰기 블록(불·대지·바다·화학공학)');
  const want = { fire: 53305, earth: 53255, water: 53230, chemtech: 53238 };
  for (const el of Object.keys(want)) {
    const ge = ctx.createSrNavGrid(ctx.SR_NAV, O[el]);
    assert(sum(ge.walk) === want[el], `${el} 협곡 걸을 수 있는 칸 ${want[el]}`);
    let bad = 0;
    for (const k of ['L', 'C', 'R']) for (const q of ctx.SR_MINION_PATHS_LOL[k]) { const [x, z] = ge.clampLol(q[0], q[1]); if (Math.hypot(x - q[0], z - q[1]) > 120) bad++; }
    assert(bad === 0, `${el} 협곡에서도 미니언 경로가 막히지 않는다`);
    const pth = ge.findPathLol(500, 500, 14200, 14300);
    assert(pth && pth.length >= 1, `${el} 협곡 기지↔기지 길찾기`);
  }
  const gw = ctx.createSrNavGrid(ctx.SR_NAV, O.water);
  assert(sum(gw.grass) > sum(g.grass) + 300, '바다 협곡은 풀숲이 늘어난다');
}
console.log(`\n${pass}개 통과`);
