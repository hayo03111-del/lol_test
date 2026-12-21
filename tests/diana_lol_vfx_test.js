// 261차: 다이애나 원작 형식 이펙트 - 데이터(원작 정의 31개 + 아군용 범위 표시 1개)·스킬 코드가 부르는 이름·텍스처·메시·온라인 복제·애니메이션 이벤트,
// 옛 스킬 순서 이름(E = R_Dash_Start, R = E_Cas·R_explosion), 원작 몸 메시(R_Cas_Mesh.skn), 데이터를 못 읽을 때 단순 도형.
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/diana_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
const orig = sys.filter((v) => !v.authored);
assert(orig.length === 31, `원작 정의 31개(32개 중 뼈 애니메이션 죽음 메시 1개 제외, 실제 ${orig.length})`);
const ally = sys.find((v) => v.particleName === 'Diana_Base_R_Indicator_Ally');
const red = sys.find((v) => v.particleName === 'Diana_Base_R_Indicator_Red');
const emN = (v) => (v.complexEmitterDefinitionData || []).map((e) => e.emitterName);
assert(sys.length === 32 && ally && ally.authored && red && !emN(ally).includes('TeamCircle-Red')
  && emN(ally).length === emN(red).length - 1, '아군용 R 범위 표시 = Indicator_Red에서 빨간 원(TeamCircle-Red)만 뺀 사본');
assert(!names.has('Diana_Base_Death_Mesh'), '죽음 몸 메시(뼈 애니메이션)는 뺐다');
const src = read('src/champions/diana.js') + read('src/champions/diana_lol_vfx.js');
const called = new Set([...src.matchAll(/'(Diana_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 20 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 옛 스킬 순서 이름: E(월광 쇄도) 코드 안에 R_Dash_Start, R(달빛 낙하) 코드 안에 E_Cas·R_explosion
const eSrc = read('src/champions/diana.js').split('_dianaCastE = function')[1].split('/* ---------------- R')[0];
const rSrc = read('src/champions/diana.js').split('_dianaCastR = function')[1].split('/* ---------------- 매 프레임')[0];
assert(/Diana_Base_R_Dash_Start/.test(eSrc) && /Diana_Base_R_Tar/.test(eSrc) && !/Diana_Base_E_/.test(eSrc), 'E는 옛 R 이름(R_Dash_Start·R_Tar)을 쓴다');
assert(/Diana_Base_E_Cas/.test(rSrc) && /Diana_Base_E_Tar/.test(rSrc) && /Diana_Base_R_explosion/.test(rSrc) && /Diana_Base_R_Cas/.test(rSrc), 'R은 끌어당김 E_Cas·E_Tar와 달빛 R_Cas·R_explosion을 쓴다');
assert(/'Diana_Base_R_Indicator_Red'[^)]*only: 'enemy'/.test(rSrc), 'R 범위 표시(Indicator_Red)는 적 화면에서만');
// 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 85 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.slice(0, 8).join(',') : ''}`);
// 메시: 모두 모양이 있고, R_Cas_Mesh.skn은 원작 OBJ
const ctx = vm.createContext({ console });
vm.runInContext(read('src/vfx/lol_vfx_mesh_data.js') + read('src/vfx/lol_vfx_meshes.js') + ';this.shape = lolVfxMeshShape;', ctx);
const meshes = new Set((JSON.stringify(d.vfx).match(/[A-Za-z0-9_]+\.(scb|skn)/gi) || []));
const unreg = [...meshes].filter((m) => !ctx.shape(m));
assert(meshes.size >= 12 && unreg.length === 0, `메시 ${meshes.size}개의 모양이 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
const body = ctx.shape('Diana_Base_R_Cas_Mesh.skn');
const ys = body.pos.map((p) => p[1]);
assert(body.original && body.pos.length === 6956 && Math.max(...ys) > 160 && Math.max(...ys) < 175, '원작 몸 메시(꼭짓점 6956, 키 약 169)');
const r = ctx.shape('Diana_Base_R_Ult_Praxis_Fire.scb'), xs = r.pos.map((p) => Math.abs(p[0])), zs = r.pos.map((p) => Math.abs(p[2]));
assert(Math.abs(Math.max(...xs) * 2.8 - 475) < 2 && Math.abs(Math.max(...zs) * 2.226 - 475) < 2, 'R 달빛 벽: 원작 배율(2.8, 2.226)을 곱하면 두 방향 모두 R 반경 475');
// 애니메이션 이벤트: 평타 1·2·3 휘두름·바닥 무늬, 죽음 - 정의 없는 이벤트는 뺐다
const ev = d.animEvents;
assert(['Attack1', 'Attack2', 'Attack3'].every((k) => ev[k] && ev[k].some((e) => /^Diana_Base_BA\d$/.test(e[0])) && ev[k].some((e) => /_Decal$/.test(e[0]))), '평타 1·2·3: 휘두름과 바닥 무늬 이벤트');
assert(Object.values(ev).flat().every((e) => names.has(e[0])), '이벤트는 모두 정의가 있다(Q_Swipe_01·E_MeshOverlay·귀환은 정의 미공개라 뺐다)');
// 빌드 목록·온라인
const files = JSON.parse(read('src/build_manifest.json'));
const list = files.files || files.sources || Object.values(files).find(Array.isArray) || [];
assert(list.indexOf('src/champions/diana_lol_vfx.js') > list.indexOf('src/champions/diana.js'), '빌드 목록: diana_lol_vfx.js가 diana.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['dianaLolFxNet', 'play'\]/.test(net) && /\['dianaLolFxNet', 'stop'\]/.test(net) && /dianaLolFxNet: typeof dianaLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 dianaLolFxNet.play/stop');
// 데이터를 못 읽으면 단순 도형(260차) - 모든 단순 도형 생성은 원작 이펙트 실패 쪽에만
const ds = read('src/champions/diana.js');
assert(/if \(!_dianaLolLocal\(this, 'Diana_Base_Q_Trail'[\s\S]{0,300}_dianaMakeOrb/.test(ds) && /if \(!_dianaLolLocal\(this, 'Diana_Base_W_Orb'[\s\S]{0,120}_dianaMakeOrb/.test(ds), '검기·구체: 원작 이펙트가 없을 때만 단순 구');
// 262차: Q 검기 꼬리를 공식 Q1 영상처럼 가늘게 - 꼬리 해석(다이애나 Q 꼬리만 켠다, 다른 챔피언은 원작 문서 규칙 그대로)
assert(/DIANA_Q_TRAIL_RULES = \{ trailFullWidth: true, subStepRot: true \}/.test(ds)
  && /'Diana_Base_Q_Trail', 'track', \{[^}]*trackDist: \(\) => a\.traveled, trackPathAt: \(d\) => _dianaPathAt\(a\.path, d\), spawnOpts: DIANA_Q_TRAIL_RULES/.test(ds), 'Q 꼬리: 전체 폭 해석·단계 안 방향 보간·경로 위 입자');
const eng = read('src/vfx/lol_vfx_engine.js');
assert(/const wk = this\.system\.opts\.trailFullWidth \? 0\.5 : 1, wa = A\.scale\[0\] \* wk/.test(eng), '엔진: trailFullWidth면 반폭 = 크기 / 2(기본은 원작 문서: 반폭 = 크기)');
assert(/sys\.opts\.subStepRot && prevSysRot && f < 1 \? lolVfxMat3Slerp\(prevSysRot, sys\.rot, f\)/.test(eng) && /sys\.opts\.subStepPos && prevSysPos && f < 1 \? sys\.opts\.subStepPos\(f\)/.test(eng), '엔진: subStepRot·subStepPos는 켠 시스템에만');
assert(/trailU\(p, distAlong\) \{ const tx = \(p\.tiling \|\| \[0\]\)\[0\]; if \(!\(tx > 0\)\) return 0;/.test(eng) && !/trailStretchU|__lolTrailFullAll/.test(eng + ds), '엔진: 반복 길이가 없는 꼬리는 원작 문서대로 u = 0(텍스처 늘이기·전체 전환 스위치 없음)');
const vctx = vm.createContext({});
vm.runInContext(read('src/vfx/lol_vfx_values.js').replace(/^const /gm, 'var ') + ';this.slerp = lolVfxMat3Slerp;', vctx);
const ry = (t) => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)];
const mid = vctx.slerp(ry(0.2), ry(1.4), 0.25), want = ry(0.5);
assert(mid.every((x, i) => Math.abs(x - want[i]) < 1e-9) && vctx.slerp(ry(0.3), ry(0.3), 0.5).every((x, i) => Math.abs(x - ry(0.3)[i]) < 1e-12), '회전 보간: 0.2 → 1.4 라디안의 1/4 = 0.5 라디안');
console.log(`\n${pass}개 통과`);
