// 244차: 챔피언 크기가 원작(CommunityDragon <챔피언>.bin·skin0.bin)과 같은지 확인한다.
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const src = fs.readFileSync(path.join(ROOT, 'src/core/00_global_constants.js'), 'utf8');
const a = src.indexOf('const GLB_EXPORT_SCALE'), b = src.indexOf('function getChampionUnitSize');
const ctx = {}; vm.runInNewContext(src.slice(a, b) + '\nthis.T = CHAMPION_UNIT_SIZE_LOL; this.D = UNIT_SIZE_DEFAULT_LOL; this.G = GLB_EXPORT_SCALE;', ctx);
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/e2e_glb/champion_size_ref.json'), 'utf8'));
assert(ctx.G === 0.85 && ctx.D.glbScale === 0.85, 'GLB 내보내기 배율 0.85(원작 .skn과 27명 대조)');
const near = (x, y, e = 0.01) => Math.abs(x - y) <= e;
for (const [id, r] of Object.entries(ref)) {
  const u = { ...ctx.D, ...(ctx.T[id] || {}) };
  assert(near(u.skinScale, r.skinScale) && near(u.selHeight, r.selHeight, 0.1) && near(u.selection, r.selection, 0.1) && near(u.pathing, r.pathing, 0.01) && near(u.gameplay, r.gameplay), `${id}: 스킨 배율 ${r.skinScale}·선택 높이 ${r.selHeight}·선택 ${r.selection}·이동 ${r.pathing}·판정 ${r.gameplay}가 원작과 같다`);
  // 게임 키 = GLB 키 ÷ glbScale × 100 × skinScale 이 원작 .skn 키 × skinScale 과 같다(아트록스는 날개·깃발 차이로 3% 안)
  const game = r.glbBindHeight / u.glbScale * 100 * u.skinScale, orig = r.sknHeight * r.skinScale;
  assert(Math.abs(game / orig - 1) <= (id === 'aatrox' ? 0.03 : 0.01), `${id}: 게임 키 ${game.toFixed(1)} ≈ 원작 키 ${orig.toFixed(1)}`);
}
assert(Object.keys(ref).length === 27, '챔피언 27명 모두 대조');
const td = fs.readFileSync(path.join(ROOT, 'src/core/skill_timing_database.js'), 'utf8');
assert(/u\.skinScale \* lolRangeToWorld\(100\) \/ \(u\.glbScale \|\| GLB_EXPORT_SCALE\)/.test(td), '모델 배율 = skinScale × 100 ÷ glbScale');
console.log(`\n${pass}개 통과`);
