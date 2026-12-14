// 208차: 부쉬·안개 속 상대의 머리 위 체력 바·몸이 다른 코드 때문에 다시 보이지 않는지.
//   1) 체력 바(CSS2DObject)는 조상이 숨겨져 있으면 그리지 않는다(renderer_scene_camera.js renderLabels) - 그린 뒤 원래 값으로 되돌린다.
//   2) 죽음 화면 처리(death_screen_ui.js)는 시야가 숨긴 유닛의 바를 다시 켜지 않는다.
//   3) 시야(vision_system.js)는 이미 숨긴 유닛을 다른 코드가 다시 켜면 또 숨긴다. 미니언 갱신은 시야가 숨긴 미니언을 켜지 않는다.
//   4) 온라인 연출 거르기는 부쉬 규칙을 포함한 시야 점 판정(isPointVisibleTo)을 쓴다.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 1) renderLabels: 실제 소스의 함수 두 개를 올려 가짜 장면으로 확인
{
  const code = read('src/rendering/renderer_scene_camera.js');
  const a = code.indexOf('const _labelHiddenTmp = [];'), b = code.indexOf('\n}\n', code.indexOf('function renderLabels(')) + 3;
  assert(a > 0 && b > a, 'renderLabels 소스를 찾았다');
  const seen = [];
  const ctx = { labelRenderer: { render: (s) => { const walk = (o) => { for (const c of o.children) { if (c.isCSS2DObject) seen.push([c.name, c.visible]); walk(c); } }; walk(s); } } };
  vm.createContext(ctx);
  vm.runInContext(code.slice(a, b) + '\nthis.renderLabels = renderLabels;', ctx);
  const node = (name, visible, children = [], css = false) => ({ name, visible, children, isCSS2DObject: css });
  const barHidden = node('barOfHidden', true, [], true), barShown = node('barOfShown', true, [], true), barOff = node('barOff', false, [], true), deep = node('deepBar', true, [], true);
  const scene = node('scene', true, [
    node('hiddenRoot', false, [barHidden, node('model', true, [deep])]),
    node('shownRoot', true, [barShown, barOff]),
  ]);
  ctx.renderLabels(scene, {});
  const at = Object.fromEntries(seen);
  assert(at.barOfHidden === false && at.deepBar === false, '숨겨진 몸 아래 체력 바(바로 아래·더 깊은 곳)는 그릴 때 꺼져 있다');
  assert(at.barOfShown === true && at.barOff === false, '보이는 몸의 바는 그대로, 원래 꺼진 바는 꺼진 채');
  assert(barHidden.visible === true && deep.visible === true && barOff.visible === false, '그린 뒤 다른 코드가 정한 값(visible)으로 되돌린다');
  assert(/renderLabels\(scene, camera\)/.test(read('src/loader/champion_glb_loader.js')) && !/labelRenderer\.render\(scene, camera\)/.test(read('src/loader/champion_glb_loader.js')), '게임 루프가 renderLabels로 그린다');
}
// 2) 죽음 화면: 살아 있어도 몸(root)이 숨겨져 있으면 바를 켜지 않는다
{
  const code = read('src/core/death_screen_ui.js');
  assert(/const show = !_unitIsDead\(u\) && !\(owner && owner\.visible === false\);/.test(code), '죽음 화면 처리가 시야가 숨긴 유닛의 체력 바를 다시 켜지 않는다');
}
// 3) 시야: 이미 숨긴 유닛도 몸이 다시 켜졌으면 또 숨긴다
{
  const code = read('src/core/vision_system.js');
  assert(/if \(!this\._renderHidden\.has\(u\) \|\| this\._rootShown\(u\)\) this\._setUnitVisible\(u, false\);/.test(code), '시야가 다시 켜진 몸을 또 숨긴다');
  assert(/isRenderHidden\(unit\) \{ return this\._renderHidden\.has\(unit\); \}/.test(code), '시야가 숨긴 유닛인지 묻는 함수');
  const ex = read('src/core/exp_level_system.js');
  assert(/visionSystem\.isRenderHidden\(minion\)\)\) minion\.mesh\.visible = true;/.test(ex) && !/^\s*if \(minion\.mesh\) minion\.mesh\.visible = true;/m.test(ex), '미니언 갱신이 시야가 숨긴 미니언을 켜지 않는다');
}
// 4) 온라인 연출 거르기: 부쉬 규칙 포함
{
  const net = read('src/net/net_session.js');
  assert(/return visionSystem\.isPointVisibleTo\(team, p\);/.test(net), '방장: 참가자에게 보낼 연출을 부쉬 규칙 포함 시야로 거른다');
  assert(/function _netPointVisibleToMe\(p\) \{\n  return _netPointVisibleForTeam\(/.test(net), '참가자: 받은 연출도 같은 판정으로 거른다');
}
console.log(`\n${pass}개 통과`);
