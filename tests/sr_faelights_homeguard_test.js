// 258차: 협곡 2026 페이라이트(원작 12곳·영역 모양)와 귀환 신속(Homeguard 2026 끝 지점) - 원작 자료 sr_season2026.json으로 검사.
const fs = require('fs'), path = require('path'), vm = require('vm');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const near = (a, b, e = 1e-6) => Math.abs(a - b) <= e;
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const data = JSON.parse(read('assets/lolvfx/data/sr_season2026.json'));
class V3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } clone() { return new V3(this.x, this.y, this.z); } }
const ctx = { THREE: { Vector3: V3 }, console, Math, JSON, performance: { now: () => ctx.__nowMs }, __nowMs: 1e6 };
vm.createContext(ctx);
const visionSrc = read('src/core/vision_system.js');
const polyFn = visionSrc.match(/function visionPolyContains[\s\S]*?\n}\n/);
assert(!!polyFn, 'vision_system.js에 다각형 시야 판정(visionPolyContains)이 있다');
assert(/!s\.poly \|\| \(up && visionPolyContains/.test(visionSrc) && /if \(s\.poly\) \{/.test(visionSrc), '유닛 시야 판정과 안개 그림이 다각형 시야를 쓴다');
vm.runInContext(polyFn[0] + `
var GAME_MAP_ID = 'sr';
var __t = 0; function sr26Now() { return __t; } function sr26Active() { return true; }
var TURRET_TYPE = { OUTER1: 'outer1', OUTER2: 'outer2', INHIBITOR: 'inhibitor' };
function lolRangeToWorld(v) { return v; }
function srLolToWorld(p) { return new THREE.Vector3(p[0], 0, p[1]); }
function srWorldToLol(p) { return [p.x, p.z]; }
function getWorldPosition(u) { return u.pos || (u.root && u.root.position); }
function isChampionAlive(c) { return c.hp > 0; }
var __champs = []; function listChampionUnits() { return __champs; }
function isPositionInBaseZone(p, team) { return team === 'BLUE' ? Math.hypot(p.x - 400, p.z - 400) < 1000 : Math.hypot(p.x - 14400, p.z - 14400) < 1000; }
var __st = []; function applyStatus(c, e) { __st.push([c, e]); }
var turrets = [], minions = [];
var srRiftShift = { element: null };
var wardSystem = { wards: [], destroy(w, r) { w.destroyed = true; w._r = r; if (typeof sr26FaeOnWardDestroyed === 'function') sr26FaeOnWardDestroyed(w); } };
`, ctx);
vm.runInContext(read('src/world/sr_faelights_homeguard.js'), ctx);
const R = (code) => vm.runInContext(code, ctx);
ctx.__data = data;
R('sr26FxInit(__data)');

// 1. 원작 페이라이트 12곳(처음 8 + 원소 협곡 변환 뒤 측면 4)
assert(data.faelights.length === 12 && data.faelights.filter((f) => f.late).length === 4, '원작 페이라이트 12곳, 변환 뒤 4곳');
assert(data.faelights.every((f) => f.padRadius === 75 && f.region.length >= 8), '패드 반경 75, 영역 모양(점 8개 이상)');
assert(Object.keys(data.vfx).length === 8, '원작 이펙트 정의 8개');
const base = data.faelights.find((f) => f.name === 'OrderBaseTop'), late = data.faelights.find((f) => f.name === 'OrderSplitPushTop');
ctx.__p = base; ctx.__l = late;
assert(R('sr26FaePadAt(new THREE.Vector3(__p.x + 50, 0, __p.z)).name') === 'OrderBaseTop', '패드 75 안이면 그 페이라이트');
assert(R('sr26FaePadAt(new THREE.Vector3(__p.x + 100, 0, __p.z))') === null, '75 밖이면 아님');
assert(R('sr26FaePadAt(new THREE.Vector3(__l.x, 0, __l.z))') === null, '측면 페이라이트는 변환 전엔 없다');
R("srRiftShift.element = 'ocean'");
assert(R('sr26FaePadAt(new THREE.Vector3(__l.x, 0, __l.z)).name') === 'OrderSplitPushTop', '원소 협곡 변환 뒤 측면 페이라이트가 열린다');

// 2. 슈퍼 와드: 시야 +25%, 45초 영역(부쉬 안도), 같은 팀 기존 와드 파괴
R(`function mkWard(team, x, z) { const p = new THREE.Vector3(x, 0, z); const w = { team, position: p, visionRadius: 900, _visionSource: { position: p, lolRadius: 900 } }; wardSystem.wards.push(w); sr26OnWardPlaced(w); return w; }
var W1 = mkWard('BLUE', __p.x, __p.z);`);
assert(R('W1.visionRadius') === 1125 && R('W1._visionSource.lolRadius') === 1125, '시야 반경 900 → 1125(+25%)');
assert(R('W1._sr26Region.revealsBrush') === true && R('W1._sr26Region.poly.length') === base.region.length, '추가 영역 = 원작 모양, 부쉬 안도 본다');
assert(near(R('(W1._sr26Region.expiresAt - __nowMs) / 1000'), 45), '추가 영역 45초');
// 영역 안 점: 영역 꼭짓점들 사이 격자에서 다각형 안인 점이 있고, 그 점은 와드 원 시야(1125) 밖일 수도 있다
let inside = 0, far = 0;
const xs = base.region.map((q) => q[0]), zs = base.region.map((q) => q[1]);
for (let x = Math.min(...xs); x <= Math.max(...xs); x += 50) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 50) {
  if (ctx.visionPolyContains(R('W1._sr26Region.poly'), x, z)) { inside++; if (Math.hypot(x - R('W1._sr26Region.position.x'), z - R('W1._sr26Region.position.z')) <= R('W1._sr26Region.lolRadius') + 1e-6) far++; }
}
assert(inside > 50 && far === inside, '영역 안 점들은 모두 경계 원 안(판정 가속 원이 영역을 다 담는다)');
assert(!ctx.visionPolyContains(R('W1._sr26Region.poly'), base.x + 5000, base.z), '영역 밖 먼 점은 아님');
R('var out = []; sr26WardExtraVision(W1, out)'); assert(R('out.length') === 1, '살아 있는 동안 추가 시야 공급원');
R('__nowMs += 46000; out = []; sr26WardExtraVision(W1, out)'); assert(R('out.length') === 0, '45초 뒤 추가 영역 끝');
R("var W0 = mkWard('RED', __p.x, __p.z); var W2 = mkWard('BLUE', __p.x + 10, __p.z)");
assert(R('W1.destroyed') === true && R('W1._r') === 'faelight' && R('W1._sr26Region') === null, '같은 팀 새 와드가 오면 기존 슈퍼 와드 파괴');
assert(!R('W0.destroyed'), '상대 팀 와드는 그대로');
R('var W3 = mkWard("BLUE", 7000, 7000)'); assert(R('W3.visionRadius') === 900 && !R('W3._sr26Region'), '패드 밖 와드는 보통 와드');
assert(/sr26OnWardPlaced\(ward\)/.test(read('src/world/ward_system.js')) && /sr26WardExtraVision\(w, out\)/.test(read('src/world/ward_system.js')), 'ward_system.js 연결');

// 3. 귀환 신속 2026: 14:00 전 80%→40%(4초), 뒤 150%→65%
assert(near(R('sr26HomeguardPct(0, 0)'), 0.8) && near(R('sr26HomeguardPct(0, 4)'), 0.4) && near(R('sr26HomeguardPct(0, 2)'), 0.6), '14:00 전 80→40%');
assert(near(R('sr26HomeguardPct(900, 0)'), 1.5) && near(R('sr26HomeguardPct(900, 9)'), 0.65), '14:00 뒤 150→65%');

// 4. 끝 지점(원작 표식 진행 거리)
const mk = (lane, team) => data.homeguard.markers.filter((m) => m.lane === lane && m.team === team).map((m) => m.progress).sort((a, b) => a - b);
const blueTop = mk('L', 'BLUE'), redTop = mk('L', 'RED');
R(`for (const team of ['BLUE', 'RED']) for (const lane of ['L', 'C', 'R']) for (const type of ['outer1', 'outer2', 'inhibitor']) turrets.push({ team, lane, type, destroyed: false, pos: new THREE.Vector3() });`);
assert(near(R("sr26HomeguardEndpoint('BLUE', 'L', 0)"), blueTop[2]), '처음엔 자기 외곽 포탑 뒤 원작 표식');
const total = R("sr26Fx.paths.L.cum[sr26Fx.paths.L.cum.length - 1]");
assert(near(R("sr26HomeguardEndpoint('RED', 'L', 0)"), total - redTop[0]), '빨강은 경로를 거꾸로 센다');
// 14:00 뒤: 가장 앞선 아군 미니언 2000 앞, 상한은 자기 외곽 표식
R(`minions.push({ team: 'BLUE', lane: 'L', mesh: { position: new THREE.Vector3(1250, 0, 7000) } })`);
const mprog = R('sr26LaneProject([1250, 7000]).progress');
assert(near(R("sr26HomeguardEndpoint('BLUE', 'L', 900)"), Math.max(blueTop[0], mprog - 2000)), '14:00 뒤 미니언 2000 앞');
R(`minions[0].mesh.position = new THREE.Vector3(1300, 0, 12500)`);
assert(near(R("sr26HomeguardEndpoint('BLUE', 'L', 900)"), blueTop[2]), '미니언이 멀리 밀어도 자기 외곽 표식까지(지는/비긴 쪽 상한)');
R(`turrets.find((t) => t.team === 'RED' && t.lane === 'L' && t.type === 'outer1').destroyed = true; turrets.find((t) => t.team === 'RED' && t.lane === 'L' && t.type === 'inhibitor').pos = new THREE.Vector3(4300, 0, 13600)`);
const inhibFwd = R('sr26LaneProject([4300, 13600]).progress');
assert(near(R("sr26HomeguardEndpoint('BLUE', 'L', 900)"), Math.min(inhibFwd - 2000, R('sr26LaneProject([1300, 12500]).progress') - 2000)), '이기는 쪽은 상대 억제기 포탑 2000 앞까지');
R(`turrets.find((t) => t.team === 'BLUE' && t.lane === 'L' && t.type === 'outer1').destroyed = true; turrets.find((t) => t.team === 'BLUE' && t.lane === 'L' && t.type === 'outer2').destroyed = true; minions.length = 0`);
assert(near(R("sr26HomeguardEndpoint('BLUE', 'L', 900)"), blueTop[0]), '자기 외곽·내부 포탑이 무너지면 억제기 표식까지');

// 5. 적용·해제(우물을 나서면 걸리고, 피해·정글 진입이면 끝)
R(`turrets.forEach((t) => { t.destroyed = false; }); __t = 0;
var C = { team: 'BLUE', hp: 600, passiveState: { lastDamageTakenAt: 0 }, root: { position: new THREE.Vector3(400, 0, 400) } }; __champs = [C];
sr26HomeguardTick(0.1); C.root.position = new THREE.Vector3(1200, 0, 4200); __st = []; sr26HomeguardTick(0.1);`);
assert(R('!!C._sr26Hg') && R('__st.length') === 1 && R("__st[0][1].type") === 'MS_BUFF' && R('__st[0][1].value') > 0.75, '우물을 나서면 이동 속도 +80%');
R('__nowMs += 100; C.passiveState.lastDamageTakenAt = __nowMs; sr26HomeguardTick(0.1)');
assert(R('C._sr26Hg') === null, '피해를 받으면 끝');
R('C.root.position = new THREE.Vector3(400, 0, 400); sr26HomeguardTick(0.1); C.root.position = new THREE.Vector3(1200, 0, 4200); sr26HomeguardTick(0.1); C.root.position = new THREE.Vector3(3000, 0, 4800); sr26HomeguardTick(0.1)');
assert(R('C._sr26Hg') === null, '라인에서 벗어나 정글로 들어가면 끝');
R('C.root.position = new THREE.Vector3(400, 0, 400); sr26HomeguardTick(0.1); C.root.position = new THREE.Vector3(1250, 0, 7000); sr26HomeguardTick(0.1); var mid = !!C._sr26Hg; C.root.position = new THREE.Vector3(1320, 0, 10000); sr26HomeguardTick(0.1)');
assert(R("mid") && R("C._sr26Hg") === null, "라인 안에선 유지, 외곽 포탑 뒤 표식을 지나면 끝");
assert(/sr26FaeHgUpdate\(dt, focus\)/.test(read('src/world/summoners_rift.js')), '협곡 갱신에서 돈다');
console.log(`sr_faelights_homeguard_test: ${pass} asserts passed`);
