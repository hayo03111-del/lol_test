// 245차: 미니언·포탑·억제기·넥서스 모델 크기 = GLB ÷ 0.85 × LoL 100 × 원작 skinScale(CommunityDragon skin0.bin).
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0; const assert = (c, m) => { if (!c) { console.error('FAIL: ' + m); process.exit(1); } pass++; console.log('ok: ' + m); };
const src = fs.readFileSync(path.join(ROOT, 'src/loader/champion_glb_loader.js'), 'utf8');
const m = /const STRUCTURE_MINION_SKIN_SCALE = \{([\s\S]*?)\n\};/.exec(src);
assert(m, '원작 배율 표가 있다');
const table = {}; for (const [, k, v] of m[1].matchAll(/(\w+): ([\d.]+)/g)) table[k] = +v;
const ref = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/e2e_glb/unit_size_ref.json'), 'utf8'));
for (const [k, r] of Object.entries(ref)) {
  assert(table[k] === r.skinScale, `${k}: 원작 skinScale ${r.skinScale}(${r.skn})`);
  const game = r.glbBindHeight / 0.85 * 100 * table[k], orig = r.sknHeight * r.skinScale;
  assert(Math.abs(game / orig - 1) <= 0.04, `${k}: 게임 키 ${game.toFixed(1)} ≈ 원작 키 ${orig.toFixed(1)}`);
}
assert(Object.keys(ref).length === 14, '미니언 8종·포탑·억제기·넥서스(양 팀) 14개 대조');
assert(/STRUCTURE_MINION_GLB_SCALE = \(assetKey\) => lolRangeToWorld\(100\) \/ GLB_EXPORT_SCALE \* \(STRUCTURE_MINION_SKIN_SCALE\[assetKey\] \?\? 1\.0\)/.test(src), '배율 = LoL 100 ÷ 0.85 × skinScale');
for (const f of ['src/world/turret_system.js', 'src/core/exp_level_system.js']) {
  const s = fs.readFileSync(path.join(ROOT, f), 'utf8');
  assert(!/STRUCTURE_MINION_GLB_SCALE\(\)/.test(s) && /STRUCTURE_MINION_GLB_SCALE\(assetKey\)/.test(s), `${f}: 에셋마다 원작 배율을 넘긴다`);
}
console.log(`\n${pass}개 통과`);
