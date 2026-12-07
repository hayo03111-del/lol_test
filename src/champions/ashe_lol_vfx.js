/* ashe_lol_vfx.js — 172차: 애쉬 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(아리·노틸러스와 같은 구조)
 * 데이터: assets/lolvfx/data/ashe_skin0.json (tools/ashe_vfx_authored.py)
 *   - 애쉬도 원작 정의가 공개되지 않아, 원작 이름표·텍스처·애니메이션 이벤트에 공식 스킬 영상을 보고 손으로 쓴 에미터를 붙였다.
 *   - 평타 화살·적중(치명타), 서리 화살 둔화, Q 준비·발동·활 빛·다발 화살·적중, W 화살·적중, E 매·도착·시야, R 수정화살·적중.
 * 온라인: asheLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 움직임은 값으로만 정한다(path).
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const ASHE_LOL_VFX_URL = 'assets/lolvfx/data/ashe_skin0.json';
const asheLolVfx = { state: 'idle', promise: null, events: {} };
function asheLolVfxActive() { return asheLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function asheLolVfxLoad() {
  if (asheLolVfx.promise) return asheLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  asheLolVfx.state = 'loading';
  asheLolVfx.promise = fetch(ASHE_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    asheLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    asheLolVfx.state = 'ready';
    console.log('[Ashe VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { asheLolVfx.state = 'failed'; console.warn('[Ashe VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return asheLolVfx.promise;
}
function asheLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._asheLolBones || (c._asheLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _asheLolZ = new THREE.Vector3(0, 0, 1);
function _asheLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_asheLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 애쉬를 따라감) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑) | 'proj'(투사체를 따라감)
//   | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.dir로 opts.length까지: 속도 opts.speed(월드/초), 또는 opts.steps(초마다 바뀌는 속도 - R)
function asheLolFx(c, name, at = 'unit', opts = {}) {
  if (!asheLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._asheEnd) { sys._asheEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : asheLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false; // 수풀·전장의 안개로 애쉬가 안 보이면 활 빛도 그리지 않는다
    } else if (at === 'proj') { // 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _asheLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen && !opts.dir) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_asheLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 화살은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _asheLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), steps = opts.steps || null;
      const v = opts.speed || lolRangeToWorld(1500);
      const dist = (t) => { // 지난 거리(월드): steps면 1초마다 다음 속도
        if (!steps || !steps.length) return v * t;
        let s = 0, k = 0;
        while (t > 0) { const dt = Math.min(1, t); s += steps[Math.min(steps.length - 1, k)] * dt; t -= dt; k++; }
        return s;
      };
      attach = () => { const s = dist((performance.now() - t0) / 1000); if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _asheLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._asheLolKeyed || (c._asheLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Ashe VFX] 이펙트 오류(무시):', name, err); return null; }
}
const asheLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!asheLolVfxActive()) { asheLolVfxLoad().then((ok) => { if (ok) asheLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return asheLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._asheLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function asheLolPlay(c, name, at, opts) {
  asheLolVfxLoad();
  if (!asheLolVfxActive()) return false;
  return !!asheLolFxNet.play(c, name, at, opts || {});
}
function asheLolStop(c, key, hard) { if (asheLolVfxActive() && c && c._asheLolKeyed && c._asheLolKeyed[key]) asheLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): Spell1(다발 공격) - 활 높이 빛. 각 화면이 자기 애니메이션으로 내므로 보내지 않는다.
function asheLolVfxTick(c) {
  if (!c || c.championId !== 'ashe') return;
  asheLolVfxLoad();
  if (!asheLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._asheLolClip && act === c._asheLolAct && t + 1e-4 < (c._asheLolT || 0);
  const changed = clip !== c._asheLolClip || act !== c._asheLolAct;
  c._asheLolClip = clip; c._asheLolAct = act; c._asheLolT = t;
  if (!changed && !restarted) return;
  const list = asheLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._asheLolClipToken = (c._asheLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|taunt|death|dance|joke|laugh/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._asheLolClipToken === token) asheLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.asheLolVfxActive = asheLolVfxActive; window.asheLolVfxLoad = asheLolVfxLoad; window.asheLolFx = asheLolFx; } // 점검 도구용
