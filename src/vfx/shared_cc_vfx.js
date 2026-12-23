/* shared_cc_vfx.js — 269차: 게임 공용 군중 제어 표시(원작 정의 그대로)
 * 데이터: assets/lolvfx/data/shared_cc.json (tools/extract_shared_cc_vfx.py가 CommunityDragon shared.cdtb.bin에서 뽑는다)
 *   - 기절: Shared/Particles/LOC_Stun - 머리 위에 보라 소용돌이(Swirl: 메시 RadialDiscWarped + Stun_Radial, u 흐름 초당 0.5, 초당 20도 회전)
 *     와 빛(Glow: crossbonesglow 눕힌 판). 공식 블리츠크랭크 Q1·레넥톤 W1 영상에서 기절한 대상 머리 위에 같은 모양이 뜬다.
 * 원작처럼 누가 어떤 스킬로 걸든 기절(STUN) 상태인 동안 대상 머리 위(원작 이름 LOC_ = 머리 위 붙는 자리)에 띄운다.
 * 상태(statusEffects)는 온라인 대전에서도 각 화면에 복제되므로, 각 화면이 매 프레임 자기 상태를 보고 켜고 끈다(보내지 않는다).
 * 데이터를 못 읽으면 아무것도 띄우지 않는다(게임 규칙은 그대로).
 */
const SHARED_CC_VFX_URL = 'assets/lolvfx/data/shared_cc.json';
const SHARED_CC_STUN = 'Shared/Particles/LOC_Stun';
const SHARED_CC_STUN_LIFE_MS = 4800; // 원작 입자 수명 5초 - 더 긴 기절이면 새로 띄운다
const _sccVfx = { state: 'idle', live: new Map() };
function sharedCcVfxLoad() {
  if (_sccVfx.state !== 'idle' || typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return;
  _sccVfx.state = 'loading';
  fetch(SHARED_CC_VFX_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx));
    if (typeof lolVfx.preloadTextures === 'function') lolVfx.preloadTextures(Object.keys(d.vfx));
    _sccVfx.state = 'ready';
  }).catch((e) => { _sccVfx.state = 'failed'; console.warn('[CC VFX] 공용 기절 표시를 못 읽었다:', e && e.message); });
}
function sharedCcVfxActive() { return _sccVfx.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx; }
// 기절을 보여 줄 수 있는 유닛 전부(챔피언·허수아비·미니언·정글 몬스터·오공 분신)
function _sccUnits() {
  const out = new Set();
  const add = (u) => { if (u && (u.root || u.mesh)) out.add(u); };
  if (typeof listChampionUnits === 'function') for (const c of listChampionUnits()) add(c);
  if (typeof dummy !== 'undefined') add(dummy);
  if (typeof placedDummies !== 'undefined') for (const u of placedDummies) add(u);
  if (typeof placedAllies !== 'undefined') for (const u of placedAllies) add(u);
  if (typeof minions !== 'undefined') for (const u of minions) add(u);
  if (typeof jungleMonsters !== 'undefined') for (const u of jungleMonsters) add(u);
  if (typeof liveWukongClones === 'function') for (const u of liveWukongClones()) add(u);
  return out;
}
function _sccStunned(u, now) {
  if (!u || !Array.isArray(u.statusEffects) || !(u.hp > 0) || u.isDead || u._removed) return false;
  if (typeof STATE !== 'undefined' && (u.state === STATE.DEAD || u.state === STATE.RESPAWN)) return false;
  return u.statusEffects.some((e) => e && e.type === 'STUN' && (!e.expiresAt || e.expiresAt > now));
}
// 머리 위 자리: 원작 머리 위 뼈(C_Buffbone_Glb_Overhead_Loc)가 있으면 그 뼈, 없으면 모델 꼭대기(한 번 재서 기억)
const _sccTmp = new THREE.Vector3();
function _sccOverhead(u) {
  const ref = u.root || u.mesh;
  if (u._sccHeadBone === undefined) {
    let hit = null;
    if (u.model) u.model.traverse((o) => { if (!hit && o.name && o.name.toLowerCase() === 'c_buffbone_glb_overhead_loc') hit = o; });
    u._sccHeadBone = hit;
  }
  if (u._sccHeadBone && u._sccHeadBone.parent) return u._sccHeadBone.getWorldPosition(_sccTmp).clone();
  const base = (typeof getWorldPosition === 'function' ? getWorldPosition(u) : null) || ref.position;
  if (!(u._sccTop > 0)) {
    let top = u.labelHeight ? u.labelHeight - 0.15 : 0;
    if (!top) { try { const b = new THREE.Box3().setFromObject(ref); if (isFinite(b.max.y)) top = b.max.y - ref.getWorldPosition(_sccTmp).y; } catch (e) { /* 모델이 없다 */ } }
    u._sccTop = top > 0 ? top : BASE_UNIT * 1.8;
  }
  return base.clone().setY(base.y + u._sccTop);
}
function _sccSpawnStun(u) {
  try {
    const ref = u.root || u.mesh;
    const attach = () => ({ position: _sccOverhead(u), quaternion: new THREE.Quaternion() });
    const visible = () => !(ref && ref.visible === false) && !(u.mesh && u.mesh.visible === false);
    const groundY = ((typeof getWorldPosition === 'function' ? getWorldPosition(u) : null) || ref.position).y;
    const boundObject = u.isMinion ? { size: 90, height: 90 } : { size: 130, height: 130 };
    return lolVfx.spawn(SHARED_CC_STUN, { attach, visible, groundY, boundObject });
  } catch (e) { console.warn('[CC VFX] 기절 표시 오류(무시):', e); return null; }
}
// 매 프레임(animate): 기절한 유닛 머리 위에 원작 기절 표시를 켜고, 풀리면 바로 끈다(원작 버프 입자처럼).
function tickSharedCcVfx() {
  if (_sccVfx.state === 'idle') sharedCcVfxLoad();
  if (!sharedCcVfxActive()) return;
  const now = performance.now(), seen = new Set();
  for (const u of _sccUnits()) {
    seen.add(u);
    const cur = _sccVfx.live.get(u), on = _sccStunned(u, now);
    if (on && (!cur || now - cur.at > SHARED_CC_STUN_LIFE_MS)) {
      if (cur && cur.sys) cur.sys.stop(true);
      const sys = _sccSpawnStun(u);
      _sccVfx.live.set(u, { sys, at: now });
    } else if (!on && cur) { if (cur.sys) cur.sys.stop(true); _sccVfx.live.delete(u); }
  }
  for (const [u, cur] of _sccVfx.live) if (!seen.has(u)) { if (cur.sys) cur.sys.stop(true); _sccVfx.live.delete(u); }
}
if (typeof window !== 'undefined') { window.sharedCcVfxActive = sharedCcVfxActive; window._sccVfx = _sccVfx; } // 점검 도구용
