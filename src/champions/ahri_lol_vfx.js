/* ahri_lol_vfx.js — 163차: 아리 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(이즈리얼 ezreal_lol_vfx.js와 같은 구조)
 * 데이터: assets/lolvfx/data/ahri_skin0.json (tools/ahri_vfx_authored.py)
 *   - 아리도 원작 정의가 공개되지 않아, 원작 이름표·텍스처·애니메이션 이벤트에 공식 스킬 영상을 보고 손으로 쓴 에미터를 붙였다.
 *   - 평타 탄·적중, Q 구슬(나감·돌아옴)·적중 2종, W 시전·여우불(돎·날아감)·적중, E 탄·적중·매혹 중, R 출발·돌진 꼬리·탄환·적중·재사용 대기,
 *     패시브 정기(대상 → 아리)·회복.
 * 온라인: ahriLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 움직임은 함수 대신 값으로만 정한다
 *   (path·home·orbit) - 참가자 화면이 같은 값으로 같은 길을 그린다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const AHRI_LOL_VFX_URL = 'assets/lolvfx/data/ahri_skin0.json';
const ahriLolVfx = { state: 'idle', promise: null, events: {} };
function ahriLolVfxActive() { return ahriLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function ahriLolVfxLoad() {
  if (ahriLolVfx.promise) return ahriLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  ahriLolVfx.state = 'loading';
  ahriLolVfx.promise = fetch(AHRI_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    ahriLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    ahriLolVfx.state = 'ready';
    console.log('[Ahri VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { ahriLolVfx.state = 'failed'; console.warn('[Ahri VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return ahriLolVfx.promise;
}
function ahriLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._ahriLolBones || (c._ahriLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _ahriLolZ = new THREE.Vector3(0, 0, 1);
function _ahriLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_ahriLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
function _ahriLolUnitPos(u, h) { const p = (typeof getWorldPosition === 'function' && getWorldPosition(u)) || (u.root || u.mesh || {}).position; return p ? p.clone().setY((u.root || u.mesh).position.y + (h || 0)) : null; }
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 아리를 따라감) | 'bone'(애니메이션 이벤트 뼈) | 'proj'(투사체를 따라감) | 'fixed'(opts.position·opts.dir)
//   | 'path'(opts.position에서 opts.dir로 opts.speed(월드/초)로 opts.length까지 - Q 나감·E 탄)
//   | 'home'(opts.position에서 opts.unit(없으면 아리) 높이 opts.height로 날아감: 속도 opts.speed, 가속 opts.accel, 최고 opts.speedMax - 닿으면 꺼짐. Q 돌아옴·패시브 정기)
//   | 'orbit'(아리 둘레 반지름 opts.radius, 높이 opts.height, 처음 각 opts.angle, 각속도 opts.angVel(라디안/초) - W 여우불)
function ahriLolFx(c, name, at = 'unit', opts = {}) {
  if (!ahriLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._ahEnd) { sys._ahEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') { // 못 찾거나 바닥 뼈면 아리 발밑
      const b = /^(true_world|root)$|ground_loc/i.test(opts.bone || '') ? null : ahriLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
    } else if (at === 'proj') { // 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _ahriLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) { last.copy(p); seen = true; } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _ahriLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v = opts.speed || lolRangeToWorld(1550), len = opts.length || lolRangeToWorld(900), t0 = performance.now(), p = new THREE.Vector3();
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, v * (performance.now() - t0) / 1000)), quaternion: q });
    } else if (at === 'home') {
      const p = (opts.position || c.root.position).clone(), q = new THREE.Quaternion(), to = new THREE.Vector3();
      let v = opts.speed || lolRangeToWorld(60), last = performance.now(), done = false;
      const acc = opts.accel || 0, vmax = opts.speedMax || Math.max(v, lolRangeToWorld(2600)), t0 = last;
      attach = () => {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now;
        const home = _ahriLolUnitPos(u, opts.height || 0);
        if (!done && home) {
          v = Math.min(vmax, v + acc * dt);
          to.subVectors(home, p); const dist = to.length(), step = v * dt;
          if (dist > 1e-6) { q.copy(_ahriLolDirQuat(to)); p.addScaledVector(to.multiplyScalar(1 / dist), Math.min(dist, step)); }
          if (dist - step <= lolRangeToWorld(30) || now - t0 > 6000) { done = true; end(); }
        } else if (!home) end();
        return { position: p, quaternion: q };
      };
    } else if (at === 'orbit') {
      const r = opts.radius || lolRangeToWorld(150), h = opts.height || 0, a0 = opts.angle || 0, w = opts.angVel || 2.6, t0 = performance.now(), p = new THREE.Vector3();
      attach = () => { const a = a0 + w * (performance.now() - t0) / 1000; p.set(c.root.position.x + Math.cos(a) * r, c.root.position.y + h, c.root.position.z + Math.sin(a) * r); return { position: p, quaternion: c.root.quaternion }; };
      visible = () => c.root.visible !== false;
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _ahriLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._ahriLolKeyed || (c._ahriLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Ahri VFX] 이펙트 오류(무시):', name, err); return null; }
}
const ahriLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!ahriLolVfxActive()) { ahriLolVfxLoad().then((ok) => { if (ok) ahriLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return ahriLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._ahriLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function ahriLolPlay(c, name, at, opts) {
  ahriLolVfxLoad();
  if (!ahriLolVfxActive()) return false;
  return !!ahriLolFxNet.play(c, name, at, opts || {}); // 165차: 만들지 못했으면 false(숨긴 구슬·하트 대신 예전 이펙트가 나온다)
}
function ahriLolStop(c, key, hard) { if (ahriLolVfxActive() && c && c._ahriLolKeyed && c._ahriLolKeyed[key]) ahriLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 Attack*: 손끝 섬광, Q Spell1: 시전 빛·구슬 빛, E Spell3_*: 하트 빛.
//   각 화면이 자기 애니메이션으로 내므로 보내지 않는다.
function ahriLolVfxTick(c) {
  if (!c || c.championId !== 'ahri') return;
  ahriLolVfxLoad();
  if (!ahriLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._ahriLolClip && act === c._ahriLolAct && t + 1e-4 < (c._ahriLolT || 0);
  const changed = clip !== c._ahriLolClip || act !== c._ahriLolAct;
  c._ahriLolClip = clip; c._ahriLolAct = act; c._ahriLolT = t;
  if (!changed && !restarted) return;
  const list = ahriLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._ahriLolClipToken = (c._ahriLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|taunt|death|respawn/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._ahriLolClipToken === token) ahriLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.ahriLolVfxActive = ahriLolVfxActive; window.ahriLolVfxLoad = ahriLolVfxLoad; window.ahriLolFx = ahriLolFx; window.ahriLolBone = ahriLolBone; } // 점검 도구용
