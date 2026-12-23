// 269차: 게임 공용 기절 표시 - 원작 정의(Shared/Particles/LOC_Stun) 그대로, 텍스처, 근사 메시, 매 프레임 켜고 끄기
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/shared_cc.json')).vfx;
const st = d['Shared/Particles/LOC_Stun'];
assert(st && st.__type === 'VfxSystemDefinitionData' && !st.handAuthored, '원작 기절 정의 LOC_Stun');
const ems = st.complexEmitterDefinitionData, sw = ems.find((e) => e.emitterName === 'Swirl'), gl = ems.find((e) => e.emitterName === 'Glow');
assert(ems.length === 2 && sw && gl, '원작 이미터 Swirl·Glow 둘 그대로');
assert(/RadialDiscWarped\.scb$/.test(sw.primitive.mMesh.mSimpleMeshName) && /Stun_Radial\.tex$/.test(sw.texture) && sw.birthUvScrollRate.constantValue[0] === 0.5, 'Swirl: 원작 메시·텍스처·u 흐름 0.5');
for (const t of ['stun_radial', 'stun_rgba', 'crossbonesglow', 'color-hold_2']) assert(fs.existsSync(path.join(ROOT, `assets/lolvfx/assets/shared/particles/${t}.png`)), `원작 텍스처 ${t}`);
assert(/radialdiscwarped:/.test(read('src/vfx/lol_vfx_meshes.js')), 'RadialDiscWarped 근사 메시');
const rt = read('src/vfx/shared_cc_vfx.js');
assert(/e\.type === 'STUN'/.test(rt) && /c_buffbone_glb_overhead_loc/.test(rt) && /stop\(true\)/.test(rt), '기절(STUN) 동안 머리 위에 켜고 풀리면 끈다');
assert(read('src/build_manifest.json').includes('src/vfx/shared_cc_vfx.js') && /tickSharedCcVfx\(\)/.test(read('src/loader/champion_glb_loader.js')), '빌드 목록·매 프레임 호출');
assert(fs.existsSync(path.join(ROOT, 'tools/extract_shared_cc_vfx.py')), '뽑는 도구');
console.log(`\n${pass}개 통과`);
