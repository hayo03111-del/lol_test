// 272차: 람머스 원작 형식 이펙트 - 데이터(원작 이름표·원작 텍스처로 손으로 쓴 정의)·스킬 코드가 부르는 이름·텍스처·메시·
// 빌드 목록·온라인 복제·켜 두는 이펙트(Q 구르기·W 껍질·R 도약·착지 예고·여진).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/rammus_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length === 19 && sys.every((v) => v.handAuthored), `정의 ${sys.length}개(원작 정의가 공개되지 않아 모두 손으로 씀)`);
// 원작 이름표(skin0.bin mResourceResolver의 Rammus_Base_*)만 쓴다
const RES = ['BA_tar', 'BA_tar_crit_01', 'PB_buff', 'Q_hit_01', 'Q_AOE', 'Q_tar_01', 'Q_stop_01', 'W_buf_01', 'W_out_01', 'W_RAA_tar_01', 'E_Beam', 'E_Buf',
  'R_LandPositionIndicator', 'R_Jump', 'R_PB_glow', 'R_AOE_1', 'R_AOE_2', 'R_TremorAftershocks', 'R_Tremors_Hit'];
assert(RES.every((n) => names.has('Rammus_Base_' + n)) && names.size === RES.length, '원작 이름표 그대로');
const tex = new Set();
for (const v of sys) for (const e of v.complexEmitterDefinitionData) tex.add('assets/lolvfx/' + e.texture.toLowerCase().replace(/\.tex$/, '.png'));
assert([...tex].every((t) => fs.existsSync(path.join(ROOT, t))), `원작 텍스처 ${tex.size}장이 모두 있다`);
assert([...tex].every((t) => /characters\/rammus\/skins\/base\/particles\//.test(t)), '텍스처는 람머스 원작 폴더의 것');
const dir = path.join(ROOT, 'assets/lolvfx/assets/characters/rammus/skins/base/particles');
assert(fs.readdirSync(dir).length === tex.size, '쓰지 않는 텍스처는 두지 않는다');
// 메시: 이름마다 근사 모양이 있다
const meshes = new Set();
for (const v of sys) for (const e of v.complexEmitterDefinitionData) { const m = e.primitive && e.primitive.mMesh; if (m) meshes.add(m.mSimpleMeshName.split('/').pop().replace(/\.scb$/i, '').toLowerCase()); }
const meshSrc = read('src/vfx/lol_vfx_meshes.js');
assert(meshes.size === 4 && [...meshes].every((m) => meshSrc.includes(`  ${m}: () =>`)), '메시 넷(W 껍질 셋·R 물결 고리)의 근사 모양: ' + [...meshes].join());
// W 껍질 색: 시전 뒤 시간에 따라 붉은색 → 청록(공식 W1 영상), 수명 = W 지속 7초
const shell = sys.find((v) => v.particleName === 'Rammus_Base_W_buf_01').complexEmitterDefinitionData.find((e) => e.emitterName === 'Shell');
const cv = shell.Color.dynamics.values;
assert(shell.particleLifetime.constantValue === 7 && cv[2][0] > cv[2][1] && cv[cv.length - 1][1] > cv[cv.length - 1][0], 'W 껍질: 7초 동안 붉은색에서 청록으로');
assert(/durationSec: 7, recastLockSec: 1/.test(read('src/champions/champion_data.js')), 'W 지속 7초(껍질 수명과 같다)');
const rm = read('src/champions/rammus.js'), rt = read('src/champions/rammus_lol_vfx.js');
const called = new Set([...(rm + rt).matchAll(/'(Rammus_Base_\w+)'/g)].map((m) => m[1]));
assert([...called].every((n) => names.has(n)), '스킬 코드가 부르는 이름이 데이터에 있다: ' + [...called].filter((n) => !names.has(n)).join());
assert(RES.every((n) => called.has('Rammus_Base_' + n)), '정의 19개를 모두 부른다: ' + RES.filter((n) => !called.has('Rammus_Base_' + n)).join());
assert(/want\('q', alive && !!r\.roll/.test(rt) && /want\('w', w,/.test(rt) && /want\('rj'/.test(rt) && /m\.rind/.test(rt) && /m\.raft/.test(rt), '구르기·껍질·도약·착지 예고·여진을 상태로 켜고 끈다');
assert(/rmLolVfxTick\(c\)/.test(rm) && /CHAMPION_ATTACK_HOOKS\.rammus/.test(rm), '매 프레임·평타 적중 훅');
assert(/v3\(j\.to\)/.test(rt) && /v3\(a\.center\)/.test(rt), '온라인으로 받은 자리(평범한 객체)도 쓴다');
// 원작 형식을 못 읽으면 예전 단순 이펙트
assert(/else if \(typeof vfx !== 'undefined'\) vfx\.groundShockwave\(center, lolRangeToWorld\(q\.impactRadius\)/.test(rm) && /else vfx\.spawn\('hit'/.test(rm), '못 읽으면 예전 이펙트');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/rammus_lol_vfx.js') > man.indexOf('src/champions/rammus.js'), '빌드 목록');
const net = read('src/net/net_session.js');
assert(/\['rmLolFxNet', 'play'\]/.test(net) && /rmLolFxNet: typeof rmLolFxNet/.test(net), '온라인 복제');
assert(fs.existsSync(path.join(ROOT, 'tools/rammus_vfx_authored.py')) && fs.existsSync(path.join(ROOT, 'tools/e2e_glb/rammus_vfx_video.js')), '만드는 도구·녹화 도구');
console.log(`\n${pass}개 통과`);
