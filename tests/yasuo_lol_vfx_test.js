// 241차: 야스오 원작 형식 이펙트 - 데이터(원작 skin0 44개 + skin3에서 옮긴 9개)·스킬 코드가 부르는 이름·애니메이션 이벤트·
// 텍스처·메시 근사·빌드 목록·온라인 복제.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/yasuo_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const ported = sys.filter((v) => v.portedFrom);
assert(sys.length === 53 && ported.length === 9, `정의 53개(원작 skin0 44 + skin3에서 옮김 9) - 실제 ${sys.length}·${ported.length}`);
assert(!sys.some((v) => v.handAuthored), '손으로 쓴 정의가 없다(모두 원작)');
assert(ported.every((v) => /Skin3\/Particles\/Yasuo_Skin03_/.test(v.portedFrom) && /^Yasuo_[Bb]ase_/.test(v.particleName)), '옮긴 정의는 skin3 원작을 기본 스킨 이름표 이름으로 바꾼 것');
assert(!/Skin03\/Particles\/Yasuo_Skin03_[A-Za-z0-9_]+"/.test(JSON.stringify(d.vfx).replace(/"portedFrom":"[^"]+"/g, '')), '옮긴 정의 안의 자식 이펙트 이름도 기본 스킨 이름');
// 회오리(Q_wind_mis): 원작 에미터 그대로(13개), 색은 기본 청록으로
const mis = sys.find((v) => v.particleName === 'Yasuo_Base_Q_wind_mis');
assert(mis && mis.complexEmitterDefinitionData.length === 12 && mis.droppedEmitters.join() === 'core', 'Q3 회오리: 원작 에미터 그대로(핏빛 달 전용 바닥 어둡게 빼기 core 하나만 뺌)');
const reds = JSON.stringify(mis).match(/"constantValue":\[1(\.0)?,0(\.0)?,0(\.0)?,/g);
assert(!reds, 'Q3 회오리: 핏빛 빨강(1,0,0)이 남지 않았다');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/yasuo.js');
const called = new Set([...src.matchAll(/'(Yasuo_[Bb]ase_[A-Za-z0-9_]+?)(?:' \+ |')/g)].map((m) => m[1]));
const expand = [];
for (const n of called) {
  if (/(_0|timer|windwall)$/.test(n)) for (let i = 1; i <= (/_0$/.test(n) ? 4 : 5); i++) expand.push(n + i); else expand.push(n);
}
const missing = expand.filter((n) => !names.has(n));
assert(called.size >= 15 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개(레벨·차례별 ${expand.length}개)가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (let i = 1; i <= 5; i++) assert(names.has('Yasuo_Base_W_windwall' + i) && names.has('Yasuo_base_w_windwall_enemy_0' + i), `W ${i}레벨: 아군·적 바람 장막 정의`);
const rt = read('src/champions/yasuo_lol_vfx.js');
assert(/Yasuo_base_w_windwall_enemy_0\$\{n\}/.test(rt) && /Yasuo_Base_W_windwall\$\{n\}/.test(rt) && /_yasuoLolViewerIsEnemy/.test(rt), '바람 장막은 보는 사람 기준(적이면 enemy 정의)으로 재생하는 쪽에서 고른다');
// 애니메이션 이벤트가 모두 정의로 이어진다
const res = Object.values(d.vfx).find((v) => v.resourceMap).resourceMap;
const evNames = new Set(Object.values(d.animEvents).flat().map((e) => e[0]));
const evMissing = [...evNames].filter((n) => !res[n] || !d.vfx[res[n]]);
assert(evNames.size >= 5 && evMissing.length === 0, `애니메이션 이벤트 ${evNames.size}개(평타 휘두름 1~4·칼집 불꽃)가 모두 정의로 이어진다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 100 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// 메시 근사: 정의가 쓰는 .scb 이름이 모두 lol_vfx_meshes.js에 있다
const meshSrc = read('src/vfx/lol_vfx_meshes.js');
const meshes = new Set((JSON.stringify(d.vfx).match(/[A-Za-z0-9_]+\.scb/g) || []).map((m) => m.toLowerCase().replace(/\.scb$/, '')));
const noMesh = [...meshes].filter((m) => !new RegExp('\\b' + m + ': \\(\\)').test(meshSrc));
assert(meshes.size >= 20 && noMesh.length === 0, `메시 ${meshes.size}개 모두 근사 모양이 있다${noMesh.length ? ' - 없음: ' + noMesh.join(',') : ''}`);
// 게임 데이터 값(241차)
const cd = read('src/champions/champion_data.js');
assert(/totalAdRatio: 1\.0, \/\/ 241차/.test(cd) && /tornadoRange: 1100/.test(cd), 'Q: 공격력 계수 100%·회오리 이동 거리 1100(게임 데이터)');
assert(!/MathUtils\.smoothstep\(/.test(src) && /const t = this\._yasuo\.eDashElapsed \/ this\._yasuo\.eDashDuration;/.test(src), 'E 돌진: 등속(smoothstep 아님)');
// 빌드 목록·온라인
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/yasuo_lol_vfx.js') > files.indexOf('src/champions/yasuo.js'), '빌드 목록: yasuo_lol_vfx.js가 yasuo.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['yasuoLolFxNet', 'play'\]/.test(net) && /\['yasuoLolFxNet', 'stop'\]/.test(net) && /yasuoLolFxNet: typeof yasuoLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 yasuoLolFxNet.play/stop');
assert(/yasuoLolFxNet\.play\(c, name,/.test(rt), '애니메이션 이벤트(평타 휘두름)도 복제되는 play로 낸다');
assert(/assets\/lolvfx\/data\/yasuo_skin0\.json/.test(rt) && /championId !== 'yasuo'/.test(rt), '재생 모듈: 야스오 데이터·이름만 쓴다');
// 242차: 원작 yasuo.bin 효과 연결 - 평타 적중 번호는 실제 휘두른 동작(Attack1~4), R_dash는 대상마다 날아가는 투사체(속도 2000)
{
  const m = /onAttackSwingStart\(c, \{ key \}\) \{([^\n]+)\},/.exec(src);
  const fn = m && new Function('c', 'key', m[1]);
  const got = fn ? ['attack1', 'attack2', 'attack3', 'attack4', 'crit'].map((k) => { const c = {}; fn(c, k); return c._yasuoLolBaN; }).join(',') : '';
  assert(got === '1,2,3,4,1', `평타 동작 번호 → 적중 이펙트 _01~_04(${got})`);
  assert(/const n = c\._yasuoLolBaN \|\| 1;/.test(src) && !/% 4\) \+ 1/.test(src), '적중 이펙트가 독립 순환이 아니라 동작 번호를 따른다');
  assert(/'Yasuo_Base_R_dash', 'path', \{ position: rStartPos, dir: d\.normalize\(\), length: len, speed: lolRangeToWorld\(2000\), height: 100 \}/.test(src), 'R_dash: 순간 이동 전 자리에서 대상까지 속도 2000 투사체');
  assert(/if \(opts\.height\) start\.y \+= lolRangeToWorld\(opts\.height\)/.test(rt), 'path 모드가 높이를 받는다');
}
// 243차: 남은 원작 정의도 쓴다 - 장막 막기 충격·R 대상 줄(가능/불가)·EQ 범위 고리. 모두 원작 정의 그대로(지어낸 에미터 없음).
{
  const ps = read('src/core/projectile_system.js');
  assert(/yasuoLolPlay\(y, 'Yasuo_Base_W_windwall_big_impact', 'fixed'/.test(ps), '장막이 투사체를 막으면 원작 W_windwall_big_impact');
  assert(/'Yasuo_base_R_indicator_beam' : 'Yasuo_base_R_cantcast_beam'/.test(rt) && /controller === c/.test(rt), 'R 대상 줄: 조종하는 사람에게만, R 가능이면 indicator, 아니면 cantcast');
  assert(/target: opts\.target \|\| null/.test(rt), '빔 끝(target)을 엔진에 넘긴다');
  assert(/yasuoLolFx\(this, 'Yasuo_Base_Q3_Indicator_Ring', 'unit', \{ stopAfter: this\._yasuo\.eDashDuration \}\)/.test(src), 'E 돌진 중 EQ 범위 고리(원작 Q3_Indicator_Ring)');
  const names = new Set(Object.keys(d.vfx).map((n) => n.split('/').pop()));
  const all = ['Yasuo_Base_W_windwall_big_impact', 'Yasuo_base_R_indicator_beam', 'Yasuo_base_R_cantcast_beam', 'Yasuo_Base_Q3_Indicator_Ring'];
  assert(all.every((n) => names.has(n)), '새로 쓰는 4개 정의가 데이터에 있다');
}
console.log(`\n${pass}개 통과`);
