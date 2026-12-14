// 162차: 이즈리얼 원작 형식 이펙트 - 손으로 쓴 정의(원작 정의는 공개되지 않음)·원작 이름표와 애니메이션 이벤트·텍스처·
// 스킬 코드가 부르는 이름·온라인 복제·예전 단순 이펙트로 돌아가기·투사체 연결.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/ezreal_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length >= 20 && sys.every((v) => v.handAuthored === 1), `손으로 쓴 정의 ${sys.length}개(모두 handAuthored 표시 - 원작 정의가 아님을 데이터에 남긴다)`);
// 원작 이름표(mResourceResolver): 짧은 이름 Ezreal_Q_mis → Ezreal_Base_Q_mis 경로가 데이터 키와 맞는다
const res = d.vfx['Characters/Ezreal/Skins/Skin0/Resources'];
assert(res && res.resourceMap && res.resourceMap.Ezreal_Q_mis === 'Characters/Ezreal/Skins/Skin0/Particles/Ezreal_Base_Q_mis', '원작 이름표(Ezreal_Q_mis → Ezreal_Base_Q_mis)를 그대로 쓴다');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/ezreal.js');
const called = new Set([...src.matchAll(/'(Ezreal_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 14 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트(평타 손 섬광·Q 장갑 빛·W 반짝이·R 활·장갑 빛)가 이름표를 거쳐 데이터에 있다(감정 표현·귀환은 쓰지 않는다)
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Recall|Emote|Avatar|Death/i.test(n));
const evMissing = ev.filter((n) => !d.vfx[res.resourceMap[n]]);
assert(ev.length >= 8 && evMissing.length === 0, `애니메이션 이벤트 ${ev.length}개가 데이터에 있다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
assert(['Spell1', 'Spell2', 'Spell4', 'Attack1a'].every((k) => (d.animEvents[k] || []).length > 0), 'Q·W·R·평타 클립에 원작 이펙트 이벤트가 있다');
// 텍스처는 모두 이즈리얼 원작 텍스처이고 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 20 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
assert([...tex].every((t) => /ASSETS\/Characters\/Ezreal\/Skins\/Base\/Particles\//.test(t)), '텍스처는 모두 이즈리얼 원작 폴더(skins/base/particles)의 것');
// 213차: 메시 입자는 원작 활 메시(ezreal_base_bow.skn - CommunityDragon OBJ)와 그것을 당긴 자세로 구부린 것만 쓴다
const meshNames = [...new Set((JSON.stringify(d.vfx).match(/"mSimpleMeshName":"[^"]+"/g) || []).map((m) => m.split('/').pop().replace(/"$/, '').toLowerCase()))];
assert(meshNames.length > 0 && meshNames.every((n) => n === 'ezreal_base_bow.skn' || n === 'ezreal_base_bow_drawn.skn'), '메시 입자는 원작 활 메시(Q: 그대로, R: 당긴 자세로 구부림)뿐: ' + meshNames.join(','));
// 생성 도구가 같은 결과를 낸다(데이터를 손으로 고치지 않았다) - 표식 지속·R 초승달 크기 등 핵심 값
const sysOf = (n) => d.vfx['Characters/Ezreal/Skins/Skin0/Particles/' + n];
const emOf = (n, e) => sysOf(n).complexEmitterDefinitionData.find((x) => x.emitterName === e);
assert(emOf('Ezreal_Base_W_tar', 'Ring').particleLifetime.constantValue === -1, 'W 표식 고리는 멈출 때까지 남는다(표식 4초는 스킬 코드가 끈다)');
assert(emOf('Ezreal_Base_R_mis', 'Crescent').primitive.__type === 'VfxPrimitiveArbitraryQuad' && emOf('Ezreal_Base_R_mis', 'Crescent').isLocalOrientation === 1, 'R 초승달은 발사 방향을 따라 눕힌 판');
assert(emOf('Ezreal_Base_Q_mis', 'Bolt').isLocalOrientation === 1, 'Q 탄은 발사 방향을 따라 눕힌 판(화면 속도 방향은 느린 화면에서 0이 돼 세로로 섰다)');
assert(!/Q_Erode|R_Trail\.tex/.test(JSON.stringify(sysOf('Ezreal_Base_Q_tar')) + JSON.stringify(sysOf('Ezreal_Base_R_mis'))), '꽉 찬 텍스처(Q_Erode·R_Trail)는 쓰지 않는다(더하기 섞기에서 네모로 보였다)');
// 스킬 코드: 원작 형식이 있으면 예전 단순 이펙트를 건너뛴다
assert(/if \(!_ezLolProjectile\(this, qProj, 'Ezreal_Base_Q_mis', dir\)\) vfx\.spawn\('ezrealQ'/.test(src), 'Q 탄: 원작 형식이 없을 때만 예전 궤적');
assert(/_ezLolStop\(this, 'wMark', true\)/.test(src) && /key: 'wMark', stopAfter: w\.markDuration/.test(src), 'W 표식 고리: 4초 뒤·터질 때 끈다');
assert(/_ezLolStop\(this, 'wMark'\); \/\/ 162차/.test(src), 'W 표식이 시간·대상 죽음으로 사라지면 고리도 끈다');
assert(/!travel\.lol/.test(src), 'R: 원작 형식 탄이면 예전 잔상(0.05초마다 hit)을 찍지 않는다');
assert(/ezrealLolVfxTick\(this\)/.test(src), '애니메이션 이벤트를 매 프레임 확인한다');
// 평타: 원거리 평타 투사체 직후 연결
assert(/attackProjectileFx\(c, proj, crit\) \{ if \(typeof c\._ezrealBasicAttackFx === 'function'\) c\._ezrealBasicAttackFx\(proj, crit\)/.test(read('src/champions/ezreal.js')) && /ah\.attackProjectileFx\(this, baProj, !!willCrit\)/.test(read('src/core/controller_combat.js')), '평타 탄·적중(치명타 포함) 연결');
// 투사체: 숨긴 화살의 기본 적중 섬광을 끌 수 있다
const ps = read('src/core/projectile_system.js');
assert((ps.match(/if \(!proj\.quietHit\)/g) || []).length === 2, '투사체 quietHit - 직선·유도 적중 모두 기본 섬광을 끈다');
// 런타임: 투사체를 따라가다 사라지면 멈춘다
const rt = read('src/champions/ezreal_lol_vfx.js');
assert(/at === 'proj'/.test(rt) && /sys\.stop\(false\)/.test(rt), "런타임 'proj' - 투사체를 따라가고 끝나면 멈춘다");
assert(/ezrealLolFx\(c, name, handR \? 'hand' : 'bone', \{ bone: handR \? 'l_gauntlet' : bone \}\)/.test(rt) && /at === 'hand'/.test(rt), '애니메이션 이벤트는 원작 뼈에 붙는다(213차: R 활은 왼손 장갑 위치 + 조준 방향)');
// 빌드 목록·온라인 복제
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/ezreal_lol_vfx.js') > man.indexOf('src/champions/ezreal.js'), '빌드 목록에 ezreal_lol_vfx.js(ezreal.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['ezrealLolFxNet', 'play'\], \['ezrealLolFxNet', 'stop'\]/.test(net) && /ezrealLolFxNet: typeof ezrealLolFxNet/.test(net), '온라인 복제(ezrealLolFxNet.play/stop)');
console.log(`\n${pass} passed`);
