// 178차: 블리츠크랭크 원작 형식 이펙트 - 데이터(원작 Q 정의 2개 + 손으로 쓴 정의), 스킬 코드가 부르는 이름, 텍스처,
// 근사 메시, 공식 영상 비교로 뺀 원작 이미터, 온라인 복제, Q 기절·묶임 수치.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const strip = (s) => s.replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '');

const d = JSON.parse(read('assets/lolvfx/data/blitzcrank_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const byName = Object.fromEntries(sys.map((v) => [v.particleName, v]));
assert(sys.length >= 20, `정의 ${sys.length}개`);
assert(!byName.Blitzcrank_Base_Q_mis.handAuthored && !byName.Blitzcrank_Base_Q_mis_return.handAuthored, 'Q 탄·돌아오는 효과는 원작 정의');
assert(sys.filter((v) => v.handAuthored === 1).length === sys.length - 2, '나머지는 손으로 쓴 정의');
// 원작 메시가 공개되지 않은 이미터(사슬·주먹 등)와 영상에 없는 연기·주황 호는 뺐다
const em = (n) => (byName[n].complexEmitterDefinitionData || []).map((e) => e.emitterName);
const DROP = ['cable', 'fist', 'fist_open', 'SwirlMeshTrail', 'GoodOne', 'GoodOne1', 'Temp_GroundGlow1'];
assert(DROP.every((n) => !em('Blitzcrank_Base_Q_mis').includes(n)) && !em('Blitzcrank_Base_Q_mis_return').includes('cable'), 'Q 탄에서 뺀 이미터가 없다');
assert(em('Blitzcrank_Base_Q_mis').length >= 1, 'Q 탄에 남은 이미터가 있다');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = strip(read('src/champions/blitzcrank.js') + read('src/champions/blitzcrank_lol_vfx.js'));
const called = new Set([...src.matchAll(/'(Blitzcrank_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !byName[n]);
assert(called.size >= 20 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.tex"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.tex$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 20 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// 패시브 보호막 구 근사 메시
const meshes = read('src/vfx/lol_vfx_meshes.js');
// 266차: 경선·위선 격자 구 둘 → 기운 대원 20개를 엮은 메시 하나(공식 P1 영상의 털실 공 모양)
assert(/blitzcrank_base_p_shield_rings: \(\) => _blitzShieldRings\(20,/.test(meshes) && !/blitzcrank_base_p_shield_lat:/.test(meshes), '266차: 패시브 보호막은 기운 원 20개를 엮은 근사 메시');
assert(em('Blitzcrank_Base_P_Shield_01').includes('Rings') && !em('Blitzcrank_Base_P_Shield_01').includes('GridV'), '266차: 보호막 정의가 원 메시를 쓴다');
// Q 기절·묶임
const data = read('src/champions/champion_data.js');
assert(/stunSec: 0\.65,/.test(data) && /selfLockAfterHitSec: 0\.25,/.test(data), 'Q 기절 0.65초[추정]·맞힌 뒤 묶임 0.25초');
const bz = strip(read('src/champions/blitzcrank.js'));
assert(/id: 'blitzQ_stun', type: 'STUN'/.test(bz) && /qHoldUntil/.test(bz), 'Q 맞힘: 기절과 맞힌 뒤 묶임');
// 빌드 목록·온라인 복제
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/blitzcrank_lol_vfx.js') > man.indexOf('src/champions/blitzcrank.js'), '빌드 목록에 blitzcrank_lol_vfx.js(blitzcrank.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['blitzLolFxNet', 'play'\], \['blitzLolFxNet', 'stop'\]/.test(net) && /blitzLolFxNet: typeof blitzLolFxNet/.test(net), '온라인 복제(blitzLolFxNet.play/stop)');
// 264차: 공식 영상 재대조
assert(!em('Blitzcrank_Base_Q_mis').includes('glowOverlay') && !em('Blitzcrank_Base_Q_mis').includes('statics'), '264차: Q 손 둘레 푸른 빛·조각 뺌');
assert(!em('Blitzcrank_Base_Q_mis_return').includes('GoodOne') && !em('Blitzcrank_Base_Q_mis_return').includes('GoodOne1'), '264차: 끌려오는 대상 뒤 갈색 연기 띠 뺌');
assert(byName.Blitzcrank_Base_Q_tar_stun && em('Blitzcrank_Base_Q_tar_stun').includes('Spiral') && /'Blitzcrank_Base_Q_tar_stun', 'unit', \{ unit: u, stopAfter: q\.stunSec \}/.test(bz), '264차: Q 맞은 대상 머리 위 소용돌이(기절 시간만큼)');
assert(fs.existsSync(path.join(ROOT, 'assets/lolvfx/assets/characters/blitzcrank/skins/base/particles/blitzcrank_hand_q_spiral.png')) && fs.existsSync(path.join(ROOT, 'tools/blitzcrank_spiral_tex.py')), '264차: 손으로 그린 소용돌이 텍스처와 만드는 도구');
assert(/setScalar\(lolRangeToWorld\(95\)\)/.test(bz) && /const thick = lolRangeToWorld\(12\)/.test(bz), '264차: 주먹 95·사슬 반지름 12');
assert(em('Blitzcrank_Base_E_pfist_01').includes('Bolts') && em('Blitzcrank_Base_E_pfist_01').includes('Halo'), '264차: E 주먹 번개·남보라 빛');
const rWeb = byName.Blitzcrank_Base_R_cas.complexEmitterDefinitionData.filter((e) => /^Web/.test(e.emitterName));
assert(rWeb.length === 4 && rWeb.some((e) => e.timeBeforeFirstEmission > 0.2), '264차: R 번개 그물 넷(뒤에 보라 줄)');
// 266차: W 빛줄기는 등 뒤 상자에서만, Q 기절 소용돌이는 눕힌 판
const wl = byName.Blitzcrank_Base_W_buf.complexEmitterDefinitionData.filter((e) => /^Lines/.test(e.emitterName));
assert(wl.length === 4 && wl.every((e) => e.SpawnShape.__type === 'VfxShapeBox' && e.EmitterPosition.constantValue[2] < 0), '266차: W 빛줄기는 몸 뒤 상자에서 나온다');
const sp = byName.Blitzcrank_Base_Q_tar_stun.complexEmitterDefinitionData.find((e) => e.emitterName === 'Spiral');
assert(sp.primitive && sp.primitive.__type === 'VfxPrimitiveArbitraryQuad' && sp.birthRotation0.constantValue[0] === 90, '266차: Q 기절 소용돌이는 머리 위에 눕혀 수평으로 돈다');
console.log(`\n${pass} passed`);
