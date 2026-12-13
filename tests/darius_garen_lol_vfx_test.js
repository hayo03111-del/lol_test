// 197차: 다리우스·가렌 원작 형식 이펙트 - 데이터(다른 스킨 정의를 기본 텍스처로 옮긴 것)·재생 모듈이 부르는 이름·텍스처·메시 근사·
// 빌드 목록·온라인 복제·예전 이펙트로 돌아가는 길.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
const net = read('src/net/net_session.js');
const meshes = read('src/vfx/lol_vfx_meshes.js');

for (const [champ, minDefs, minCalls] of [['darius', 20, 15], ['garen', 3, 3]]) {
  const Champ = champ[0].toUpperCase() + champ.slice(1);
  const d = JSON.parse(read(`assets/lolvfx/data/${champ}_skin0.json`));
  const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
  const names = new Set(sys.map((v) => v.particleName));
  assert(sys.length >= minDefs, `${champ}: 정의 ${sys.length}개`);
  assert(sys.every((v) => new RegExp(`^${Champ}_Base_`).test(v.particleName) && v.particlePath.includes('/Skin0/')), `${champ}: 이름·경로가 모두 기본 스킨(Base·Skin0)`);
  assert(!/Skin0[1-9]|Skin[1-9]\d*_|Steel|NorseKing|Lightning/i.test(JSON.stringify(d.vfx).replace(/"portedFrom":"skin\d+"/g, '')), `${champ}: 스킨 전용 이름·텍스처가 남지 않았다`);
  // 쓰는 텍스처가 모두 저장소에 있다
  const tex = new Set((JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []));
  const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
  assert(tex.size >= 8 && noFile.length === 0, `${champ}: 텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
  // 메시는 모두 근사 모양이 있다
  const mesh = new Set((JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.scb"/gi) || []).map((m) => m.slice(1, -1).split('/').pop().replace(/\.scb$/i, '').toLowerCase()));
  const noShape = [...mesh].filter((m) => !new RegExp(`\\b${m}: `).test(meshes));
  assert(noShape.length === 0, `${champ}: 메시 ${mesh.size}개가 모두 근사 모양이 있다${noShape.length ? ' - 없음: ' + noShape.join(',') : ''}`);
  // 재생 모듈이 부르는 이름이 모두 데이터에 있다
  const rt = read(`src/champions/${champ}_lol_vfx.js`);
  const called = new Set([...rt.matchAll(new RegExp(`'(${Champ}_Base_[A-Za-z0-9_]+)'`, 'g'))].map((m) => m[1]));
  const missing = [...called].filter((n) => !names.has(n));
  assert(called.size >= minCalls && missing.length === 0, `${champ}: 재생 모듈이 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
  assert(new RegExp(`assets/lolvfx/data/${champ}_skin0\\.json`).test(rt) && new RegExp(`championId !== '${champ}'`).test(rt), `${champ}: 재생 모듈은 자기 데이터·자기 챔피언만`);
  // 예전 이펙트(_<champ>FxPlay)가 먼저 원작 형식을 부르고, 냈으면 건너뛴다
  assert(new RegExp(`typeof ${champ}LolKind === 'function' && ${champ}LolKind\\(this, kind`).test(read(`src/champions/${champ}_vfx.js`)), `${champ}: 예전 이펙트 함수가 원작 형식을 먼저 부른다`);
  assert(new RegExp(`${champ}LolVfxUpdate\\(c\\)`).test(read(`src/champions/${champ}.js`)), `${champ}: 매 프레임 갱신(데이터 미리 읽기)`);
  assert(files.indexOf(`src/champions/${champ}_lol_vfx.js`) > files.indexOf(`src/champions/${champ}_vfx.js`) && files.indexOf(`src/champions/${champ}_vfx.js`) >= 0, `${champ}: 빌드 목록에 재생 모듈`);
  assert(new RegExp(`\\['${champ}LolFxNet', 'play'\\]`).test(net) && new RegExp(`${champ}LolFxNet: typeof ${champ}LolFxNet`).test(net), `${champ}: 온라인 복제 목록`);
}
// 다리우스: Q 바깥 고리는 0.75초 기다리므로 시전 때(시전 고리와 함께) 낸다, W 도끼 재질 바꾸기는 기본 스킨 원작 정의
{
  const d = JSON.parse(read('assets/lolvfx/data/darius_skin0.json'));
  const q = Object.values(d.vfx).find((v) => v.particleName === 'Darius_Base_Q_Ring');
  assert(q.complexEmitterDefinitionData.some((e) => Math.abs((e.timeBeforeFirstEmission || 0) - 0.75) < 1e-3), '다리우스 Q_Ring: 원작 0.75초 기다림');
  assert(/qWindup: \(c\) => \{ const a = dariusLolPlay\(c, 'Darius_Base_Q_Ring_Windup'[^\n]*'Darius_Base_Q_Ring', 'unit'/.test(read('src/champions/darius_lol_vfx.js')), '다리우스 Q: 시전 고리와 바깥 고리를 시전 때 함께');
  const w3 = Object.values(d.vfx).find((v) => v.particleName === 'Darius_Base_W_weapon_03');
  assert(w3.portedFrom === 'skin0' && /darius_base_w_weapon_tex/i.test(JSON.stringify(w3)), '다리우스 W: 기본 스킨 원작 재질 바꾸기(도끼날만 붉은 몸 텍스처)');
  assert(/_dariusFxPlay\('ePull', [^\n]*, this\.root\.position\.clone\(\), target\)/.test(read('src/champions/darius.js')), '다리우스 E: 끌려오는 대상을 넘긴다(대상 몸에 붙임)');
}
// 가렌: R만 원작 형식(빛줄기·검·폭발을 적중 때 함께), 파란 번개는 뺐다
{
  const d = JSON.parse(read('assets/lolvfx/data/garen_skin0.json'));
  const names = Object.values(d.vfx).map((v) => v.particleName).sort();
  assert(names.join() === 'Garen_Base_R_Indicator,Garen_Base_R_Sword_Tar,Garen_Base_R_Tar_Impact', '가렌: R 정의 3개');
  const ems = Object.values(d.vfx).flatMap((v) => v.complexEmitterDefinitionData.map((e) => e.emitterName));
  assert(!ems.some((n) => /lightning|distort/i.test(n)), '가렌 R: 강철 군단 번개·화면 왜곡 에미터는 뺐다');
  const rt = read('src/champions/garen_lol_vfx.js');
  assert(/rImpact: \(c, pos\) =>[\s\S]{0,120}'Garen_Base_R_Indicator'[\s\S]{0,200}'Garen_Base_R_Sword_Tar'[\s\S]{0,200}'Garen_Base_R_Tar_Impact'/.test(rt), '가렌 R: 적중 때 빛줄기·검·폭발을 함께');
  assert(!/GAREN_LOL_KINDS = \{[\s\S]*\bq[A-Z]\w*:/.test(rt), '가렌 Q·W·E는 예전 이펙트 그대로(원작 형식으로 바꾸지 않음)');
}
console.log(`\n${pass}개 통과`);
