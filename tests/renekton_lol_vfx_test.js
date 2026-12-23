// 190차: 레넥톤 원작 형식 이펙트 - 데이터(원작 정의 1개 + 손으로 쓴 것)·스킬 코드가 부르는 이름·애니메이션 이벤트 이름·텍스처·
// 빌드 목록·온라인 복제·평타 적중·엔진 텍스처 바꾸기(재질 덮어쓰기).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

const d = JSON.parse(read('assets/lolvfx/data/renekton_skin0.json'));
const sys = Object.values(d.vfx).filter((v) => v.__type === 'VfxSystemDefinitionData');
const names = new Set(sys.map((v) => (v.particleName || '').split('/').pop()));
const orig = sys.filter((v) => !v.handAuthored);
assert(orig.map((v) => v.particleName).join() === 'Renekton_Base_W_Weapon_Hot_01', 'W 칼 달구기 원작 정의 1개 그대로');
const hot = orig[0].complexEmitterDefinitionData;
const mo = hot.find((e) => e.emitterName === 'White_Weapon').materialOverrideDefinitions[0];
assert(/renekton_base_w_override\.tex$/.test(mo.baseTexture) && /trasition\.tex$/.test(mo.transitionTexture), 'W: 원작 재질 덮어쓰기(칼만 주황인 몸 텍스처 + 전환 텍스처)');
assert(hot.some((e) => e.emitterName === 'lines'), 'W: 원작 가시 줄(lines)');
assert(sys.length >= 18, `정의 ${sys.length}개`);
// 스킬 코드가 부르는 이름이 모두 데이터에 있다
const src = read('src/champions/renekton.js');
const called = new Set([...src.matchAll(/'(Renekton_Base_[A-Za-z0-9_]+)'/g)].map((m) => m[1]));
const missing = [...called].filter((n) => !names.has(n));
assert(called.size >= 13 && missing.length === 0, `스킬 코드가 부르는 이펙트 ${called.size}개가 모두 데이터에 있다${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
// 애니메이션 이벤트(원작 이름표)가 모두 정의로 이어진다
const res = Object.values(d.vfx).find((v) => v.resourceMap).resourceMap;
const evNames = new Set(Object.values(d.animEvents).flat().map((e) => e[0]));
const evMissing = [...evNames].filter((n) => !res[n] || !d.vfx[res[n]]);
assert(evNames.size >= 5 && evMissing.length === 0, `애니메이션 이벤트 ${evNames.size}개(평타·W 휘두르기, E 손 빛)가 모두 정의로 이어진다${evMissing.length ? ' - 없음: ' + evMissing.join(',') : ''}`);
// 쓰는 텍스처가 모두 저장소에 있다(재질 덮어쓰기 텍스처 포함)
const tex = new Set((JSON.stringify(d.vfx).match(/"(?:ASSETS|assets)\/[^"]+\.(tex|dds)"/g) || []));
const noFile = [...tex].map((t) => 'assets/lolvfx/' + t.slice(1, -1).toLowerCase().replace(/\.(tex|dds)$/, '.png')).filter((f) => !fs.existsSync(path.join(ROOT, f)));
assert(tex.size >= 20 && noFile.length === 0, `텍스처 ${tex.size}개가 모두 있다${noFile.length ? ' - 없음: ' + noFile.join(',') : ''}`);
// W: 몸 재질을 바꾸므로 model로, 가시 줄은 가슴 뼈에서. 친 뒤·시간이 지나면 바로 끈다
assert(/'Renekton_Base_W_Weapon_Hot_01', 'model', \{ key: 'wHot', bone:/.test(src), 'W: 칼 달구기는 model(+뼈)로 부른다');
assert(/_renektonLolStop\(this, 'wHot', true\)/.test(src), 'W: 강화 평타가 끝나면 칼 색을 바로 되돌린다');
// R: 원작 형식이 나오면 예전 보라 고리를 쓰지 않는다, 끝나면 끈다
assert(/if \(_renektonLol\(this, 'Renekton_Base_R_cas'[\s\S]{0,300}else this\._renekton\.rAuraVfx = vfx\.startRenektonRAura/.test(src), 'R: 원작 형식이 안 나올 때만 예전 보라 고리');
assert(/_renektonLolStop\(this, 'rBuf', false\)/.test(src) && /'Renekton_Base_R_end'/.test(src), 'R: 끝나면 지속 효과를 끄고 끝 연기');
// 빌드 목록·온라인·평타
const manifest = JSON.parse(read('src/build_manifest.json'));
const files = manifest.files || manifest.sources || Object.values(manifest).find(Array.isArray) || [];
assert(files.indexOf('src/champions/renekton_lol_vfx.js') > files.indexOf('src/champions/renekton.js'), '빌드 목록: renekton_lol_vfx.js가 renekton.js 뒤에 있다');
const net = read('src/net/net_session.js');
assert(/\['renektonLolFxNet', 'play'\]/.test(net) && /\['renektonLolFxNet', 'stop'\]/.test(net) && /renektonLolFxNet: typeof renektonLolFxNet/.test(net), '온라인 복제: NET_FX_METHODS에 renektonLolFxNet.play/stop');
assert(/c\._renektonOnBasicAttackHit\(target, ctx\.isCritical\)/.test(read('src/champions/renekton.js')), '평타: 적중 이펙트(치명타 구분)');
const rt = read('src/champions/renekton_lol_vfx.js');
assert(/assets\/lolvfx\/data\/renekton_skin0\.json/.test(rt) && /championId !== 'renekton'/.test(rt) && !/olaf|liss/i.test(rt), '재생 모듈: 레넥톤 데이터·이름만 쓴다');
assert(/spell2u: 'spell2b'/.test(rt), '재생 모듈: GLB 클립 Spell2U를 원작 이벤트 Spell2b로 잇는다');

// 엔진: 재질 덮어쓰기 - 덮어쓰기 텍스처에 내용이 있으면 몸 텍스처를 바꾸고(읽은 뒤에만), 완전히 투명하면 예전처럼 숨긴다(194차)
{
  const code = read('src/vfx/lol_vfx_attached.js');
  const start = code.indexOf('class LolVfxMaterialOverride');
  const body = code.slice(start, code.indexOf('\n}\n', start) + 2);
  let loaded = null; const loads = {};
  // 그림 흉내: 주소에 empty가 들어가면 알파 0, 아니면 알파 255
  const THREE = { SRGBColorSpace: 'srgb', TextureLoader: class { load(url, onLoad, _p, onErr) { const t = { url, userData: {}, image: { alpha: /empty/.test(url) ? 0 : 255 } }; loaded = loads[url] = () => onLoad && onLoad(t); loads[url + ':err'] = () => onErr && onErr(); return t; } } };
  const document = { createElement: () => { let img = null; return { getContext: () => ({ drawImage: (i) => { img = i; }, getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4).fill(img.alpha) }) }) }; } };
  const ctx = { THREE, document, Uint8ClampedArray }; vm.createContext(ctx);
  vm.runInContext(body + '\nthis.LolVfxMaterialOverride = LolVfxMaterialOverride;', ctx);
  const C = ctx.LolVfxMaterialOverride;
  const mkModel = () => { const mat = { map: 'orig' }; const mesh = { isSkinnedMesh: true, visible: true, userData: {}, material: mat }; return { mat, mesh, model: { userData: {}, traverse: (f) => f(mesh) } }; };
  const textures = { resolve: (p) => 'url:' + p };
  const a = mkModel();
  const ov = new C(a.model, { baseTexture: 'x/w_override.tex', transitionTexture: 'x/t.tex' }, textures);
  ov.set(true);
  assert(a.mat.map === 'orig' && a.mesh.visible, '텍스처 바꾸기: 다 읽기 전엔 원래 몸 그대로(검게 되지 않는다)');
  loaded(); ov.set(true);
  assert(a.mat.map && a.mat.map.url === 'url:x/w_override.tex' && a.mesh.visible, '텍스처 바꾸기: 읽은 뒤 몸 텍스처를 바꾸고 몸은 보인다');
  const ov2 = new C(a.model, { baseTexture: 'x/w_override.tex', transitionTexture: 'x/t.tex' }, textures); ov2.set(true); ov.set(false);
  assert(a.mat.map.url === 'url:x/w_override.tex', '텍스처 바꾸기: 겹친 것이 남아 있으면 유지(참조 수)');
  ov2.set(false);
  assert(a.mat.map === 'orig', '텍스처 바꾸기: 마지막 하나가 끝나면 원래 텍스처');
  const b = mkModel();
  const hide = new C(b.model, { baseTexture: 'x/empty.tex' }, textures); loads['url:x/empty.tex'](); hide.set(true);
  assert(!b.mesh.visible && b.mat.map === 'orig', '완전히 투명한 텍스처면 예전처럼 몸을 숨긴다(모데카이저·닐라)');
  hide.set(false);
  assert(b.mesh.visible, '숨긴 몸은 끝나면 되살린다');
  const c = mkModel();
  const copy = new C(c.model, { baseTexture: 'x/tx_cm_copy.tex' }, textures); loads['url:x/tx_cm_copy.tex'](); copy.set(true);
  assert(c.mesh.visible && c.mat.map.url === 'url:x/tx_cm_copy.tex', '전환 텍스처가 없어도 내용이 있으면 바꾼다(오공 W 분신)');
  copy.set(false);
  const d = mkModel();
  const bad = new C(d.model, { baseTexture: 'x/missing.tex' }, textures); loads['url:x/missing.tex:err'](); bad.set(true);
  assert(!d.mesh.visible, '텍스처를 못 읽으면 예전처럼 숨긴다');
  bad.set(false);
  const e = mkModel(); new C(e.model, {}, textures).set(true);
  assert(!e.mesh.visible, '덮어쓰기 텍스처가 없으면 숨긴다(세트)');
}
// 267차: 공식 영상 재대조(특히 R)와 분노 바 색
{
  const by = Object.fromEntries(sys.map((v) => [(v.particleName || '').split('/').pop(), v]));
  const ems = (n) => by[n].complexEmitterDefinitionData;
  const meshOf = (e) => (e.primitive && e.primitive.mMesh && e.primitive.mMesh.mSimpleMeshName || '');
  assert(['Ring', 'Ring2', 'Flash', 'Ripple'].every((n) => ems('Renekton_Base_R_cas').some((e) => e.emitterName === n)), '267차: R 시전 청록 고리 두 겹·섬광·무지개 물결');
  const sc = ems('Renekton_Base_R_buf').find((e) => e.emitterName === 'Scarab');
  assert(sc.numFrames === 4 && sc.frameRate > 0, '267차: R 풍뎅이 날갯짓(2×2 낱장을 넘긴다)');
  assert(ems('Renekton_Base_Q_cas_rage').every((e) => !e.primitive || e.primitive.__type !== 'VfxPrimitiveArbitraryQuad'), '267차: 분노 Q - 네모 판 없음');
  assert(/Renekton_Base_Q_Rage_Band/.test(meshOf(ems('Renekton_Base_Q_cas_rage').find((e) => e.emitterName === 'Fire'))) && /Q_Swirl_Disc/.test(meshOf(ems('Renekton_Base_Q_cas').find((e) => e.emitterName === 'Swirl'))), '267차: Q 소용돌이 원판·분노 불꽃 띠 메시');
  const meshes = read('src/vfx/lol_vfx_meshes.js');
  assert(/renekton_base_q_rage_band:/.test(meshes) && /renekton_base_q_swirl_disc:/.test(meshes), '267차: 근사 메시 둘');
  const hud = read('src/core/controller_post_class_helpers.js'), html = read('index.html');
  assert(/resourceMode = resourcePct >= 50 \? 'rage' : 'furyLow'/.test(hud), '267차: 머리 위 분노 바 - 50 미만 흰색, 50 이상 붉은색');
  assert(/classList\.toggle\('furyHigh', furyHigh\)/.test(hud) && /#mpFill\.fury\.furyHigh\{ background:url\('assets\/ux\/hud\/bar_red\.png'\)/.test(html)
    && /#mpFill\.fury\{ background:url\('assets\/ux\/hud\/bar_white\.png'\)/.test(html) && /cb-resfill\.furyLow\{background:url\(fhb_atlas\.png\) -3\.0px -131\.0px/.test(read('assets/ux/hpbar/fhb.css')), '267차: 아래 HUD 분노 바 흰색 → 50 이상 붉은색');
}
console.log(`\n${pass}개 통과`);
