/* gwen_lol_vfx.js — 161차: 그웬 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(벡스 vex_lol_vfx.js와 같은 구조)
 * 데이터: assets/lolvfx/data/gwen_skin0.json (tools/gwen_vfx_authored.py)
 *   - 원작 정의(CommunityDragon skins/skin0.bin) - Q 가위질·적중, W 안개, E 돌진·공속 강화, R 바늘 시전·탄·적중, 평타.
 *   - 메시(.scb)는 공개되지 않아 근사 모양(src/vfx/lol_vfx_meshes.js gwen_*).
 * 온라인: gwenLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다.
 * 원작 데이터를 못 읽으면 예전 단순 도형이 그대로 나온다.
 */
const GWEN_LOL_VFX_URL = 'assets/lolvfx/data/gwen_skin0.json';
const gwenLolVfx = { state: 'idle', promise: null, events: {} };
function gwenLolVfxActive() { return gwenLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function gwenLolVfxLoad() {
  if (gwenLolVfx.promise) return gwenLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  gwenLolVfx.state = 'loading';
  gwenLolVfx.promise = fetch(GWEN_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    gwenLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx)); // 처음 쓸 때 텍스처를 받느라 늦게 보이지 않게
    gwenLolVfx.state = 'ready';
    console.log('[Gwen VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { gwenLolVfx.state = 'failed'; console.warn('[Gwen VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return gwenLolVfx.promise;
}
// 뼈 찾기(원작 이름과 모델 이름의 대소문자가 다를 수 있다)
function gwenLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._gwenLolBones || (c._gwenLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _gwenLolUp = new THREE.Vector3(0, 0, 1);
function _gwenLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_gwenLolUp, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 이펙트 하나. at: 'unit'(opts.unit 또는 그웬를 따라감) | 'model'(unit + 몸에 그리는 이펙트) | 'fixed'(opts.position·opts.dir)
//   | 'follow'(그웬를 따라가되 방향은 opts.dir로 고정) | 'path'(opts.position에서 opts.dir로 이동: 속도 opts.speed(월드/초),
//     가속 opts.accel(월드/초²), 최고 속도 opts.speedMax, 거리 opts.length, 바뀌는 거리 opts.switchDist·그 뒤 속도 opts.speed2 - Q 파동·E 탄·R 탄)
function gwenLolFx(c, name, at = 'unit', opts = {}) {
  if (!gwenLolVfxActive() || !c || !c.root) return null;
  try {
    let attach = null, position, quaternion, visible = null, attachModel = null;
    const u = opts.unit || c;
    if (at === 'unit' || at === 'model') {
      attach = () => { const p = getWorldPosition(u) || c.root.position; return { position: p, quaternion: (u.root || u.mesh || c.root).quaternion }; };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') { // 원작 애니메이션 이벤트: 뼈(가위 날 등)에 붙는다 - 못 찾으면 그웬 발밑
      // 몸 기준 뼈(Doll_Root·바닥 뼈)는 그웬 발밑·몸 방향으로 붙인다 - 모델 뼈의 축이 몸 방향과 달라 평타 휘두름이 엉뚱한 쪽을 향했다
      const b = /root|ground_loc/i.test(opts.bone || '') ? null : gwenLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      attachModel = c.model || null;
    } else if (at === 'mist') { // W 안개 중심(this._gwen.mist - 참가자에게도 그대로 가는 값)을 따라간다
      const last = new THREE.Vector3(c.root.position.x, c.root.position.y, c.root.position.z), q = new THREE.Quaternion();
      attach = () => { const z = c._gwen && c._gwen.mist; if (z) last.set(z.x, c.root.position.y, z.z); return { position: last, quaternion: q }; };
    } else if (at === 'follow') {
      const q = _gwenLolDirQuat(opts.dir, c.root.quaternion);
      attach = () => ({ position: c.root.position, quaternion: q });
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _gwenLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const v0 = opts.speed || lolRangeToWorld(1800), acc = opts.accel || 0, vmax = opts.speedMax || v0, len = opts.length || lolRangeToWorld(750), t0 = performance.now(), p = new THREE.Vector3();
      const tAcc = acc > 0 ? Math.max(0, (vmax - v0) / acc) : 0;
      // opts.switchDist·opts.speed2 - 그 거리까지 speed, 그 뒤 speed2
      const sw = opts.switchDist || 0, v2 = opts.speed2 || v0, tSw = sw > 0 ? sw / v0 : 0;
      const dist = sw > 0 ? ((t) => (t <= tSw ? v0 * t : sw + v2 * (t - tSw)))
        : ((t) => (t <= tAcc ? v0 * t + 0.5 * acc * t * t : v0 * tAcc + 0.5 * acc * tAcc * tAcc + vmax * (t - tAcc)));
      attach = () => ({ position: p.copy(start).addScaledVector(d, Math.min(len, dist((performance.now() - t0) / 1000))), quaternion: q });
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _gwenLolDirQuat(opts.dir, c.root.quaternion);
    }
    const tgt = opts.target;
    const target = tgt ? () => { const p = tgt.isVector3 ? tgt : getWorldPosition(tgt); return p ? p.clone() : null; } : undefined;
    // 154차: 붙은 대상 크기(원작 FlexShapeDefinition) - 챔피언 130·미니언 90(LoL 단위, 공식 영상과 맞춘 [추정]). 투사체·고정 위치는 없음(1배).
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    const s = lolVfx.spawn(name, { attach, position, quaternion, target, visible, attachModel, groundY: c.root.position.y, scale: opts.scale, boundObject });
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(false), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._gwenLolKeyed || (c._gwenLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Gwen VFX] 이펙트 오류(무시):', name, err); return null; }
}
const gwenLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!gwenLolVfxActive()) { gwenLolVfxLoad().then((ok) => { if (ok) gwenLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return gwenLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._gwenLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); m[key] = null; },
};
// 원작 형식 이펙트를 냈으면 true(단순 도형은 건너뛴다)
function gwenLolPlay(c, name, at, opts) {
  gwenLolVfxLoad();
  if (!gwenLolVfxActive()) return false;
  gwenLolFxNet.play(c, name, at, opts || {}); // 인자를 비워 두면 연출 복제가 보내지 않는다
  return true;
}
function gwenLolStop(c, key, hard) { if (gwenLolVfxActive() && c && c._gwenLolKeyed && c._gwenLolKeyed[key]) gwenLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 클립이 새로 시작되면(같은 클립을 다시 틀어도) 그 클립의 이펙트를 시작 프레임에 낸다.
//   평타 Attack1~3: 가위 궤적 + 휘두름, Q Spell1_0·Spell1_B: 가위 날 궤적·손 궤적, W Spell2: 가위 끝 궤적, R Spell4_0: 손 궤적.
//   각 화면이 자기 애니메이션으로 내므로 보내지 않는다(참가자 화면도 같은 동작을 튼다).
function gwenLolVfxTick(c) {
  if (!c || c.championId !== 'gwen') return;
  gwenLolVfxLoad();
  if (!gwenLolVfxActive()) return;
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._gwenLolClip && act === c._gwenLolAct && t + 1e-4 < (c._gwenLolT || 0);
  const changed = clip !== c._gwenLolClip || act !== c._gwenLolAct;
  c._gwenLolClip = clip; c._gwenLolAct = act; c._gwenLolT = t;
  if (!changed && !restarted) return;
  const list = gwenLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._gwenLolClipToken = (c._gwenLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|recall|joke|death|respawn|homeguard/i.test(name)) continue; // 스킬·평타만
    c._champTimeout(() => { if (c._gwenLolClipToken === token) gwenLolFx(c, name, 'bone', { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
if (typeof window !== 'undefined') { window.gwenLolVfxActive = gwenLolVfxActive; window.gwenLolVfxLoad = gwenLolVfxLoad; window.gwenLolFx = gwenLolFx; window.gwenLolBone = gwenLolBone; } // 점검 도구용
