/* yasuo_lol_vfx.js — 241차: 야스오 스킬 이펙트를 원작 형식(VfxSystemDefinitionData)으로 재생한다(올라프·바루스와 같은 구조)
 * 데이터: assets/lolvfx/data/yasuo_skin0.json (tools/yasuo_vfx_port.py)
 *   - 기본 스킨 원작 정의 44개(평타·Q 찌르기·Q 적중·Q3 준비·W 바람 장막·E 돌진·E 표식·EQ·R·결의)는 그대로,
 *     skin0.bin에 없는 9개(Q3 회오리 Q_wind_mis, EQ_SwordGlow, R_dash, W_windwall_activate, Q3 고리 등)는 핏빛 달 야스오(skin3)의
 *     원작 정의를 이름·텍스처만 기본 스킨으로 바꾸고 색조만 기본 청록으로 돌려 옮겼다.
 * 온라인: yasuoLolFxNet.play/stop을 연출 함수 복제(net_session.js NET_FX_METHODS)로 보낸다. 움직이는 것은 값으로만 정한다(path·wall).
 *   바람 장막은 보는 사람 기준(같은 팀이면 W_windwall, 적이면 w_windwall_enemy)으로 재생하는 쪽에서 고른다.
 * 데이터를 못 읽으면 예전 단순 이펙트(vfx.spawn)가 그대로 나온다.
 */
const YASUO_LOL_VFX_URL = 'assets/lolvfx/data/yasuo_skin0.json';
const yasuoLolVfx = { state: 'idle', promise: null, events: {} };
function yasuoLolVfxActive() { return yasuoLolVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
function yasuoLolVfxLoad() {
  if (yasuoLolVfx.promise) return yasuoLolVfx.promise;
  if (typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return Promise.resolve(false);
  yasuoLolVfx.state = 'loading';
  yasuoLolVfx.promise = fetch(YASUO_LOL_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    const ev = {};
    for (const [clip, list] of Object.entries(d.animEvents || {})) ev[clip.toLowerCase().replace(/\.anm$/, '')] = list;
    yasuoLolVfx.events = ev;
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    yasuoLolVfx.state = 'ready';
    console.log('[Yasuo VFX] 원작 형식 이펙트 정의를 읽었다:', Object.keys(d.vfx).length);
    return true;
  }).catch((err) => { yasuoLolVfx.state = 'failed'; console.warn('[Yasuo VFX] 이펙트 정의를 못 읽어 단순 이펙트를 쓴다:', err && err.message); return false; });
  return yasuoLolVfx.promise;
}
function yasuoLolBone(c, name) {
  if (!c || !c.model || !name) return null;
  const cache = c._yasuoLolBones || (c._yasuoLolBones = new Map()), k = String(name).toLowerCase();
  if (cache.has(k)) return cache.get(k);
  let hit = null; c.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === k) hit = o; });
  cache.set(k, hit);
  return hit;
}
const _yasuoLolZ = new THREE.Vector3(0, 0, 1);
function _yasuoLolDirQuat(dir, fallback) {
  const d = dir ? new THREE.Vector3(dir.x, 0, dir.z) : null;
  return d && d.lengthSq() > 1e-8 ? new THREE.Quaternion().setFromUnitVectors(_yasuoLolZ, d.normalize()) : (fallback ? fallback.clone() : new THREE.Quaternion());
}
// 보는 사람(이 화면의 조작 챔피언)과 야스오가 다른 팀인가 - 바람 장막 아군/적 모양을 고른다
function _yasuoLolViewerIsEnemy(c) {
  const me = typeof controller !== 'undefined' && controller ? controller.team : (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : null);
  return !!(me && c && c.team && me !== c.team);
}
// 이펙트 하나. at:
//   'unit'·'model'(opts.unit 또는 야스오를 따라감, opts.height(LoL 단위)만큼 위) | 'bone'(opts.bone 뼈 - 못 찾거나 바닥 뼈면 발밑)
//   | 'fixed'(opts.position·opts.dir) | 'path'(opts.position에서 opts.dir로 opts.length까지 opts.speed(월드/초)로 이동, 끝에 닿으면 멈춘다, opts.height만큼 띄움)
//   | 'wall'(바람 장막: opts.position에서 opts.dir로 yasuoWindwallOffsetWorld만큼 나아가고 opts.duration초 뒤 멈춘다)
// name이 'W_windwall'로 시작하는 '#N'(1~5)이면 보는 사람 기준 아군/적 장막 정의를 고른다.
function yasuoLolFx(c, name, at = 'unit', opts = {}) {
  if (!yasuoLolVfxActive() || !c || !c.root) return null;
  try {
    if (/^#wall(\d)$/.test(name)) { const n = name.slice(5); name = _yasuoLolViewerIsEnemy(c) ? `Yasuo_base_w_windwall_enemy_0${n}` : `Yasuo_Base_W_windwall${n}`; }
    let attach = null, position, quaternion, visible = null, attachModel = null, sys = null;
    const u = opts.unit || c;
    const end = () => { if (sys && !sys._yasuoEnd) { sys._yasuoEnd = true; sys.stop(false); } };
    if (at === 'unit' || at === 'model') {
      const q = opts.dir ? _yasuoLolDirQuat(opts.dir) : null, lift = opts.height ? lolRangeToWorld(opts.height) : 0, p = new THREE.Vector3();
      attach = () => {
        const w = getWorldPosition(u) || (u.root || u.mesh).position;
        return { position: lift ? p.copy(w).setY(w.y + lift) : w, quaternion: q || (u.root || u.mesh || c.root).quaternion };
      };
      visible = () => !(u.root && u.root.visible === false) && !(u.mesh && u.mesh.visible === false);
      if (at === 'model') attachModel = u.model || null;
    } else if (at === 'bone') {
      const b = /^(true_world|root)$|ground_loc|layout_loc/i.test(opts.bone || '') ? null : yasuoLolBone(c, opts.bone);
      attach = b || (() => ({ position: c.root.position, quaternion: c.root.quaternion }));
      visible = () => c.root.visible !== false;
    } else if (at === 'path') {
      const start = (opts.position || c.root.position).clone(), q = _yasuoLolDirQuat(opts.dir, c.root.quaternion), d = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
      const len = opts.length || lolRangeToWorld(1000), t0 = performance.now(), p = new THREE.Vector3(), v = opts.speed || lolRangeToWorld(1200);
      if (opts.height) start.y += lolRangeToWorld(opts.height); // 242차: 투사체 높이(원작 mOffsetInitialTargetHeight)
      attach = () => { const s = v * (performance.now() - t0) / 1000; if (s >= len) end(); return { position: p.copy(start).addScaledVector(d, Math.min(len, s)), quaternion: q }; };
    } else if (at === 'wall') { // 값만으로 움직인다(참가자 화면에는 야스오의 장막 상태가 없다): opts.position 시작점, opts.dir, opts.duration초
      const wall = { createdAt: performance.now() }, origin = (opts.position || c.root.position).clone(), d = _yasuoLolDirQuat(opts.dir, c.root.quaternion);
      const fwd = new THREE.Vector3(0, 0, 1).applyQuaternion(d), p = new THREE.Vector3(), until = wall.createdAt + (opts.duration || 4) * 1000;
      attach = () => {
        if (performance.now() >= until) end();
        return { position: p.copy(origin).addScaledVector(fwd, typeof yasuoWindwallOffsetWorld === 'function' ? yasuoWindwallOffsetWorld(wall) : 0), quaternion: d };
      };
    } else {
      position = (opts.position || c.root.position).clone();
      quaternion = _yasuoLolDirQuat(opts.dir, c.root.quaternion);
    }
    let boundObject = opts.boundObject || null;
    if (!boundObject && (at === 'unit' || at === 'model') && !u._meshEntry) boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    if (!boundObject && at === 'bone') boundObject = { size: 130, height: 130 };
    const s = sys = lolVfx.spawn(name, { attach, position, quaternion, visible, attachModel, target: opts.target || null, groundY: c.root.position.y, scale: opts.scale, boundObject }); // 243차: target = 빔 끝(함수/위치)
    if (s && opts.stopAfter > 0) c._champTimeout(() => s.stop(!!opts.stopHard), opts.stopAfter * 1000);
    if (s && opts.key) { const m = c._yasuoLolKeyed || (c._yasuoLolKeyed = {}); if (m[opts.key] && m[opts.key] !== s) m[opts.key].stop(false); m[opts.key] = s; }
    return s;
  } catch (err) { console.error('[Yasuo VFX] 이펙트 오류(무시):', name, err); return null; }
}
const yasuoLolFxNet = {
  play(c, name, at, opts = {}) {
    if (!c) return null;
    if (!yasuoLolVfxActive()) { yasuoLolVfxLoad().then((ok) => { if (ok) yasuoLolFx(c, name, at, opts); }); return null; } // 참가자 쪽은 처음 받을 때 읽는다
    return yasuoLolFx(c, name, at, opts) ? true : null;
  },
  stop(c, key, hard = false) { const m = c && c._yasuoLolKeyed; if (!m || !m[key]) return; m[key].stop(!!hard); delete m[key]; },
};
// 원작 형식 이펙트를 냈으면 true(단순 이펙트는 건너뛴다)
function yasuoLolPlay(c, name, at, opts) {
  yasuoLolVfxLoad();
  if (!yasuoLolVfxActive()) return false;
  return !!yasuoLolFxNet.play(c, name, at, opts || {});
}
function yasuoLolStop(c, key, hard) { if (yasuoLolVfxActive() && c && c._yasuoLolKeyed && c._yasuoLolKeyed[key]) yasuoLolFxNet.stop(c, key, !!hard); }
// 애니메이션 이벤트(원작 애니메이션 bin): 평타 1~4 휘두름(BA_trail, 바닥 뼈 - 휘두르는 칼 높이 100에 그린다), 달릴 때 칼집 불꽃(Sheath).
function yasuoLolVfxTick(c) {
  const clip = String(c.currentClipKey || ''), act = c.currentAction || null, t = act && typeof act.time === 'number' ? act.time : 0;
  const restarted = clip === c._yasuoLolClip && act === c._yasuoLolAct && t + 1e-4 < (c._yasuoLolT || 0);
  const changed = clip !== c._yasuoLolClip || act !== c._yasuoLolAct;
  c._yasuoLolClip = clip; c._yasuoLolAct = act; c._yasuoLolT = t;
  if (!changed && !restarted) return;
  const list = yasuoLolVfx.events[clip.toLowerCase().replace(/\.anm$/, '')];
  if (!list) return;
  const token = (c._yasuoLolClipToken = (c._yasuoLolClipToken || 0) + 1);
  for (const [name, frame, bone] of list) {
    if (/emote_|taunt|death|dance|recall/i.test(name)) continue;
    const trail = /BA_trail/i.test(name);
    c._champTimeout(() => { if (c._yasuoLolClipToken === token) yasuoLolFxNet.play(c, name, trail ? 'unit' : 'bone', trail ? { height: 100 } : { bone }); }, Math.max(0, (frame || 0) - 1) / 30 * 1000);
  }
}
// 매 프레임(yasuo.js _yasuoTick - 방장·혼자 하기에서만 돈다, 참가자 화면은 복제된 play를 받는다): 데이터 미리 읽기, 애니메이션 이벤트, Q3 준비 바람(중첩 2 동안), 결의 기류가 막 찼을 때
function yasuoLolVfxUpdate(c) {
  if (!c || c.championId !== 'yasuo' || !c._yasuo) return;
  yasuoLolVfxLoad();
  if (!yasuoLolVfxActive()) return;
  yasuoLolVfxTick(c);
  const ready = c._yasuo.qStacks >= 2 && c.hp > 0;
  if (ready && !c._yasuoLolQReady) yasuoLolPlay(c, 'Yasuo_Base_Q_wind_ready_buff', 'unit', { key: 'qReady' });
  else if (!ready && c._yasuoLolQReady) yasuoLolStop(c, 'qReady');
  c._yasuoLolQReady = ready;
  const full = c._yasuo.flow >= 100 && c.hp > 0;
  if (full && c._yasuoLolFlowFull === false) yasuoLolPlay(c, 'Yasuo_Base_passive_activate', 'unit');
  c._yasuoLolFlowFull = full;
  yasuoLolLocalIndicators(c);
}
// 243차: 야스오를 조종하는 사람에게만 보이는 원작 표시(온라인 복제 안 함 - 원작도 시전자 화면 표시다).
//   R 대상 줄: 원작 Yasuo_base_R_indicator_beam(생성 소리 YasuoRLeashParticle = yasuo.bin의 YasuoRLeashParticle)을
//   R 범위 안 공중에 뜬 적 챔피언마다 잇는다. R을 아직 못 쓰면(재사용 대기) 원작 Yasuo_base_R_cantcast_beam.
function yasuoLolLocalIndicators(c) {
  const mine = typeof controller !== 'undefined' && controller === c;
  const beams = c._yasuoLolRBeams || (c._yasuoLolRBeams = new Map());
  const want = new Map();
  if (mine && c.hp > 0 && c.skillLevels && c.skillLevels.R > 0 && typeof c._yasuoRCandidates === 'function') {
    const ready = !((c.cooldowns && c.cooldowns.R) > 0);
    for (const t of c._yasuoRCandidates()) want.set(t, ready ? 'Yasuo_base_R_indicator_beam' : 'Yasuo_base_R_cantcast_beam');
  }
  for (const [t, b] of beams) if (want.get(t) !== b.name) { b.sys && b.sys.stop(true); beams.delete(t); }
  for (const [t, name] of want) {
    if (beams.has(t)) continue;
    const p = new THREE.Vector3();
    const sys = yasuoLolFx(c, name, 'unit', { height: 100, target: () => { const w = getWorldPosition(t); return w ? p.copy(w).setY(w.y + lolRangeToWorld(100)) : null; } });
    beams.set(t, { name, sys });
  }
}
if (typeof window !== 'undefined') { window.yasuoLolVfxActive = yasuoLolVfxActive; window.yasuoLolVfxLoad = yasuoLolVfxLoad; window.yasuoLolFx = yasuoLolFx; } // 점검 도구용
