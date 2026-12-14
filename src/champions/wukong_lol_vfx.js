/* wukong_lol_vfx.js — 192차: 오공 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(리산드라·세트와 같은 구조)
 * 데이터: assets/lolvfx/data/monkeyking_skin0.json (tools/wukong_vfx_authored.py)
 *   - 기본 스킨 정의는 공개되지 않아(여러 스킨 공용 bin 미공개) 스킨 5번 정의의 구조를 기본 스킨 텍스처로 바꾸고, 없는 것은 손으로 썼다.
 *   - 평타 휘두름·적중·치명타, Q 봉 강화·시전·적중·방어력 감소, W 시전 연기·분신 소멸, E 근두운·적중, R 회전·적중·공중에 뜸, 대기 구름.
 * 온라인: wukongLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 wukong.js의 단순 도형이 그대로 나온다.
 */
const WUKONG_LOL_VFX_URL = 'assets/lolvfx/data/monkeyking_skin0.json';
const wukongLolVfx = { state: 'idle', promise: null, events: {} };
function wukongLolVfxActive() { return wukongLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function wukongLolVfxLoad() {
  if (wukongLolVfx.promise) return wukongLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  wukongLolVfx.state = 'loading';
  wukongLolVfx.promise = fetch(WUKONG_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    wukongLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    wukongLolVfx.state = 'ready';
    console.log('[Wukong VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { wukongLolVfx.state = 'failed'; console.warn('[Wukong VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return wukongLolVfx.promise;
}
function wukongLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._wukongLolBones || (c._wukongLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _wukongLolZ = new THREE.Vector3(0, 0, 1);
function _wukongLolDirQuat(dir, fallback, yForward = false) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  const q = d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_wukongLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
  return yForward ? q.multiply(_wukongLolYFwd) : q;
}
// 이펙트의 +Y를 앞(진행 방향)으로 눕힌다
const _wukongLolYFwd = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 오공를 따라감 - model은 몸에 덧칠) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'proj'(opts.proj 투사체를 따라감) | 'fixed'(opts.position·opts.dir, opts.yForward면 이펙트의 +Y가 앞) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다)
function wukongLolFx(c, name, at = 'unit', opts = {}) {
  if (!wukongLolVfxActive() || !c || !c.root) return null;
  // 192차: 아군용·적용 이펙트가 따로 있는 것(W 시전·분신 사라짐) - 보는 사람 팀으로 고른다(온라인 참가자 쪽도 각자 고른다)
  if (opts.enemyName && opts.team && typeof controller !== 'undefined' && controller && controller.team && controller.team !== opts.team) name = opts.enemyName;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._wkEnd) { sys._wkEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _wukongLolDirQuat(opts.dir) : null;
      // 194차: untilDetached - 붙은 몸(분신)이 장면에서 빠지면 이펙트도 끝낸다(온라인 참가자 쪽 분신은 방장이 지울 때 장면에서만 빠진다)
      attach = () => { if (opts.untilDetached && u.root && !u.root.parent) end(); const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : wukongLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'proj') { // 투사체(평타)를 따라감 - 투사체가 끝나면 이펙트도 멈춘다
      const pr = opts.proj, q = _wukongLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = pr && !pr.done && pr.mesh ? pr.mesh.position : null;
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-8) q.copy(_wukongLolDirQuat({ x: dx, z: dz })); } // 쫓아가는 탄은 날아가는 쪽을 본다
          prev.copy(p); last.copy(p); seen = true;
        } else if (seen) end();
        return { position: seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _wukongLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward), d = new THREE.Vector3(0, 0, 1).applyQuaternion(_wukongLolDirQuat(opts.dir, c.root.quaternion));
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1500);
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _wukongLolDirQuat(opts.dir, c.root.quaternion, !!opts.yForward);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000); // stopHard: 남은 입자까지 바로 지운다
    if (s && opts.key) { const m = c._wkLolKeyed || (c._wkLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Wukong VFX] 이펙트 오류(무시):', name, err); return null; }
}
const wukongLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!wukongLolVfxActive()) { wukongLolVfxLoad().then((ok) => { if (ok) wukongLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return wukongLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._wkLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function wukongLolPlay(c, name, at, opts) {
  wukongLolVfxLoad();
  if (!wukongLolVfxActive()) return false;
  return !!wukongLolFxNet.play(c, name, at, opts || {});
}
function wukongLolStop(c, key, hard) { if (wukongLolVfxActive() && c && c._wkLolKeyed && c._wkLolKeyed[key]) wukongLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 휘두름(Attack1·Attack2), E 내려찍기 휘두름(Spell3), 대기 구름(Idle3). Crit(원작 Q 동작)의 Q 시전 빛은 wukong.js가 Q를 쓸 때 낸다.
function wukongLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._wkLolClip && act === c._wkLolAct && t + 1e-4 < (c._wkLolT || 0);
  const changed = clip !== c._wkLolClip || act !== c._wkLolAct;
  c._wkLolClip = clip; c._wkLolAct = act; c._wkLolT = t;
  if (!changed && !restarted) return;
  const list = wukongLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._wkLolClipToken = (c._wkLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death/i.test(name)) continue;
    c._champTimeout(() => { if (c._wkLolClipToken === token) wukongLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 매 프레임(wukong.js _wukongUpdate): 데이터 미리 읽기, 애니메이션 이벤트
function wukongLolVfxUpdate(c) {
  if (!c || c.championId !== 'wukong') return;
  wukongLolVfxLoad();
  if (!wukongLolVfxActive()) return;
  wukongLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.wukongLolVfxActive = wukongLolVfxActive; window.wukongLolVfxLoad = wukongLolVfxLoad; window.wukongLolFx = wukongLolFx; } // 점검 도구용
