/* nautilus_lol_vfx.js — 170차: 노틸러스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(모데카이저·아리와 같은 구조)
 * 데이터: assets/lolvfx/data/nautilus_skin0.json (tools/nautilus_vfx_authored.py)
 *   - 원작 정의 4개(CommunityDragon skins/skin0.bin): Q 닻 날아감(Q_mis)·대상에 박힌 닻줄(Q_mis_tar)·벽에 박힘(Q_impact_miss), W 보호막(W_shield).
 *   - 손으로 쓴 정의(원작 이름·원작 텍스처, 공식 영상 보고 맞춤): 평타·패시브, Q 적중·흙먼지, W 시전·눈빛·적중, E 폭발, R 표식·충격파·폭발.
 *   - 닻: 원작 메시(.scb)가 공개되지 않아, 게임 모델(nautilus.glb)의 닻 부분을 떼어 날아가는 닻으로 그린다(nautLolAnchorMesh).
 * 온라인: nautilusLolFxNet.play/stop/anchor를 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 움직임은 값으로만 정한다(path·home).
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const NAUT_LOL_VFX_URL = 'assets/lolvfx/data/nautilus_skin0.json';
const nautLolVfx = { state: 'idle', promise: null, events: {} };
function nautLolVfxActive() { return nautLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function nautLolVfxLoad() {
  if (nautLolVfx.promise) return nautLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  nautLolVfx.state = 'loading';
  nautLolVfx.promise = fetch(NAUT_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    nautLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    nautLolVfx.state = 'ready';
    console.log('[Nautilus VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { nautLolVfx.state = 'failed'; console.warn('[Nautilus VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return nautLolVfx.promise;
}
function nautLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._nautLolBones || (c._nautLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _nautLolZ = new THREE.Vector3(0, 0, 1);
function _nautLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_nautLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
function _nautLolUnitPos(u, h) { const p = (typeof getWorldPosition === 'function' && getWorldPosition(u)) || (u.root || u.mesh || {}).position; return p ? p.clone().setY((u.root || u.mesh).position.y + (h || 0)) : null; }
// 닻줄이 이어지는 노틸러스 손(오른손 뼈, 없으면 가슴 높이)
function nautLolHandPos(c) {
  const b = nautLolBone(c, 'R_Hand');
  if (b) return b.getWorldPosition(new THREE.Vector3());
  return c.root.position.clone().setY(c.root.position.y + BASE_UNIT * 0.55);
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 노틸러스를 따라감) | 'bone'(애니메이션 이벤트 뼈) | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.dir로 opts.speed(월드/초)로 opts.length까지 - Q 닻)
//   | 'home'(opts.position에서 opts.unit 쪽으로: 처음 속도 opts.speed, 가속 opts.accel(월드/초²) - 닿으면 꺼짐. R 충격파)
//   opts.beam = 'hand'면 빔(닻줄)의 끝이 노틸러스 손이다.
function nautLolFx(c, name, at = 'unit', opts = {}) {
  if (!nautLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._nautEnd) { sys._nautEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _nautLolDirQuat(opts.dir) : null;
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') { // 못 찾거나 몸 기준 뼈면 발밑·몸 방향
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : nautLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      attachModel = c.model || null;
      visible = () => c.root.visible !== false; // 171차: 수풀·전장의 안개로 노틸러스가 안 보이면 눈빛·휘두름 궤적도 그리지 않는다
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _nautLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v = opts.speed || lolRangeToWorld(2000), len = opts.length || lolRangeToWorld(1100), t0 = performance.now(), p = new THREE.Vector3();
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, v * (performance.now() - t0) / 1000)), quaternion: q });
    } else if (at === 'home') {
      const p = (opts.position || c.root.position).clone(), q = new THREE.Quaternion(), to = new THREE.Vector3();
      let v = opts.speed || lolRangeToWorld(275), last = performance.now(), done = false;
      const acc = opts.accel || 0, t0 = last;
      attach = () => {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        const home = _nautLolUnitPos(u, opts.height || 0);
        if (!done && home) {
          v += acc * dt;
          to.subVectors(home, p).setY(0); const dist = to.length(), step = v * dt;
          if (dist > 1e-6) { q.copy(_nautLolDirQuat(to)); p.addScaledVector(to.multiplyScalar(1 / dist), Math.min(dist, step)); }
          if (dist - step <= lolRangeToWorld(20) || now - t0 > 8000) { done = true; end(); }
        } else if (!home) end();
        return { position: p, quaternion: q };
      };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _nautLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const target = opts.beam === 'hand' ? () => nautLolHandPos(c) : null;
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject, target });
    if (s && opts.stopAfter > 0) c._champTimeout(() => { s.stop(false); if (opts.key && c._nautLolKeyed && c._nautLolKeyed[opts.key] === s) delete c._nautLolKeyed[opts.key]; }, opts.stopAfter * 1000); // 204차: 저절로 꺼진 이펙트의 이름표도 지운다
    if (s && opts.key) { const m = c._nautLolKeyed || (c._nautLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Nautilus VFX] 이펙트 오류(무시):', name, err); return null; }
}
// 게임 모델의 닻(재질 'anchor' 중 Weapon 뼈에 붙은 삼각형)을 묶인 자세에서 떼어 낸 모양. 머리(갈고리)가 앞(-Y → 진행 방향), 고리가 뒤.
//   원작 Q_mis의 닻 메시(Nautilus_Base_Q_anchor.scb)는 공개되지 않아 대신 쓴다 - 원작 닻과 같은 모델·텍스처다.
function _nautLolAnchorParts(c) {
  if (!c || !c.model) return null;
  if (c._nautLolAnchor !== undefined) return c._nautLolAnchor;
  let sm = null; c.model.traverse((o) => { if (!sm && o.isSkinnedMesh && o.material && o.material.name === 'anchor') sm = o; });
  c._nautLolAnchor = null;
  if (!sm || !sm.geometry.index || !sm.skeleton) return null;
  const g = sm.geometry, idx = g.index.array, P = g.attributes.position, UV = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const jw = sm.skeleton.bones.findIndex((b) => b.name === 'Weapon');
  if (jw < 0 || !SI || !SW) return null;
  const comp = (A, i, k) => (k === 0 ? A.getX(i) : k === 1 ? A.getY(i) : k === 2 ? A.getZ(i) : A.getW(i));
  const isW = (i) => { let b = 0; for (let k = 1; k < 4; k++) if (comp(SW, i, k) > comp(SW, i, b)) b = k; return comp(SI, i, b) === jw; };
  const M = new THREE.Matrix4().copy(sm.skeleton.boneInverses[jw]).multiply(sm.bindMatrix), v = new THREE.Vector3();
  const pos = [], uv = [];
  for (let t = 0; t + 2 < idx.length; t += 3) {
    if (!isW(idx[t]) || !isW(idx[t + 1]) || !isW(idx[t + 2])) continue;
    for (let k = 0; k < 3; k++) { const i = idx[t + k]; v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z); if (UV) uv.push(UV.getX(i), UV.getY(i)); }
  }
  if (!pos.length) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  if (uv.length) geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0); // 머리 끝(-Y)을 원점으로: 닻이 맞는 자리 = 머리 끝
  geo.computeVertexNormals();
  const mat = sm.material.clone();
  c._nautLolAnchor = { geo, mat, mesh: sm };
  return c._nautLolAnchor;
}
// 날아가는 닻 하나(THREE.Group). 방향은 nautLolAnchorPose로 맞춘다.
function nautLolAnchorMesh(c) {
  const a = _nautLolAnchorParts(c);
  if (!a) return null;
  const g = new THREE.Group(), m = new THREE.Mesh(a.geo, a.mat);
  m.rotation.x = Math.PI / 2; // 닻 판을 눕힌다(모델 -Y 머리 → -Z)
  m.scale.setScalar(a.mesh.getWorldScale(new THREE.Vector3()).x || 1); // 모델과 같은 크기
  m.position.y = BASE_UNIT * 0.35; // 땅 위로 조금 띄운다(공식 Q1 영상 - 닻이 무릎 높이로 날아간다)
  g.add(m);
  g.userData.nautAnchor = true;
  return g;
}
// 닻 머리를 dir(진행 방향)으로 향하게 at에 둔다
function nautLolAnchorPose(g, at, dir) {
  if (!g || !at) return;
  g.position.set(at.x, at.y || 0, at.z);
  const d = new THREE.Vector3(dir.x, 0, dir.z);
  if (d.lengthSq() > 1e-8) g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d.normalize());
}
// 손에 든 닻(모델의 닻 재질)을 숨기거나 다시 보인다 - 원작도 Q로 닻을 던지는 동안 손의 닻을 숨긴다
function nautLolHideHeldAnchor(c, hide) {
  const a = _nautLolAnchorParts(c);
  if (a && a.mesh) a.mesh.visible = !hide;
}
const nautilusLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!nautLolVfxActive()) { nautLolVfxLoad().then((ok) => { if (ok) nautLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return nautLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._nautLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
  anchor(c, hide) { if (c) nautLolHideHeldAnchor(c, !!hide); return true; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function nautLolPlay(c, name, at, opts) {
  nautLolVfxLoad();
  if (!nautLolVfxActive()) return false;
  return !!nautilusLolFxNet.play(c, name, at, opts || {});
}
function nautLolStop(c, key, hard) { if (nautLolVfxActive() && c && c._nautLolKeyed && c._nautLolKeyed[key]) nautilusLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 Attack1~4·패시브 Passive: 휘두름 궤적, E Spell3: 발밑 물결, R Spell4: 내려찍기 궤적.
//   각 화면이 자기 애니메이션으로 내므로 보내지 않는다.
function nautLolVfxTick(c) {
  if (!c || c.championId !== 'nautilus') return;
  nautLolVfxLoad();
  if (!nautLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._nautLolClip && act === c._nautLolAct && t + 1e-4 < (c._nautLolT || 0);
  const changed = clip !== c._nautLolClip || act !== c._nautLolAct;
  c._nautLolClip = clip; c._nautLolAct = act; c._nautLolT = t;
  if (!changed && !restarted) return;
  const list = nautLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._nautLolClipToken = (c._nautLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|taunt|joke|dance|laugh|death|_sfx/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._nautLolClipToken === token) nautLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.nautLolVfxActive = nautLolVfxActive; window.nautLolVfxLoad = nautLolVfxLoad; window.nautLolFx = nautLolFx; } // 점검 도구용
