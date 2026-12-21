/* diana_lol_vfx.js — 261차: 다이애나 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(리산드라·오공과 같은 구조)
 * 데이터: assets/lolvfx/data/diana_skin0.json (tools/diana_vfx_authored.py - 원작 정의 31개, 텍스처 92장)
 *   정의 이름은 옛 스킬 순서다: E(월광 쇄도) = R_Dash_Start·R_Tar·R_End·R_Teleport_Success, R(달빛 낙하) = E_Precas·E_Cas·E_Tar + R_Cas·R_Indicator_Red·R_explosion.
 *   평타 휘두름(BA1·2·3과 바닥 무늬)과 죽음은 원작 애니메이션 이벤트로 낸다.
 * 온라인: dianaLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 데이터를 못 읽으면 diana.js의 단순 도형이 그대로 나온다.
 */
const DIANA_LOL_VFX_URL = 'assets/lolvfx/data/diana_skin0.json';
const dianaLolVfx = { state: 'idle', promise: null, events: {} };
function dianaLolVfxActive() { return dianaLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function dianaLolVfxLoad() {
  if (dianaLolVfx.promise) return dianaLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  dianaLolVfx.state = 'loading';
  dianaLolVfx.promise = fetch(DIANA_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    dianaLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    dianaLolVfx.state = 'ready';
    console.log('[Diana VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { dianaLolVfx.state = 'failed'; console.warn('[Diana VFX] 이펙트 정의를 못 읽어 단순 도형을 쓴다:', err && err.message); return false; });
  return dianaLolVfx.promise;
}
function dianaLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._dianaLolBones || (c._dianaLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _dianaLolZ = new THREE.Vector3(0, 0, 1);
function _dianaLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_dianaLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 보는 사람이 다이애나의 적 팀인가(R 범위 표시는 적에게만 - 원작 이름 Indicator_Red)
function dianaLolViewerIsEnemy(team) {
  return typeof controller !== 'undefined' && controller && !!controller.team && !!team && controller.team !== team;
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 다이애나를 따라감 - model은 몸에 덧칠) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'track'(opts.track()가 돌려주는 월드 위치를 따라감 - null이면 끝, 움직이는 쪽을 본다: Q 검기·W 구체)
//   | 'fixed'(opts.position·opts.dir)
// opts.only: 'enemy'면 다이애나의 적 팀 화면에서만('ally'면 그 반대), opts.viewer: 이 유닛이 보는 사람 자신일 때 opts.viewerName으로 바꾼다
function dianaLolFx(c, name, at = 'unit', opts = {}) {
  if (!dianaLolVfxActive() || !c || !c.root) return null;
  if (opts.only === 'enemy' && !dianaLolViewerIsEnemy(opts.team || c.team)) return null;
  if (opts.only === 'ally' && dianaLolViewerIsEnemy(opts.team || c.team)) return null;
  if (opts.viewerName && opts.unit && typeof controller !== 'undefined' && controller === opts.unit) name = opts.viewerName;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._dianaEnd) { sys._dianaEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _dianaLolDirQuat(opts.dir) : null;
      attach = () => { if (!(u.hp > 0) && opts.untilDead) end(); const p = getWorldPosition(u) || (u.root || u.mesh).position; return { position: p, quaternion: q || (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : dianaLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'track') {
      const q = _dianaLolDirQuat(opts.dir, c.root.quaternion), last = new THREE.Vector3(), prev = new THREE.Vector3();
      let seen = false, dPrev = 0, dCur = 0;
      // 곡선 경로를 아는 투사체(opts.trackDist·trackPathAt - Q 검기)는 한 단계(1/30초) 안의 입자를 경로 위에 놓는다(엔진 subStepPos)
      if (opts.trackDist && opts.trackPathAt) opts.spawnOpts = Object.assign({}, opts.spawnOpts, { subStepPos: (f) => opts.trackPathAt(dPrev + (dCur - dPrev) * f) });
      attach = () => {
        if (opts.trackDist) { dPrev = seen ? dCur : opts.trackDist(); dCur = opts.trackDist(); }
        const p = opts.track();
        if (p) {
          if (seen) { const dx = p.x - prev.x, dz = p.z - prev.z; if (dx * dx + dz * dz > 1e-10) q.copy(_dianaLolDirQuat({ x: dx, z: dz })); }
          prev.copy(p); last.copy(p); seen = true;
        } else end();
        return { position: seen ? last : c.root.position, quaternion: q };
      };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _dianaLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, Object.assign({ attach, position, quaternion, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject }, opts.spawnOpts || {}));
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._dianaLolKeyed || (c._dianaLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Diana VFX] 이펙트 오류(무시):', name, err); return null; }
}
const dianaLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!dianaLolVfxActive()) { dianaLolVfxLoad().then((ok) => { if (ok) dianaLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return dianaLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._dianaLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트 데이터를 쓸 수 있으면 true(diana.js는 이때 단순 도형을 건너뛴다). 'track' 이펙트는 위치 함수를 넘길 수 없어 온라인 복제하지 않는다.
function dianaLolOn() { dianaLolVfxLoad(); return dianaLolVfxActive(); }
function dianaLolPlay(c, name, at, opts) {
  if (!dianaLolOn()) return false;
  return !!dianaLolFxNet.play(c, name, at, opts || {});
}
function dianaLolStop(c, key, hard) { if (dianaLolVfxActive() && c && c._dianaLolKeyed && c._dianaLolKeyed[key]) dianaLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 휘두름·바닥 무늬(Attack1·2·3), 죽음(Death)
function dianaLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._dianaLolClip && act === c._dianaLolAct && t + 1e-4 < (c._dianaLolT || 0);
  const changed = clip !== c._dianaLolClip || act !== c._dianaLolAct;
  c._dianaLolClip = clip; c._dianaLolAct = act; c._dianaLolT = t;
  if (!changed && !restarted) return;
  const list = dianaLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._dianaLolClipToken = (c._dianaLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    c._champTimeout(() => { if (c._dianaLolClipToken === token) dianaLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 매 프레임(diana.js _dianaUpdate): 데이터 미리 읽기, 애니메이션 이벤트
function dianaLolVfxUpdate(c) {
  if (!c || c.championId !== 'diana') return;
  if (!dianaLolOn()) return;
  dianaLolVfxTick(c);
}
if (typeof window !== 'undefined') { window.dianaLolVfxActive = dianaLolVfxActive; window.dianaLolVfxLoad = dianaLolVfxLoad; window.dianaLolFx = dianaLolFx; } // 점검 도구용
