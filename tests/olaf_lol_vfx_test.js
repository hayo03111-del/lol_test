// 186차: 올라프 원작 형식 이펙트 - 데이터(원작 정의 2개 + 손으로 쓴 것)·스킬 코드가 부르는 이름·애니메이션 이벤트 이름·텍스처·
// 빌드 목록·온라인 복제·평타 적중·모델에서 떼어 낸 도끼.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/olaf_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => (v.particleName || '').split('/').pop()));
const orig = sys.filter((v) => !v.handAuthored).map((v) => v.particleName).sort();
assert(orig.join() === 'Olaf_Base_E_cas,Olaf_Base_Q_mis', `원작 정의 2개(E 시전·Q 도끼) 그대로(실제 ${orig.join()})`);
assert(sys.length >= 20, `정의 ${sys.length}개`);
// Q 도끼: 비공개 메시·바닥 띠 에미터는 빼고 꼬리만 남긴다
const qmis = sys.find((v) => v.particleName === 'Olaf_Base_Q_mis');
assert(qmis.complexEmitterDefinitionData.map((e) => e.emitterName).join() === 'Trail', 'Q 도끼: 원작 꼬리(Trail)만 남고 메시·바닥 띠는 뺐다');
assert(!/\.scb|\.skn/.test(JSON.stringify(d.vfx)), '비공개 메시(.scb)를 부르지 않는다');
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/olaf.js');
const called = new Set([...src.matchAll(/'(Olaf_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 15 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트(원작 이름표)가 모두 정의로 이어진다
const res = Object.values(d.vfx).find((v) => v.resourceMap).resourceMap;
const evNames = new Set(Object.values(d.animEvents).flat().map((e) => e[0]));
const evMissing = [...evNames].filter((n) => !res[n] || !d.vfx[res[n]]);
assert(evNames.size >= 6 && evMissing.length === 0, `애니메이션 이벤트 ${evNames.size}개(평타 휘두르기·Q 시전·E 손 빛·휘두르기)가 모두 정의로 이어진다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 15 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// R: 몸 전체 덧칠(붙은 메시) - 'model'로 불러야 그린다
const rbuf = sys.find((v) => v.particleName === 'Olaf_Base_R_buf');
assert(rbuf && rbuf.complexEmitterDefinitionData[0].primitive.__type === 'VfxPrimitiveAttachedMesh', 'R: 몸에 덧칠하는 붉은 빛(AttachedMesh)');
assert(/'Olaf_Base_R_buf', 'model'/.test(src), 'R: 몸 덧칠은 model로 부른다');
assert(/'Olaf_Base_W_buf_blood', 'bone', \{ bone: 'R_weapon'/.test(src) && /'Olaf_Base_R_buff_weap', 'bone', \{ bone: 'L_weapon'/.test(src), 'W·R: 무기 뼈 둘에 붙인다');
// 도끼: 모델의 무기 뼈 삼각형으로 만들고 온라인은 같은 메서드로 만든다
assert(/r_weapon/.test(src) && /boneInverses\[bi\]/.test(src), '도끼: 모델의 R_weapon 뼈 삼각형을 떼어 낸다');
assert(/netMirror\(outer, \{ via: \[this, '_olafMakeAxe'\] \}\)/.test(src), '도끼: 온라인 참가자 쪽도 같은 메서드로 만든다');
// 빌드 목록·온라인·평타
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/olaf_lol_vfx.js') > files.indexOf('src/champions/olaf.js'), '빌드 목록: olaf_lol_vfx.js가 olaf.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['olafLolFxNet', 'play'\]/.test(net) && /\['olafLolFxNet', 'stop'\]/.test(net) && /olafLolFxNet: typeof olafLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 olafLolFxNet.play/stop');
assert(/this\._olafOnBasicAttackHit\(target, isCritical\)/.test(read('src/core/controller_combat.js')), '평타: 적중 이펙트(치명타 구분)');
const rt = read('src/champions/olaf_lol_vfx.js');
assert(/assets\/lolvfx\/data\/olaf_skin0\.json/.test(rt) && /championId !== 'olaf'/.test(rt) && !/liss/i.test(rt), '재생 모듈: 올라프 데이터·이름만 쓴다');
console.log(`\n${pass}개 통과`);
