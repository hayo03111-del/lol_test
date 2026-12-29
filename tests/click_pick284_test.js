// 284차: 원작 Unit_selection - 광선과 선택 원기둥(옆면·위아래 원판)이 처음 만나는 거리.
const fs = require('fs'), path = require('path'), vm = require('vm');
function assert(c, m) { if (!c) { console.error('FAIL:', m); process.exitCode = 1; } else console.log('ok:', m); }
const S = fs.readFileSync(path.join(__dirname, '..', 'src/core/global_system_instances.js'), 'utf8');
const fn = S.match(/function rayVerticalCylinderT\(ray, feet, r, h\) \{[\s\S]*?\n\}\n/)[0];
const ctx = {}; vm.createContext(ctx); vm.runInContext(fn + 'this.f = rayVerticalCylinderT;', ctx);
const ray = (o, d) => { const n = Math.hypot(...d); return { origin: { x: o[0], y: o[1], z: o[2] }, direction: { x: d[0] / n, y: d[1] / n, z: d[2] / n } }; };
const feet = { x: 0, y: 0, z: 0 };
assert(Math.abs(ctx.f(ray([-5, 1, 0], [1, 0, 0]), feet, 1, 2) - 4) < 1e-9, '옆면: 앞쪽 면에서 처음 만난다');
assert(Math.abs(ctx.f(ray([0.5, 10, 0], [0, -1, 0]), feet, 1, 2) - 8) < 1e-9, '위에서 내려다보면 머리 원판');
assert(ctx.f(ray([-5, 1, 1.01], [1, 0, 0]), feet, 1, 2) === Infinity, '반경 밖은 맞지 않는다(클릭 여유 없음)');
assert(ctx.f(ray([-5, 2.5, 0], [1, 0, 0]), feet, 1, 2) === Infinity, '선택 높이 위는 맞지 않는다');
const d = ray([0, 10, 0], [0, -1, 1]); // z=9에서 높이 1
assert(ctx.f(d, { x: 0, y: 0, z: 9 }, 1, 2) < ctx.f(d, { x: 0, y: 0, z: 9.8 }, 1, 2), '같은 광선 위 앞의 유닛이 먼저');
assert(/if \(champsOnly && !u\.isChampion\) continue;/.test(S) && !/ENEMY_CLICK_RADIUS_PX/.test(S), '챔피언만 공격은 후보에서 거르고, 예전 픽셀 여유 판정은 없다');
