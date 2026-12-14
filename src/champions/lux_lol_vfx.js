/* lux_lol_vfx.js — 169차: 럭스 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(이즈리얼 ezreal_lol_vfx.js와 같은 구조)
 * 데이터: assets/lolvfx/data/lux_skin0.json (tools/lux_vfx_authored.py)
 *   - 럭스는 원작 정의가 공개되지 않아, 원작 이름표·텍스처·애니메이션 이벤트에 공식 스킬 영상을 보고 손으로 쓴 에미터를 붙였다.
 *   - 평타 탄·적중, 패시브 표식·터뜨림, Q 시전·탄·속박, W 지팡이(갈 때·올 때)·보호막, E 탄·영역·폭발·적중, R 시전·예고·섬광·적중.
 * 온라인: luxLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 예전 단순 이펙트가 그대로 나온다.
 */
const LUX_LOL_VFX_URL = 'assets/lolvfx/data/lux_skin0.json';
const luxLolVfx = { state: 'idle', promise: null, events: {} };
function luxLolVfxActive() { return luxLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function luxLolVfxLoad() {
  if (luxLolVfx.promise) return luxLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  luxLolVfx.state = 'loading';
  luxLolVfx.promise = fetch(LUX_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    luxLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    luxLolVfx.state = 'ready';
    console.log('[Lux VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { luxLolVfx.state = 'failed'; console.warn('[Lux VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return luxLolVfx.promise;
}
// 뼈 찾기(원작 이름과 모델 이름의 대소문자가 다를 수 있다)
function luxLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._luxLolBones || (c._luxLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _luxLolUp = new THREE.Vector3(0, 0, 1);
function _luxLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_luxLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 럭스를 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'fixed'(opts.position·opts.dir)
//   | 'follow'(럭스를 따라가되 방향은 opts.dir로 고정) | 'path'(opts.position에서 opts.dir로 이동: 속도 opts.speed(월드/초),
//     가속 opts.accel(월드/초²), 최고 속도 opts.speedMax, 거리 opts.length, 바뀌는 거리 opts.switchDist·그 뒤 속도 opts.speed2 - Q 파동·E 탄·R 탄)
function luxLolFx(c, name, at = 'unit', opts = {}) {
  if (!luxLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') { // 원작 애니메이션 이벤트: 뼈(지팡이 끝 등)에 붙는다 - 못 찾거나 바닥 뼈면 럭스 발밑
      const b = /^(true_world|root)$|ground_loc/i.test(opts.bone || '') ? null : luxLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
    } else if (at === 'proj') { // 투사체(projectiles.spawn이 돌려준 것)나 위치 함수(opts.getPos)를 따라간다 - 사라지면 이펙트도 멈춘다
      const pr = opts.proj, get = opts.getPos, q = _luxLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3();
      let seen = false;
      attach = () => {
        const p = get ? get() : (pr && !pr.done && pr.mesh ? pr.mesh.position : null);
        if (p) { last.copy(p); seen = true; } else if (seen && sys && !sys._luxEnd) { sys._luxEnd = true; sys.stop(false); }
        return { position: last.lengthSq() || seen ? last : (pr && pr.mesh ? pr.mesh.position : c.root.position), quaternion: q };
      };
    } else if (at === 'follow') {
      const q = _luxLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => ({ position: c.root.position, quaternion: q });
    } else if (at === 'path' && opts.toUnit) { // 169차: W 돌아오는 지팡이 - opts.position에서 opts.toUnit(움직이는 유닛)을 opts.speed로 쫓는다, 닿으면 멈춘다
      const tu = opts.toUnit, p = (opts.position || c.root.position).clone(), q = new THREE.Quaternion(), acc = opts.accel || 0, vmax = opts.speedMax || Infinity;
      let tl = performance.now(), sp = opts.speed || lolRangeToWorld(2400);
      attach = () => {
        const now = performance.now(), dt = Math.min(0.1, (now - tl) / 1000); tl = now;
        if (acc > 0) sp = Math.min(vmax, sp + acc * dt); // 207차: 돌아오며 빨라진다(위키)
        const g = getWorldPosition(tu) || c.root.position, d = new THREE.Vector3(g.x - p.x, 0, g.z - p.z), len = d.length();
        if (len > 1e-6) { d.multiplyScalar(1 / len); q.setFromUnitVectors(_luxLolUp, d); p.addScaledVector(d, Math.min(len, sp * dt)); }
        if (len <= sp * dt + 1e-3 && sys && !sys._luxEnd) { sys._luxEnd = true; sys.stop(false); }
        return { position: p, quaternion: q };
      };
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _luxLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v0 = opts.speed || lolRangeToWorld(1800), acc = opts.accel || 0, vmax = opts.speedMax || v0, len = opts.length || lolRangeToWorld(750), t0 = performance.now(), p = new THREE.Vector3();
      const tAcc = acc > 0 ? Math.max(0, (vmax - v0) / acc) : 0;
      // opts.switchDist·opts.speed2 - 그 거리까지 speed, 그 뒤 speed2
      const sw = opts.switchDist || 0, v2 = opts.speed2 || v0, tSw = sw > 0 ? sw / v0 : 0;
      const tDec = acc < 0 ? v0 / -acc : 0; // 207차: 음수 가속(럭스 W 나갈 때 느려진다) - 멈추는 시각까지
      const dist = sw > 0 ? ((t) => (t <= tSw ? v0 * t : sw + v2 * (t - tSw)))
        : acc < 0 ? ((t) => { const u = Math.min(t, tDec); return v0 * u + 0.5 * acc * u * u; })
        : ((t) => (t <= tAcc ? v0 * t + 0.5 * acc * t * t : v0 * tAcc + 0.5 * acc * tAcc * tAcc + vmax * (t - tAcc)));
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, dist((performance.now() - t0) / 1000))), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _luxLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    // 154차: 붙은 대상 크기(원작 FlexShapeDefinition) - 챔피언 130·미니언 90(LoL 단위, 공식 영상과 맞춘 [추정]). 투사체·고정 위치는 없음(1배).
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, target, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => { s.stop(false); const m = c._luxLolKeyed; if (opts.key && m && m[opts.key] === s) delete m[opts.key]; }, opts.stopAfter * 1000); // 207차: 끝난 이펙트 이름표를 지운다(W 지팡이마다 쌓였다)
    if (s && opts.key) { const m = c._luxLolKeyed || (c._luxLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Lux VFX] 이펙트 오류(무시):', name, err); return null; }
}
const luxLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!luxLolVfxActive()) { luxLolVfxLoad().then((ok) => { if (ok) luxLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return luxLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._luxLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function luxLolPlay(c, name, at, opts) {
  luxLolVfxLoad();
  if (!luxLolVfxActive()) return false;
  luxLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
function luxLolStop(c, key, hard) { if (luxLolVfxActive() && c && c._luxLolKeyed && c._luxLolKeyed[key]) luxLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 클립이 새로 시작되면(같은 클립을 다시 틀어도) 그 클립의 이펙트를 시작 프레임에 낸다.
//   원작 럭스 애니메이션 bin에는 Spell1(Q) → Lux_Q_cas(지팡이 끝 뼈) 하나뿐이다.
//   각 화면이 자기 애니메이션으로 내므로 보내지 않는다(참가자 화면도 같은 동작을 튼다).
function luxLolVfxTick(c) {
  if (!c || c.championId !== 'lux') return;
  luxLolVfxLoad();
  if (!luxLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._luxLolClip && act === c._luxLolAct && t + 1e-4 < (c._luxLolT || 0);
  const changed = clip !== c._luxLolClip || act !== c._luxLolAct;
  c._luxLolClip = clip; c._luxLolAct = act; c._luxLolT = t;
  if (!changed && !restarted) return;
  const list = luxLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._luxLolClipToken = (c._luxLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|joke|death|respawn|homeguard/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._luxLolClipToken === token) luxLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.luxLolVfxActive = luxLolVfxActive; window.luxLolVfxLoad = luxLolVfxLoad; window.luxLolFx = luxLolFx; window.luxLolBone = luxLolBone; } // 점검 도구용
