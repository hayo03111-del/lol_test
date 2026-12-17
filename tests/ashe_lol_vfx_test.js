// 172차: 애쉬 원작 형식 이펙트 - 손으로 쓴 정의 17개·텍스처·스킬 코드가 부르는 이름·애니메이션 이벤트·
// 화살 모양(원작 AA_ArrowText)·남는 이펙트 정리·온라인 복제.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/ashe_skin0.json'));
const P = 'Characters/Ashe/Skins/Skin0/Particles/';
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length === 17 && sys.every((v) => v.handAuthored === 1), `손으로 쓴 정의 ${sys.length}개`);
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/ashe.js');
const called = new Set([...src.matchAll(/'(Ashe_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 15 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
for (const k of ['BA_mis', 'BA_tar', 'BA_Crit_tar', 'freeze', 'Q_ready', 'Q_buf', 'Q_Buf_bow', 'Q_mis', 'Q_tar', 'W_mis', 'W_tar', 'E_mis', 'E_tar_explode', 'E_tar_linger', 'R_mis', 'R_tar'])
  assert(called.has('Ashe_Base_' + k), `스킬 코드가 ${k}를 부른다`);
// 애니메이션 이벤트(Spell1 다발 공격)
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Recall|Emote|Taunt|Death|Dance|Joke|Laugh/i.test(n));
const res = d.vfx['Characters/Ashe/Skins/Skin0/Resources'];
assert(ev.length >= 1 && ev.every((n) => names.has(n) || (res && res.resourceMap && d.vfx[res.resourceMap[n]])), `애니메이션 이벤트 ${ev.length}개가 이름표를 거쳐 데이터에 있다`);
// 텍스처는 모두 저장소에 있고, 안 쓰는 텍스처는 없다
const tex = new Set((JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []).map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')));
const noFile = [...tex].filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 20 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
const dir = 'assets/lolvfx/assets/characters/ashe/skins/base/particles/';
// 256차: 다른 정의(에픽 몬스터 등)가 같은 원작 경로의 공용 텍스처를 쓰면 그쪽 것이다
const otherTex = new Set();
for (const f of fs.readdirSync(path.join(ROOT, 'assets/lolvfx/data'))) if (f.endsWith('.json') && !/^ashe/.test(f)) for (const t of (fs.readFileSync(path.join(ROOT, 'assets/lolvfx/data', f), 'utf8').match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || [])) otherTex.add('assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png'));
const extra = fs.readdirSync(path.join(ROOT, dir)).filter((f) => !tex.has(dir + f) && !otherTex.has(dir + f));
assert(extra.length === 0, `안 쓰는 텍스처가 없다${extra.length ? ' - ' + extra.join(',') : ''}`);
const ems = (n) => d.vfx[P + 'Ashe_Base_' + n].complexEmitterDefinitionData;
const emOf = (n, e) => ems(n).find((x) => x.emitterName === e);
assert(sys.every((v) => new Set(v.complexEmitterDefinitionData.map((e) => e.emitterName)).size === v.complexEmitterDefinitionData.length), '이펙트 안의 에미터 이름이 겹치지 않는다');
// 화살: 원작 AA_ArrowText의 왼쪽 반(얼음 화살)을 진행 방향으로 눕힌 판 - 화살촉이 앞
for (const [n, e] of [['BA_mis', 'Arrow'], ['Q_mis', 'Arrow'], ['W_mis', 'Arrow'], ['R_mis', 'Body']]) {
  const x = emOf(n, e);
  assert(x && /ashe_base_aa_arrowtext/i.test(x.texture) && x.texDiv[0] === 2 && x.startFrame === 0 && x.birthRotation0.constantValue[0] === 90 && x.birthRotation0.constantValue[2] === 0, `${n} ${e}: 화살 그림(화살촉이 앞)`);
}
assert(emOf('R_mis', 'Body').birthScale0.constantValue[1] >= 3 * emOf('BA_mis', 'Arrow').birthScale0.constantValue[1], 'R 수정화살은 평타 화살보다 훨씬 크다');
// 끌 때까지 남는 이펙트는 색이 일정하다(수명 -1이면 색 곡선의 처음 값만 쓰인다)
for (const [n, e] of [['freeze', 'Ground'], ['Q_ready', 'Glow'], ['Q_Buf_bow', 'Glow'], ['Q_Buf_bow', 'Core'], ['E_tar_linger', 'Glow']]) {
  const x = emOf(n, e), v = x.Color.dynamics.values;
  assert(x.particleLifetime.constantValue === -1 && v[0][3] > 0.2, `${n} ${e}는 남는 동안 처음부터 보인다`);
}
// 바닥 이펙트는 네모 모서리가 보이지 않는 둥근 텍스처
for (const [n, e] of [['freeze', 'Ground'], ['R_tar', 'Ground']]) assert(/common_frost_cloud_01/i.test(emOf(n, e).texture), `${n} ${e}는 둥근 서리 텍스처`);
// 스킬 코드
assert(/_asLolProjectile\(this, fp, 'Ashe_Base_Q_mis'\)/.test(src) && /_asLolProjectile\(this, wp, 'Ashe_Base_W_mis', adir\)/.test(src), 'Q 다발·W 화살은 실제 투사체를 따라간다');
assert(/'Ashe_Base_E_mis', 'path'[\s\S]{0,200}key: 'eMis'/.test(src) && /'Ashe_Base_E_tar_linger', 'fixed', \{[^}]*stopAfter: e\.visionDurationSec/.test(src), 'E 매는 같은 속도로 날고, 시야 동안 빛기둥이 남는다');
assert(/'Ashe_Base_R_mis', 'path'[\s\S]{0,200}steps: t\.speedSteps/.test(src) && /_asLolStop\(this, 'rMis', true\)/.test(src), 'R은 같은 계단식 속도로 날고 맞으면 끈다');
assert(/if \(!travel\.lol && travel\.vfxAccum >= 0\.05\)/.test(src), 'R: 원작 형식 이펙트면 예전 점 이펙트를 내지 않는다');
assert(/_asheFreezeFx/.test(src) && /getStatus\(t, 'asheFrostShot'\) \|\| getStatus\(t, 'asheFrostShotCrit'\)/.test(src), '서리 안개는 둔화에 딸려 있다(풀리면 끈다)');
assert(/'Ashe_Base_Q_ready', 'bone'/.test(src) && /_asLolStop\(this, 'qReady'\)/.test(src), 'Q 4중첩일 때만 활이 빛난다');
assert(/asheLolVfxTick\(this\)/.test(src), '애니메이션 이벤트를 매 프레임 확인한다');
const combat = read('src/core/controller_combat.js');
assert(/attackProjectileFx\(c, proj, crit\) \{ if \(typeof c\._asheBasicAttackFx === 'function'\) c\._asheBasicAttackFx\(proj, crit\)/.test(read('src/champions/ashe.js')) && /ah\.attackProjectileFx\(this, baProj, !!willCrit\)/.test(combat), '평타 화살·적중(치명타 구분)');
assert(/asheLolVfxActive\(\)\)\) vfx\.spawn\('basicAttack', originPos, dirToTarget\); \/\/ 172차/.test(read('src/champions/ashe.js')), 'Q 다발 공격 때 예전 주황 섬광을 내지 않는다');
assert(/_asheLolStopAll\(\)/.test(read('src/core/character_controller.js')) && /onDeath\(c\) \{[\s\S]{0,120}c\._asheLolStopAll\(\)/.test(read('src/champions/ashe.js')), '챔피언 교체·사망 때 남는 이펙트를 정리한다');
// 런타임
const rt = read('src/champions/ashe_lol_vfx.js');
for (const m of ['unit', 'model', 'bone', 'proj', 'path']) assert(rt.includes(`at === '${m}'`), `런타임 '${m}' 움직임`);
assert(/at === 'bone'[\s\S]{0,300}visible = \(\) => c\.root\.visible !== false/.test(rt), '뼈에 붙은 이펙트는 애쉬가 안 보이면(수풀·안개) 그리지 않는다');
assert(/delete m\[key\]/.test(rt) && /return !!asheLolFxNet\.play\(/.test(rt), '끈 이펙트의 이름표를 지우고, 실제로 만들었을 때만 성공');
const man = read('src/build_manifest.json');
assert(man.indexOf('src/champions/ashe_lol_vfx.js') > man.indexOf('src/champions/ashe.js'), '빌드 목록에 ashe_lol_vfx.js(ashe.js 뒤)');
const net = read('src/net/net_session.js');
assert(/\['asheLolFxNet', 'play'\], \['asheLolFxNet', 'stop'\]/.test(net) && /asheLolFxNet: typeof asheLolFxNet/.test(net), '온라인 복제(asheLolFxNet.play/stop)');
// 173차 검토
const rb = emOf('R_mis', 'Body');
assert(rb.EmitterPosition && rb.EmitterPosition.constantValue[2] + rb.birthScale0.constantValue[1] <= 60, 'R 수정화살 화살촉 끝이 판정 위치 근처(맞을 때 대상에 파고들지 않게)');
assert(/_asLolStop\(this, 'rMis', true\)/.test(src), 'R이 맞는 순간 화살을 바로 지운다');
console.log(`\n${pass} passed`);
