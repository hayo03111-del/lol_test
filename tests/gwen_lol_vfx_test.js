// 161차: 그웬 원작 형식 이펙트 - 데이터(원작 정의 50개 + 애니메이션 이벤트)·스킬 코드가 부르는 이름·텍스처·근사 메시·빌린 메시 이름 분리·
// 온라인 복제·예전 단순 도형으로 돌아가기·W 안개 반경 배율·바닥 판 보정 규칙.
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/gwen_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => v.particleName));
assert(sys.length === 50, `원작 정의 50개(실제 ${sys.length})`);
// 스킬 코드가 부르는 이름(Gwen_Base_…)이 모두 데이터에 있다 - 'Gwen_Base_BA_Impact0' + n, 'Gwen_Base_R_Cast0' + (idx + 1) 같은 이어 붙인 이름도 펼쳐 본다
const src = read('src/champions/gwen.js');
const called = new Set([...src.matchAll(/'(Gwen_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
for (const n of [...called]) if (/0$/.test(n)) { called.delete(n); for (const k of [1, 2, 3]) called.add(n + k); }
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 25 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트(평타 휘두름·가위 궤적)가 가리키는 이펙트가 데이터에 있다(짧은 이름 Gwen_X → Gwen_Base_X)
const ev = Object.values(d.animEvents || {}).flat().map((x) => x[0]).filter((n) => !/Emote_|Homeguard/.test(n));
const evMissing = ev.filter((n) => !names.has(n.replace(/^Gwen_/, 'Gwen_Base_')));
assert(ev.length >= 10 && evMissing.length === 0, `애니메이션 이벤트 ${ev.length}개(평타·Q·W·R)가 데이터에 있다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
assert(['Attack1', 'Attack2', 'Attack3', 'Spell1_0'].every((k) => (d.animEvents[k] || []).length > 0), '평타 1~3·Q 클립에 원작 이펙트 이벤트가 있다');
// 텍스처가 모두 저장소에 있다
const tex = new Set(JSON.stringify(d.vfx).match(/"ASSETS\/[^"]+\.(tex|dds)"/gi) || []);
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size > 100 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.slice(0, 8).join(',') : ''}`);
// 스킬·평타에서 쓰는 메시는 모두 근사 모양이 있다(감정 표현·귀환 메시는 쓰지 않는다)
const meshSrc = read('src/vfx/lol_vfx_meshes.js');
const used = Object.fromEntries(Object.entries(d.vfx).filter(([k]) => !/Emote_|Z_Homeguard/.test(k)));
const meshes = new Set((JSON.stringify(used).match(/[A-Za-z0-9_]+\.scb/g) || []).map((m) => m.replace('.scb', '').toLowerCase()));
const unreg = [...meshes].filter((m) => !new RegExp(`\\b${m}:`).test(meshSrc));
assert(meshes.size >= 30 && unreg.length === 0, `메시 ${meshes.size}개의 모양이 있다${unreg.length ? ' - 없음: ' + unreg.join(',') : ''}`);
// 다른 챔피언 메시를 빌린 곳은 Gwen_Borrow_ 이름으로 분리(요네 W 휘두름 모양이 바뀌지 않게)
const borrowed = (JSON.stringify(d.vfx).match(/"mSimpleMeshName":"[^"]+"/g) || []).filter((m) => !/\/Gwen_[^/]*\.scb"$/.test(m));
assert(borrowed.length === 0, '그웬 데이터의 메시 이름은 모두 Gwen_… (빌린 메시는 Gwen_Borrow_…)');
assert(!/^\s*yone_base_w_swipe_mesh_(core|glow):/m.test(meshSrc), '요네 W 휘두름 메시 이름(yone_base_w_swipe_mesh_*)에는 모양을 새로 붙이지 않았다');
// 바닥 판 보정: 안개(W_Mist…)는 원작 크기 그대로, 나머지 바닥·눕힌 판은 반
const raw = (n, em) => d.vfx[Object.keys(d.vfx).find((k) => k.endsWith('/' + n))].complexEmitterDefinitionData.find((e) => e.emitterName === em);
assert(raw('Gwen_Base_W_MistArea', 'Floor_Bloom').birthScale0.constantValue[0] === 425, 'W 안개 바닥 빛은 원작 크기(425) 그대로');
assert(raw('Gwen_Base_Q_ATK_Q2', 'GroundSlashDirt').birthScale0.constantValue[0] === 175, 'Q 바닥 자국(바닥 판)은 반(350 → 175)');
assert(raw('Gwen_Base_Q_ATK_Q1', 'slash').birthScale0.constantValue[0] === 150, 'Q 눕힌 빛줄기(돌림 X 90°)도 반(300 → 150)');
assert(raw('Gwen_Base_R_Missile', 'NEEDLDMESH').EmitterPosition.constantValue[1] === 0, 'R 바늘 생성 높이 -170 → 0(땅속에 그려지지 않게)');
// 빌드 목록·온라인 복제
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/gwen_lol_vfx.js') > files.indexOf('src/champions/gwen.js'), '빌드 목록: gwen_lol_vfx.js가 gwen.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['gwenLolFxNet', 'play'\]/.test(net) && /\['gwenLolFxNet', 'stop'\]/.test(net) && /gwenLolFxNet: typeof gwenLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 gwenLolFxNet.play/stop');
// 원작 데이터를 못 읽으면 예전 단순 도형(Q 적중 빛·안개 원판·바늘 원기둥)
assert(/if \(!lolFx && typeof vfx !== 'undefined'\)/.test(src), 'Q: 원작 이펙트가 없을 때만 예전 적중 빛');
assert(/const mesh = lolOn \? this\._gwenFx\.mist : this\._gwenEnsureMistMesh\(\);[\s\S]{0,120}mesh\.visible = !lolOn;/.test(src), 'W: 원작 안개가 나오면 예전 원판을 숨기고, 없으면 그대로');
assert(/'Gwen_Base_R_Missile02' : 'Gwen_Base_R_Missile', 'path'[\s\S]{0,200}\)\) return;\s*\n\s*if \(typeof scene !== 'undefined'\)/.test(src), 'R: 원작 바늘이 나오면 예전 원기둥은 만들지 않는다');
// W 안개: 원작 모양은 반경 370(게임 데이터 ZoneRadius), 판정 반경에 맞춰 늘린다. 안개가 끝나면 지속 막을 바로 지운다.
assert(/const GWEN_LOL_MIST_RADIUS = 370;/.test(src) && /'Gwen_Base_W_MistArea', 'mist', \{ key: 'wMist', scale: w\.radius \/ GWEN_LOL_MIST_RADIUS \}/.test(src), 'W 안개 이펙트 배율 = 판정 반경 / 370');
assert(/_gwenLolStop\(this, 'wMist', true\)/.test(src) && /'Gwen_Base_W_MistArea_DecayVis'/.test(src), 'W 끝: 안개 막을 지우고 걷히는 이펙트');
assert(/s\.r = null; _gwenLolStop\(this, 'rBuff', false\);/.test(src), 'R 재시전 시간이 끝나면 남은 바늘 표시를 끈다');
// 런타임: 'mist'(안개 중심을 따라감)·'bone'(애니메이션 이벤트) 모드, 클립이 다시 시작돼도 이벤트를 낸다
const rt = read('src/champions/gwen_lol_vfx.js');
assert(/at === 'mist'/.test(rt) && /c\._gwen && c\._gwen\.mist/.test(rt), "런타임: 'mist' 모드는 this._gwen.mist(참가자에게도 가는 값)를 따라간다");
assert(/const restarted = clip === c\._gwenLolClip && act === c\._gwenLolAct && t \+ 1e-4 < \(c\._gwenLolT \|\| 0\);/.test(rt), '애니메이션 이벤트: 같은 클립을 다시 틀어도(연속 평타) 다시 낸다');
assert(/\/root\|ground_loc\/i\.test/.test(rt), '몸 기준 뼈(Doll_Root)는 그웬 몸 방향으로 붙인다');

// --- 근사 메시 모양: 엔진 없이 격자만 만들어 크기를 본다 ---
const vm = require('vm');
const ctx = vm.createContext({ Math, console });
vm.runInContext(read('src/vfx/lol_vfx_meshes.js') + '\nthis.S = LOL_VFX_MESH_SHAPES;', ctx);
const ext = (shape) => { const pts = shape.parts ? shape.parts.flatMap((g) => g.pos) : shape.pos; return { r: Math.max(...pts.map((p) => Math.hypot(p[0], p[2]))), zMax: Math.max(...pts.map((p) => p[2])) }; };
assert(Math.abs(ext(ctx.S.gwen_w_fullmesh()).r - 370) < 1, '안개 막(Gwen_W_FullMesh, 배율 1) 반경 370');
assert(Math.abs(ext(ctx.S.gwen_borrow_common_global_teamring_mesh()).r * 4.45 - 370) < 5, '안개 팀 고리(×4.45) 반경 약 370');
const q = ext(ctx.S.gwen_base_q_atk01_close());
assert(Math.abs(q.zMax * 2.7 - 515) < 15, `Q 가위 날(×2.7) 길이 약 515 = 판정 뒤 50 ~ 앞 465(실제 ${Math.round(q.zMax * 2.7)})`);
console.log(`\n${pass}개 통과`);
