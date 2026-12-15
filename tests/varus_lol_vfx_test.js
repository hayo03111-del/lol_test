// 227차: 바루스 원작 이펙트 - 데이터(원작 skin0 정의 2개 + 원작 skin1 정의를 기본 이름·텍스처로 옮긴 것)·원작 텍스처만 사용·스킬 코드가 부르는 이름·
// 애니메이션 이벤트·남는 이펙트 정리·온라인 복제, 그리고 이번 차수 규칙(W 5.5초·E 두 번째 터뜨리기·R 사슬).
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/varus_skin0.json'));
const P = 'Characters/Varus/Skins/Skin0/Particles/';
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const ported = sys.filter((v) => v.portedFrom);
assert(sys.length >= 38 && ported.length >= 36 && names.has('Varus_Base_Q_Hit_Minion') && names.has('Varus_Base_P_bow_glow_big'), `정의 ${sys.length}개(원작 skin0 정의 + 원작 skin1에서 옮긴 ${ported.length}개)`);
assert(ported.every((v) => /^Characters\/Varus\/Skins\/Skin1\/Particles\/Varus_Skin01_/.test(v.portedFrom)), '옮긴 정의는 모두 원작 스킨1 정의에서 왔다(손으로 쓴 에미터 없음)');
assert(!sys.some((v) => v.handAuthored), '손으로 쓴 정의가 없다');
assert(ported.every((v) => v.recolored || /P_bow_glow_red/.test(v.particleName)), '옮긴 정의는 색조만 기본 배색(자홍·보라)으로 돌렸다(skin1은 호박색·파랑, 패시브 붉은 활 빛은 그대로)');
assert(names.has('Varus_Base_Passive') && JSON.stringify(d.vfx[P + 'Varus_Base_Passive']).includes('varus_base_red.tex'), '패시브: 원작 skin0 정의 그대로(몸을 붉은 재질 varus_base_red로)');
const tuned = []; for (const v of sys) for (const e of v.complexEmitterDefinitionData) if (e.videoTuned) tuned.push(v.particleName + '/' + e.emitterName);
assert(tuned.length <= 8, `공식 영상에 맞춘 값은 몇 곳뿐(${tuned.join(', ')})`);
{ // 남은 호박색(채도 높은 주황) 색이 없다
  const amber = []; const walk = (o) => { if (Array.isArray(o)) o.forEach(walk); else if (o && typeof o === 'object') { if (o.__type === 'ValueColor') [o.constantValue, ...((o.dynamics || {}).values || [])].forEach((c) => { if (Array.isArray(c) && c[0] > 0.5 && c[1] > 0.3 && c[2] < c[1] * 0.6 && c[1] < c[0] * 0.95) amber.push(c); }); Object.values(o).forEach(walk); } };
  ported.forEach(walk); assert(amber.length === 0, `옮긴 정의에 호박색이 남지 않았다${amber.length ? ' - ' + JSON.stringify(amber.slice(0, 3)) : ''}`);
}
const src = read('src/champions/varus.js');
const called = new Set([...src.matchAll(/'(Varus_Base_[A-Za-z0-9_]+)'(?! \+)/g)].map((m) => m[1])); // 이름 + 중첩 수로 만드는 것은 아래에서 따로 본다
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 14 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const n of [1, 2, 3]) assert(names.has('Varus_Base_W_counter_0' + n) && names.has('Varus_Base_W_Detonate' + n), `오한 ${n}중첩 구슬·터뜨리기`);
assert(/'Varus_Base_W_counter_0' \+ Math\.min\(3, stacks\)/.test(src) && /'Varus_Base_W_Detonate' \+ stacks/.test(src), '중첩 수에 맞는 구슬·터뜨리기를 고른다');
// 원작 이름표(mResourceResolver)에 있는 이름만 쓴다
const res = d.vfx['Characters/Varus/Skins/Skin0/Resources'].resourceMap;
const resPaths = new Set(Object.values(res));
const notInRes = ported.map((v) => v.particlePath).filter((p) => !resPaths.has(p));
assert(notInRes.length === 0, `옮긴 이펙트 이름은 모두 원작 기본 이름표에 있다${notInRes.length ? ' - ' + notInRes.join(',') : ''}`);
// 애니메이션 이벤트(평타 Varus_BA_charge, R Varus_R_hand_cas)
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/sound|Emote/i.test(n));
assert(ev.length >= 7 && ev.every((n) => res[n] && d.vfx[res[n]]), `애니메이션 이벤트 ${ev.length}개가 이름표를 거쳐 데이터에 있다`);
// 텍스처: 모두 원작 바루스 텍스처이고 저장소에 있으며, 안 쓰는 파일은 없다
const texRefs = JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || [];
assert(texRefs.every((t) => /^"ASSETS\/(Characters\/Varus\/Skins\/(Base|Skin01)\/Particles|Shared\/Particles|Particles)\//i.test(t)), '쓰는 텍스처는 모두 원작 텍스처(기본 바루스, 기본에 없는 것만 스킨1·공용)');
const baseTex = texRefs.filter((t) => /Skins\/Base\//i.test(t)).length;
assert(baseTex > texRefs.length * 0.7, `텍스처 대부분이 기본 바루스 것(${baseTex}/${texRefs.length})`);
const tex = new Set(texRefs.map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')));
const noFile = [...tex].filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 20 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
for (const dir of ['assets/lolvfx/assets/characters/varus/skins/base/particles/', 'assets/lolvfx/assets/characters/varus/skins/skin01/particles/']) {
  const extra = fs.readdirSync(path.join(ROOT, dir)).filter((f) => !tex.has(dir + f));
  assert(extra.length === 0, `${dir}: 안 쓰는 텍스처가 없다${extra.length ? ' - ' + extra.join(',') : ''}`);
}
const emOf = (n, e) => d.vfx[P + 'Varus_Base_' + n].complexEmitterDefinitionData.find((x) => x.emitterName === e);
// 원작 값 그대로(옮기면서 숫자를 바꾸지 않았다): 대표 에미터 몇 개
assert(emOf('W_counter_03', 'counter4') && emOf('W_counter_03', 'counter4').EmitterPosition.constantValue.join() === '0,100,-100', '오한 3중첩 구슬 위치(원작 0,100,-100)');
assert(emOf('E_AOE_Mini', 'boltchargemesh').particleLifetime.constantValue > 4, 'E 꽂힌 화살(원작 4.3초)');
assert(emOf('R_secondary_beam', 'tendrilbeam1').primitive.__type === 'VfxPrimitiveBeam', 'R 퍼지는 덩굴은 원작 빔');
// 원작 메시 이름마다 근사 모양이 있다(.scb 미공개)
const meshSrc = read('src/vfx/lol_vfx_meshes.js');
const meshes = new Set();
for (const s of sys) for (const e of s.complexEmitterDefinitionData) if (!e.disabled && e.primitive && e.primitive.__type === 'VfxPrimitiveMesh') meshes.add(e.primitive.mMesh.mSimpleMeshName.split('/').pop().toLowerCase().replace('.scb', ''));
const noShape = [...meshes].filter((m) => !new RegExp('\\b' + m + ': \\(\\) =>').test(meshSrc));
assert(meshes.size >= 10 && noShape.length === 0, `켜진 메시 입자 ${meshes.size}종 모두 근사 모양이 있다${noShape.length ? ' - 없음: ' + noShape.join(',') : ''}`);
// 스킬 코드 연결
assert(/_vrLolProjectile\(this, qProj, 'Varus_Base_Q_mis', dir\)/.test(src) && /_vrLolProjectile\(this, rProj, 'Varus_Base_R_Mis', dir\)/.test(src), 'Q·R은 실제 투사체를 따라간다');
assert(/'Varus_Base_Q_Channel', 'bone', \{ bone: 'BUFFBONE_GLB_CHANNEL_LOC', key: 'qCh' \}/.test(src) && (src.match(/_vrLolStop\(this, 'qCh'\)/g) || []).length >= 2, 'Q 충전 빛은 발사·취소 때 끈다');
assert(/E_Mis_Long', 'drop'/.test(src) && /'Varus_Base_E_AOE_Mini', 'fixed'/.test(src) && !/E_mis_DW_01/.test(src), 'E: 원작 화살(E_Mis_Long) 여러 발이 떨어지고 꽂힌 자리마다 원작 E_AOE_Mini');
assert(/W_SpellTrailForQ', 'proj'/.test(src) && /W_QWhileCharging/.test(src), 'W 강화 Q: 원작 강화 꼬리·충전 빛');
assert(/'Varus_Base_R_secondary_beam', 'tether'/.test(src) && /_vrLolStop\(this, t\.key, true\)/.test(src), 'R 퍼지는 사슬 덩굴: 벗어나면 끈다');
assert(/'Varus_Base_W_Empowerment', 'bone', \{[^}]*stopAfter: 5\.5/.test(src) && /wEmpowerQ = false;\s*_vrLolStop\(this, 'wEmp'\)/.test(src), 'W 강화 빛: 5.5초 또는 Q를 쏘면 끈다');
assert(/attackProjectileFx\(c, proj\) \{ if \(typeof c\._varusBasicAttackFx === 'function'\)/.test(src), '평타 화살·적중');
assert(/onDeath\(c\) \{[\s\S]{0,80}c\._varusLolStopAll\(\)/.test(src) && /_varusLolStopAll\(\)/.test(read('src/core/character_controller.js')), '챔피언 교체·사망 때 남는 이펙트를 정리한다');
assert(/varusLolVfxTick\(this\)/.test(src) && /this\._varusTickBlightFx\(\)/.test(src), '애니메이션 이벤트·오한 구슬을 매 프레임 확인한다');
// 런타임
const rt = read('src/champions/varus_lol_vfx.js');
for (const m of ['unit', 'model', 'bone', 'proj', 'path', 'drop', 'tether']) assert(rt.includes(`at === '${m}'`), `런타임 '${m}' 움직임`);
assert(/_sound/.test(rt), '소리 이벤트는 이펙트로 내지 않는다');
assert(/target: beamTarget/.test(rt), 'R 사슬 빔 끝(target)을 엔진 빔에 넘긴다');
assert(/function _varusLolMisQuat/.test(rt) && /_varusLolMisQuat\(opts\.dir/.test(rt), '미사일은 원작 축(+Y 진행, +Z 위)');
assert(/buffbone_glb_channel_loc/.test(rt) && /BUFFBONE_GLB_WEAPON_1/.test(rt), '움직이지 않는 화살 끝 뼈 대신 활 앞을 화살 끝으로');
assert(/_varusPassiveFx\(/.test(src) && /'Varus_Base_P_bow_glow_' \+ g/.test(src), '패시브: 처치하면 붉은 몸·활 빛(강화 동안)');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/varus_lol_vfx.js') > man.indexOf('src/champions/varus.js'), '빌드 목록에 varus_lol_vfx.js(varus.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['varusLolFxNet', 'play'\], \['varusLolFxNet', 'stop'\]/.test(net) && /varusLolFxNet: typeof varusLolFxNet/.test(net), '온라인 복제(varusLolFxNet.play/stop)');
// 227차 규칙(위키)
const data = read('src/champions/champion_data.js');
assert(/spreadRange: 650, tetherEscapeRange: 600, tetherSec: 2/.test(data), 'R 사슬: 찾기 650·벗어나기 600·2초');
assert(/getHorizontalDistance\(up, sp\) > escapeWorld/.test(src) && /now - t\.since >= tetherSec \* 1000/.test(src), 'R 사슬: 2초 안에 600 밖으로 벗어나지 못하면 감염');
assert(/R_BLIGHT_TIMES = \[0\.65, 1\.2, 1\.75\]/.test(src) && /hasStatus\(u, 'ROOT'\)/.test(src), 'R: 속박 0.65·1.2·1.75초에 오한(속박 중일 때만)');
assert(/wEmpowerUntil = performance\.now\(\) \+ 5500/.test(src), 'W: 5.5초 안의 다음 Q만 강화');
assert(/_varusDetonateBlight\(u, \{ viaQ: false, chargeFraction: 0 \}\); \}, 300\)/.test(src), 'E: 0.3초 뒤 오한을 한 번 더 터뜨린다');
console.log(`\n${pass} passed`);
