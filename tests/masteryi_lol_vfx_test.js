// 271차: 마스터 이 원작 형식 이펙트 - 데이터(원작 이름표·원작 텍스처로 손으로 쓴 정의)·스킬 코드가 부르는 이름·텍스처·검 뼈·
// 빌드 목록·온라인 복제·켜 두는 이펙트(W·E·R).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/masteryi_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length === 23 && sys.every((v) => v.handAuthored), `정의 ${sys.length}개(원작 정의가 공개되지 않아 모두 손으로 씀)`);
// 원작 이름표(skin0.bin mResourceResolver의 MasterYi_Base_*)만 쓴다
const RES = ['BA1_Trail', 'BA2_Trail', 'Crit_Trail', 'BA1_Wuju_Trail', 'BA2_Wuju_Trail', 'Crit_Wuju_Trail', 'BA_Tar_01', 'Crit_tar', 'P_tar', 'P_Trail_1',
  'Q_Cas', 'Q_Mis', 'Q_Tar', 'Q_End', 'W_Cas', 'W_Buf', 'W_Tenacity', 'E_Sword1_buf', 'E_buff', 'E_Sword4_buf', 'R_Cas', 'R_Buf', 'R_OnBuffKill'];
assert(RES.every((n) => names.has('MasterYi_Base_' + n)) && names.size === RES.length, '원작 이름표 그대로');
const tex = new Set();
for (const v of sys) for (const e of v.complexEmitterDefinitionData) tex.add('assets/lolvfx/' + e.texture.toLowerCase().replace(/\.tex$/, '.png'));
assert([...tex].every((t) => fs.existsSync(path.join(ROOT, t))), `원작 텍스처 ${tex.size}장이 모두 있다`);
assert([...tex].every((t) => /characters\/masteryi\/skins\/base\/particles\//.test(t)), '텍스처는 마스터 이 원작 폴더의 것');
const yi = read('src/champions/masteryi.js'), rt = read('src/champions/masteryi_lol_vfx.js');
const called = new Set([...(yi + rt).matchAll(/'(MasterYi_Base_\w+)'/g)].map((m) => m[1]));
assert([...called].every((n) => names.has(n)), '스킬 코드가 부르는 이름이 데이터에 있다: ' + [...called].filter((n) => !names.has(n)).join());
for (const n of ['Q_Cas', 'Q_Mis', 'Q_Tar', 'Q_End', 'W_Cas', 'R_Cas', 'P_tar', 'BA_Tar_01', 'Crit_tar', 'R_OnBuffKill']) assert(called.has('MasterYi_Base_' + n), `${n} 호출`);
assert(/'_Wuju_Trail'/.test(rt) && /'_Trail'/.test(rt) && /Buffbone_Cstm_Sword4_Loc/.test(rt), '평타 자국: 검 끝 뼈, E 중에는 Wuju 자국');
assert(/want\('w'/.test(rt) && /want\('e1'/.test(rt) && /want\('e4'/.test(rt) && /want\('r'/.test(rt) && /masteryiW_sustain/.test(rt) && /masteryiR_as/.test(rt), 'W·E·R 지속 이펙트를 상태로 켜고 끈다');
assert(/yiLolVfxTick\(c\)/.test(yi) && /onAttackSwingStart\(c, info\) \{ if \(typeof yiLolSwingFx/.test(yi), '매 프레임·휘두르기 훅');
// 검 뼈가 모델에 있다
{
  const b = fs.readFileSync(path.join(ROOT, 'assets/champions/masteryi.glb'));
  const n = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + n).toString('utf8'));
  const nodes = new Set(j.nodes.map((x) => x.name));
  assert(['Buffbone_Cstm_Sword1_Loc', 'Buffbone_Cstm_Sword2_Loc', 'Buffbone_Cstm_Sword3_Loc', 'Buffbone_Cstm_Sword4_Loc'].every((x) => nodes.has(x)), '검 뼈 넷(Buffbone_Cstm_Sword1~4_Loc)');
}
// 꼬리 자국 텍스처 되풀이(3차 녹화: 900에 한 번 펴면 짧은 조각만 보였다)
const mis = sys.find((v) => v.particleName === 'MasterYi_Base_Q_Mis').complexEmitterDefinitionData.find((e) => e.emitterName === 'Streak');
assert(mis.primitive.mTrail.mBirthTilingSize.constantValue[0] <= 300, 'Q 빛줄기 텍스처를 짧게 되풀이');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/masteryi_lol_vfx.js') > man.indexOf('src/champions/masteryi.js'), '빌드 목록');
const net = read('src/net/net_session.js');
assert(/\['yiLolFxNet', 'play'\]/.test(net) && /yiLolFxNet: typeof yiLolFxNet/.test(net), '온라인 복제');
assert(fs.existsSync(path.join(ROOT, 'tools/masteryi_vfx_authored.py')) && fs.existsSync(path.join(ROOT, 'tools/e2e_glb/masteryi_vfx_video.js')), '만드는 도구·녹화 도구');
console.log(`\n${pass}개 통과`);
