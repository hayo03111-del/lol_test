// 183차: 칼바람 나락 맵의 움직이지 않는 조각을 재질·구역별로 합친다(howling_abyss.js haMergeStaticMeshes).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const src = read('src/world/howling_abyss.js');
const body = (name) => { const i = src.indexOf('function ' + name + '('); let d = 0, j = src.indexOf('{', i); for (let k = j; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}' && --d === 0) return src.slice(i, k + 1); } return ''; };

assert(/import \{ mergeGeometries \} from 'three\/addons\/utils\/BufferGeometryUtils\.js'/.test(read('src/runtime_imports.js')), 'mergeGeometries 가져오기');
assert(/try \{ haMergeStaticMeshes\(group, cfg\); \} catch/.test(src) && src.indexOf('haMergeStaticMeshes(group, cfg)') < src.indexOf('  scene.add(group);'), '맵을 장면에 넣기 전에 합치고, 실패하면 따로 그린다');
const m = body('haMergeStaticMeshes');
assert(/isSkinnedMesh/.test(m) && /isPoints/.test(m) && /renderOrder !== 0/.test(m) && /noMerge/.test(m) && /Array\.isArray\(mt\)/.test(m), '스킨·점(눈)·그리기 순서·noMerge·여러 재질은 합치지 않는다');
assert(/mt\.transparent && !\(mt\.opacity >= 0\.85 && mt\.depthWrite && mt\.side === THREE\.FrontSide\)/.test(m), '반투명은 거의 불투명한 한 면 재질만 합친다');
assert(/for \(let p = o; p && p !== root; p = p\.parent\) if \(!p\.visible\) return;/.test(m), '숨긴 것은 합치지 않는다');
assert(/HA_MERGE_CHUNK/.test(m) && /material\.uuid/.test(m), '재질과 다리 방향 구역별로 묶는다(화면 밖 판정 유지)');
assert(/determinant\(\) < 0\) haFlipWinding/.test(m) && /clearGroups\(\)/.test(m), '좌우 반전은 감기 방향을 뒤집고, 면 묶음은 지운다');

// haFlipWinding: 색인·비색인 둘 다
const ctx = {}; vm.createContext(ctx); vm.runInContext(body('haFlipWinding'), ctx);
const idx = { index: { array: [0, 1, 2, 3, 4, 5], needsUpdate: false }, attributes: {} };
ctx.haFlipWinding(idx);
assert(idx.index.array.join() === '0,2,1,3,5,4' && idx.index.needsUpdate, '색인 기하: 삼각형마다 두 꼭짓점을 바꾼다');
const pos = { itemSize: 3, count: 3, array: [0, 0, 0, 1, 0, 0, 0, 1, 0], needsUpdate: false };
const uv = { itemSize: 2, count: 3, array: [0, 0, 1, 0, 0, 1], needsUpdate: false };
ctx.haFlipWinding({ index: null, attributes: { position: pos, uv } });
assert(pos.array.join() === '0,0,0,0,1,0,1,0,0' && uv.array.join() === '0,0,0,1,1,0', '비색인 기하: 모든 속성에서 꼭짓점 순서를 바꾼다');
console.log(`\n${pass} passed`);
