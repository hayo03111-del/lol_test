// 169차: 럭스 원작 형식 이펙트 - 손으로 쓴 정의(원작 이름표·원작 텍스처), 스킬 코드가 부르는 이름·애니메이션 이벤트·
// 텍스처·공식 영상 비교로 고친 점·온라인 복제·예전 단순 이펙트로 돌아가기.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const strip = (s) => s.replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '');

const d = JSON.parse(read('assets/lolvfx/data/lux_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const byName = Object.fromEntries(sys.map((v) => [v.particleName, v]));
assert(sys.length >= 20 && sys.every((v) => v.handAuthored === 1), `정의 ${sys.length}개 - 모두 손으로 쓴 것(원작 정의는 공개되지 않음)`);
// 원작 이름표(skin0.bin mResourceResolver)에 있는 이름만 쓴다
const ORIGINAL = ['BA_mis', 'BA_tar', 'BA_tar_crit', 'P_debuff', 'P_tar', 'Q_cas', 'Q_mis', 'Q_tar', 'W_mis', 'W_mis_return', 'W_tar_shield',
  'E_mis', 'E_tar_aoe_green', 'E_tar_aoe_red', 'E_tar_nova', 'E_tar_hit', 'R_cas', 'R_mis_beam', 'R_mis_beam_middle', 'R_tar'].map((n) => 'Lux_Base_' + n);
assert(sys.every((v) => ORIGINAL.includes(v.particleName)), '정의 이름은 모두 원작 이름표에 있는 이름');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = strip(read('src/champions/lux.js'));
const called = new Set([...src.matchAll(/'(Lux_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !byName[n]);
assert(called.size >= 18 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트: Spell1 → Q 시전(지팡이 끝 뼈) - 이름표 열쇠(Lux_Q_cas)를 정의 이름으로 바꿔 둔다
const ev = (d.animEvents || {}).Spell1 || [];
assert(ev.length === 1 && ev[0][0] === 'Lux_Base_Q_cas' && byName.Lux_Base_Q_cas && /weapon_6/i.test(ev[0][2]), '애니메이션 이벤트 Spell1 → Lux_Base_Q_cas(지팡이 끝 뼈)');
// 텍스처가 모두 저장소에 있다(럭스 base 폴더 텍스처만)
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.tex"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.tex$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 30 && noFile.length === 0 && [...tex].every((t) => /Characters\/Lux\/Skins\/Base\/Particles\//.test(t)), `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// E 테두리: 원작 메시(Lux_Base_E_Indicator)·반지름 310(근사 고리 15.4 × 20.1)
const ring = byName.Lux_Base_E_tar_aoe_green.complexEmitterDefinitionData.find((e) => e.emitterName === 'Ring');
assert(ring && /Lux_Base_E_Indicator\.scb$/.test(ring.primitive.mMesh.mSimpleMeshName) && Math.abs(15.4 * ring.birthScale0.constantValue[0] - 310) < 3, 'E 테두리는 원작 메시, 반지름 310');
assert(/lux_base_e_indicator: \(\) => lolMeshRing\(14\.4, 15\.4/.test(read('src/vfx/lol_vfx_meshes.js')), 'E 테두리 근사 고리 메시');
// 공식 영상 비교로 고친 점
const beam = byName.Lux_Base_R_mis_beam.complexEmitterDefinitionData.filter((e) => /Blast|Wide|Main|Core|Edge|Red/.test(e.emitterName));
assert(beam.length === 7 && beam.every((e) => JSON.stringify(e.birthRotation0.constantValue) === '[90,0,90]' && e.birthScale0.constantValue[0] === 1700),
  'R 섬광 판은 텍스처 가로가 폭 방향(rot [90,0,90], 길이 3400) - 1차 녹화에서 앞 절반이 안 보이던 문제');
// 207차: 공식 R1 영상 - 흰 섬광 뒤 빨간 기둥이 먼저, 노란 기둥은 뒤에 0.8초 동안 남는다
const red = beam.find((e) => e.emitterName === 'Red'), wide = beam.find((e) => e.emitterName === 'Wide');
assert(red && wide && wide.particleLifetime.constantValue >= 0.75, 'R: 빨간 기둥 + 노란 기둥 0.8초');
const followers = ['Lux_Base_P_debuff', 'Lux_Base_W_tar_shield', 'Lux_Base_Q_tar'];
assert(followers.every((n) => byName[n].complexEmitterDefinitionData.filter((e) => e.isSingleParticle && e.particleLifetime.constantValue >= 2).every((e) => e.bindWeight && e.bindWeight.constantValue === 1)),
  '표식·보호막·속박 고리는 대상을 따라간다(bindWeight 1) - 1차 녹화에서 표식 별이 옛 자리에 남았다');
const qt = byName.Lux_Base_Q_tar.complexEmitterDefinitionData;
assert(qt.some((e) => e.emitterName === 'RingHighPrism' && e.EmitterPosition.constantValue[1] >= 180) && !/Q_Tar_Cap/.test(JSON.stringify(qt)), 'Q 속박: 머리 위·발밑 고리 두 겹, 알파가 낮은 Q_Tar_Cap은 쓰지 않는다');
const qtLife = qt.find((e) => e.emitterName === 'RingLow').particleLifetime.constantValue;
assert(Math.abs(qtLife - 2) < 1e-6 && /rootDurationSec: 2\b/.test(read('src/champions/champion_data.js')), 'Q 속박 고리 2초 = 속박 시간');
// 스킬 코드: 원작 형식이 있으면 예전 구체·도형을 만들지 않고, 끝·죽음 때 끈다
assert(/_luxMakeOrbUnlessLol/.test(src) && /_luxLolStop\(this, 'eZone', true\)/.test(src), '원작 형식이면 구체 메시를 안 만들고, E가 터지면 영역을 바로 지운다');
assert(/_luxLolStop\(this, _luxFxKey\('p', u\), true\)/.test(src), '표식이 끝나거나 터지면 머리 위 별을 끈다');
assert(/luxLolVfxTick\(this\)/.test(src) && /c\._luxBasicAttackFx\(proj, crit\)/.test(read('src/champions/lux.js')), '애니메이션 이벤트 확인·평타 탄');
const rt = read('src/champions/lux_lol_vfx.js');
assert(/at === 'path' && opts\.toUnit/.test(rt), 'W 돌아오는 지팡이는 움직이는 럭스를 쫓는다');
// 빌드 목록·온라인 복제
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/lux_lol_vfx.js') > man.indexOf('src/champions/lux.js'), '빌드 목록에 lux_lol_vfx.js(lux.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['luxLolFxNet', 'play'\], \['luxLolFxNet', 'stop'\]/.test(net) && /luxLolFxNet: typeof luxLolFxNet/.test(net), '온라인 복제(luxLolFxNet.play/stop)');
console.log(`\n${pass} passed`);
