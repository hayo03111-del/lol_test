/* summoner_vfx.js — 158차: 소환사 주문 이펙트(원작 텍스처).
 * 원작 주문 파티클 정의(옛 .troy)는 CommunityDragon에 없어서, 원작 전용 텍스처(game/data/particles/global_ss_*, 칼바람
 * 눈덩이 폭발 Shared/Particles/Summoner_Snowball_Explosion의 텍스처)를 tex_fx.js로 원작 영상처럼 짜 맞췄다.
 *  - 점멸: 출발점에 금빛 섬광(flare_core 2×5 애니메이션)·빛살(godray)·연기(cloudpuff)·반짝이, 도착점에 작은 섬광.
 *  - 회복: 초록 소용돌이 기둥(heal_vortex) + 섬광(flash_core 2×2) + 피어오르는 빛줄기(wisps) + 아군에게 빛줄기(heal_beam).
 *  - 유체화: 파란 소용돌이(ghost_swirl) 시전 + 지속 동안 발밑에 남는 푸른 잔상(ghost_linger).
 *  - 방어막: 몸을 감싸는 금빛 구체(barrier_sheildflat) + 위아래로 흐르는 광택(barrier_sheen). 보호막이 사라질 때까지.
 *  - 탈진: 대상 머리 위·몸에 검붉은 연기(ignite_smoke)와 소용돌이(ghost_swirl) 3초.
 *  - 점화: 대상에게 폭발(ignite_burst) + 5초 동안 불꽃(ignite_fire 2×2)·불씨(sparks)·재(ashes)·연기.
 *  - 정화: 하늘색 고리(cleanse_ring 3×3 애니메이션)·보호막(cleanse_shield)·별(star)·조각(flakes).
 *  - 총명: 푸른 구름(clarity_cloudpuff)·빛살(softrays 4×1)·솟는 마나 줄기(manastreak)·소용돌이(swoosh 2×2).
 *  - 표식(눈덩이): 눈덩이(ball32 + sparkle)·눈가루 궤적, 적중 시 눈 폭발(snow_chunks·snowdust·snowflakes), 표식 동안 머리 위 눈꽃.
 * 온라인: summonerFxNet.play(종류, …)를 net_session.js가 복제한다.
 */
const SSFX_T = (n) => 'assets/summoner/' + n + '.png';
TEX_FX_PRELOAD.__units = (TEX_FX_PRELOAD.__units || []).concat(["global_ss_smite_damagebeam", "global_ss_smite_damagebase", "global_ss_smite_4x4_embers", "ball32_02", "base_dash_burst", "base_haste_proc_shockwave", "base_snowsparkle_2x2", "flash_halo", "flash_star", "global_ss_barrier_sheen", "global_ss_barrier_sheildflat", "global_ss_clarity_cloudpuff", "global_ss_clarity_manastreak", "global_ss_clarity_softrays_4x1", "global_ss_clarity_sparkle_2x2", "global_ss_clarity_swoosh_2x2", "global_ss_cleanse_bigglow", "global_ss_cleanse_flakes", "global_ss_cleanse_flash_core_2x2", "global_ss_cleanse_ring_3x3", "global_ss_cleanse_shield", "global_ss_cleanse_star_1", "global_ss_flash_cloudpuff", "global_ss_flash_flare_core_2x5", "global_ss_flash_godray", "global_ss_flash_sparkle_2x2", "global_ss_ghost_linger", "global_ss_ghost_swirl", "global_ss_heal_beam", "global_ss_heal_flash_core_2x2", "global_ss_heal_glow-soft", "global_ss_heal_sparkle_2x2", "global_ss_heal_vortex", "global_ss_heal_wisps_2x2", "global_ss_ignite_ashes", "global_ss_ignite_burst", "global_ss_ignite_fire", "global_ss_ignite_glow", "global_ss_ignite_smoke", "global_ss_ignite_sparks", "snow_chunks", "snowball_sparkle", "snowdust", "snowflakes03"].map(SSFX_T)); // 소환사 주문은 어느 챔피언이든 쓴다
const _ssfxV = new THREE.Vector3();
if (typeof window !== 'undefined') setTimeout(() => { try { ssfxLolLoad(); } catch (e) {} }, 3000); // 게임 시작 뒤 미리 읽어 둔다(첫 사용 때 늦지 않게)
function _ssfxPos(u) { if (!u) return null; if (u.isVector3) return u; try { return getWorldPosition(u); } catch (e) { return u.root ? u.root.position : u.mesh ? u.mesh.position : null; } }
function _ssfxGone(u) { return !u || (!u.isVector3 && (u._removed || u.isDead || u.destroyed || !(u.hp > 0))); }
const _ssfxH = () => BASE_UNIT * 0.95; // 몸 가운데 높이(챔피언 키의 절반쯤)
function _ssfxRand(a, b) { return a + Math.random() * (b - a); }
// 아틀라스 칸을 바꿔 끼우는 스프라이트 애니메이션.
function _ssfxSetFrame(spr, path, cols, rows, idx) { const t = texFxTextureFrame(path, cols, rows, Math.max(0, Math.min(cols * rows - 1, idx | 0))); if (spr.material.map !== t) { spr.material.map = t; spr.material.needsUpdate = true; } }
// 작은 입자들: 그룹 하나에 담아 각자 나이·속도·크기 변화를 준다. 그룹은 월드 좌표(원점)에 둔다.
function _ssfxParticles(group, list, dt) {
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; p.age += dt;
    const k = p.age / p.life;
    if (k >= 1) { group.remove(p.s); p.s.material.dispose(); list.splice(i, 1); continue; }
    if (p.vel) { p.s.position.addScaledVector(p.vel, dt); if (p.drag) p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt)); if (p.grav) p.vel.y -= p.grav * dt; }
    const sz = p.size0 + (p.size1 - p.size0) * k;
    p.s.scale.set(sz * (p.sx || 1), sz, 1);
    if (p.spin) p.s.material.rotation += p.spin * dt;
    p.s.material.opacity = p.op * texFxEnvelope(k, p.rise != null ? p.rise : 0.12, p.fall != null ? p.fall : 0.45);
    if (p.frames) _ssfxSetFrame(p.s, p.path, p.frames[0], p.frames[1], p.frames[2] != null ? p.frames[2] : k * p.frames[0] * p.frames[1]);
  }
}
function _ssfxPart(group, list, path, at, o) {
  const s = texFxSprite(path, o.size0, { additive: o.additive !== false, color: o.color != null ? o.color : 0xffffff, opacity: 0, frame: o.frames ? [o.frames[0], o.frames[1], o.frames[2] || 0] : null, overlay: !!o.overlay, renderOrder: o.renderOrder });
  s.position.copy(at); if (o.rot != null) s.material.rotation = o.rot;
  group.add(s);
  const p = Object.assign({ s, path, age: 0, life: 0.6, size1: o.size0, op: 1 }, o);
  list.push(p); return p;
}
function _ssfxGroup() { const g = new THREE.Group(); g.renderOrder = 8; return g; }

/* ---------- 160차: 효과음(원작 .ogg, 공식 위키 wiki.leagueoflegends.com의 주문 효과음) ---------- */
const SSFX_SND = { flash: ['flash_sfx', 'flash_sfx_2', 'flash_sfx_3'], heal: ['heal_sfx', 'heal_sfx_2', 'heal_sfx_3'], ghost: ['ghost_sfx', 'ghost_sfx_2', 'ghost_sfx_3'], barrier: ['barrier_sfx', 'barrier_sfx_2', 'barrier_sfx_3'], exhaust: ['exhaust_sfx', 'exhaust_sfx_2', 'exhaust_sfx_3'], ignite: ['ignite_sfx', 'ignite_sfx_2', 'ignite_sfx_3'], cleanse: ['cleanse_sfx', 'cleanse_sfx_2'], clarity: ['clarity_sfx'], mark: ['mark_sfx'], dash: ['dash_sfx'] };
const _ssfxAudio = new Map();
function _ssfxSound(kind, at) {
  if (typeof Audio === 'undefined' || (typeof window !== 'undefined' && window.ssfxMute)) return;
  const list = SSFX_SND[kind]; if (!list) return;
  let vol = 0.45;
  try { // 내 챔피언에게서 멀리서 난 소리는 작게(화면 밖이면 거의 안 들린다)
    const p = _ssfxPos(at), me = typeof controller !== 'undefined' && controller && controller.root ? controller.root.position : null;
    if (p && me && typeof lolRangeToWorld === 'function') { const d = Math.hypot(p.x - me.x, p.z - me.z), r0 = lolRangeToWorld(1400), r1 = lolRangeToWorld(2600); vol *= Math.max(0, Math.min(1, 1 - (d - r0) / (r1 - r0))); }
  } catch (e) {}
  if (vol <= 0.01) return;
  const name = list[(Math.random() * list.length) | 0];
  try {
    let base = _ssfxAudio.get(name);
    if (!base) { base = new Audio('assets/sfx/summoner/' + name + '.ogg'); base.preload = 'auto'; _ssfxAudio.set(name, base); }
    const a = base._used ? base.cloneNode() : base; base._used = true; // 겹쳐 울려도 되게 두 번째부터는 복제
    a.volume = vol; const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
  } catch (e) {}
}

// 세로 빛줄기: 가로로 긴 빛살 그림(godray 512×64)을 세로 기둥에 눕혀 입힌다(UV 가로·세로 바꿈).
function _ssfxVBeam(path, opts) {
  const m = texFxPillar(path, opts); const uv = m.geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, u); }
  uv.needsUpdate = true; return m;
}
// 화면에서 a→b 방향 각도(스프라이트 회전용).
const _ssfxNa = new THREE.Vector3(), _ssfxNb = new THREE.Vector3();
function _ssfxScreenAngle(a, b) {
  if (typeof camera === 'undefined' || !camera) return Math.atan2(-(b.z - a.z), b.x - a.x);
  _ssfxNa.copy(a).project(camera); _ssfxNb.copy(b).project(camera);
  return Math.atan2(_ssfxNb.y - _ssfxNa.y, (_ssfxNb.x - _ssfxNa.x) * (camera.aspect || 1));
}

/* ---------- 점멸(160차: 원작처럼 출발·도착점에 하늘로 솟는 금빛 빛기둥 + 바닥 금빛 + 그 사이 불씨 + 도착한 몸이 금빛으로 빛난다) ---------- */
function _ssfxFlashPoint(at, S, followU) {
  const g = _ssfxGroup(), ps = [];
  const beam = _ssfxVBeam(SSFX_T('global_ss_flash_godray'), { additive: true, color: 0xffb846, opacity: 0, renderOrder: 9 });
  const core = _ssfxVBeam(SSFX_T('global_ss_flash_godray'), { additive: true, color: 0xfff2c8, opacity: 0, renderOrder: 9 });
  const ground = texFxGroundQuad(SSFX_T('global_ss_heal_glow-soft'), BASE_UNIT * 3.0 * S, { additive: true, color: 0xffa22a, opacity: 0 });
  for (const m of [beam, core]) { m.position.copy(at); g.add(m); }
  ground.position.set(at.x, at.y + 0.04, at.z); g.add(ground);
  const c = at.clone(); c.y += _ssfxH() * 0.7;
  _ssfxPart(g, ps, SSFX_T('global_ss_flash_flare_core_2x5'), c, { size0: 1.8 * S, size1: 2.4 * S, life: 0.5, frames: [2, 5], rise: 0.05, fall: 0.5, color: 0xffe2a0, overlay: true });
  _ssfxPart(g, ps, SSFX_T('flash_halo'), at.clone().setY(at.y + 0.3), { size0: 1.6 * S, size1: 3.2 * S, life: 0.45, rise: 0.05, fall: 0.3, color: 0xffb040, op: 0.8 });
  for (let i = 0; i < 14; i++) { // 기둥을 타고 오르는 금빛 반짝이
    const a = Math.random() * Math.PI * 2, r = BASE_UNIT * _ssfxRand(0.05, 0.5) * S;
    _ssfxPart(g, ps, SSFX_T('global_ss_flash_sparkle_2x2'), new THREE.Vector3(at.x + Math.cos(a) * r, at.y + _ssfxRand(0.1, 1.2) * _ssfxH(), at.z + Math.sin(a) * r), { size0: _ssfxRand(0.18, 0.34) * S, size1: 0.04, life: _ssfxRand(0.5, 0.9), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffd47a, vel: new THREE.Vector3(Math.cos(a) * 0.6, _ssfxRand(1.5, 3.5), Math.sin(a) * 0.6), drag: 1.5, rise: 0.05, fall: 0.5 });
  }
  const body = followU ? _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c, { size0: 2.4, size1: 1.8, life: 0.55, color: 0xffa424, op: 0.9, overlay: true, rise: 0.04, fall: 0.35 }) : null;
  getTexFx().add({ obj: g, life: 0.95, update(fx, dt, k) {
    const e = texFxEnvelope(k, 0.03, 0.3);
    texFxFaceCamera(beam); texFxFaceCamera(core);
    const H = BASE_UNIT * 9 * S;
    beam.scale.set(BASE_UNIT * 0.9 * S * (1 - k * 0.6), H, 1); core.scale.set(BASE_UNIT * 0.22 * S * (1 - k * 0.6), H * 0.9, 1);
    beam.material.opacity = 0.95 * e; core.material.opacity = e; ground.material.opacity = 0.9 * texFxEnvelope(k, 0.04, 0.45);
    if (body) { const q = _ssfxPos(followU); if (q) body.s.position.set(q.x, q.y + _ssfxH() * 0.8, q.z); }
    _ssfxParticles(g, ps, dt);
  } });
}
function _ssfxFlashTrail(from, to) {
  const g = _ssfxGroup(), ps = [];
  const n = 22;
  for (let i = 0; i < n; i++) {
    const f = Math.random(), at = from.clone().lerp(to, f); at.y += _ssfxH() * _ssfxRand(0.3, 1.2);
    at.x += _ssfxRand(-0.12, 0.12); at.z += _ssfxRand(-0.12, 0.12);
    _ssfxPart(g, ps, SSFX_T('global_ss_ignite_ashes'), at, { size0: _ssfxRand(0.12, 0.24), size1: 0.03, life: _ssfxRand(0.45, 0.9), frames: [2, 2, (Math.random() * 4) | 0], color: 0xff9a2a, vel: new THREE.Vector3(_ssfxRand(-0.4, 0.4), _ssfxRand(0.3, 1.2), _ssfxRand(-0.4, 0.4)), drag: 1.5, rise: 0.05, fall: 0.4 });
  }
  getTexFx().add({ obj: g, life: 1.0, update(fx, dt) { _ssfxParticles(g, ps, dt); } });
}
function _ssfxFlashBurst(at, big) { _ssfxFlashPoint(at, big ? 1 : 0.9, null); } // 옛 복제 신호(flashFrom/flashTo) 호환

/* ---------- 회복 ---------- */
function _ssfxHealColumn(u, S) {
  const g = _ssfxGroup(), ps = [];
  const tex = texFxTexture(SSFX_T('global_ss_heal_vortex')).clone(); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 1); tex.needsUpdate = true;
  const mat = texFxMaterial(SSFX_T('global_ss_heal_vortex'), { additive: true, color: 0x9dff9a, opacity: 0 }); mat.map = tex;
  const H = _ssfxH() * 2.1 * S, R = BASE_UNIT * 0.55 * S;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(R * 0.8, R, H, 28, 1, true), mat); col.position.y = H / 2; col.renderOrder = 7;
  const glow = texFxGroundQuad(SSFX_T('global_ss_heal_glow-soft'), BASE_UNIT * 2.4 * S, { additive: true, color: 0x6dff7a, opacity: 0 });
  const root = new THREE.Group(); root.add(col); root.add(glow); g.add(root);
  const core = _ssfxPart(g, ps, SSFX_T('global_ss_heal_flash_core_2x2'), new THREE.Vector3(), { size0: 1.6 * S, size1: 2.4 * S, life: 0.5, frames: [2, 2], color: 0xcfffc0, overlay: true, rise: 0.05, fall: 0.4 });
  let spawnT = 0; const followers = [core];
  getTexFx().add({ obj: g, life: 1.1, onEnd() { tex.dispose(); }, update(fx, dt, k) {
    const p = _ssfxPos(u); if (p) { root.position.set(p.x, p.y, p.z); for (const f of followers) f.s.position.set(p.x, p.y + _ssfxH() * 0.9, p.z); }
    tex.offset.x -= dt * 0.9; tex.offset.y -= dt * 1.6;
    const e = texFxEnvelope(k, 0.12, 0.55);
    mat.opacity = 0.95 * e; glow.material.opacity = 0.8 * e; col.scale.set(1 + k * 0.25, 0.6 + Math.min(1, k * 4) * 0.4, 1 + k * 0.25);
    spawnT = Math.max(-0.25, spawnT - dt);
    while (k < 0.6 && spawnT <= 0 && p) {
      spawnT += 0.03;
      const a = Math.random() * Math.PI * 2, r = R * _ssfxRand(0.3, 1.1), at = new THREE.Vector3(p.x + Math.cos(a) * r, p.y + _ssfxRand(0.1, 0.6), p.z + Math.sin(a) * r);
      if (Math.random() < 0.55) _ssfxPart(g, ps, SSFX_T('global_ss_heal_wisps_2x2'), at, { size0: _ssfxRand(0.5, 0.8) * S, size1: 0.3, life: _ssfxRand(0.5, 0.8), frames: [2, 2, (Math.random() * 4) | 0], color: 0x8dff8a, vel: new THREE.Vector3(0, _ssfxRand(1.6, 2.6), 0), rise: 0.15, fall: 0.5 });
      else _ssfxPart(g, ps, SSFX_T('global_ss_heal_sparkle_2x2'), at, { size0: _ssfxRand(0.2, 0.35) * S, size1: 0.05, life: _ssfxRand(0.5, 0.9), frames: [2, 2, (Math.random() * 4) | 0], color: 0xd6ffc6, vel: new THREE.Vector3(0, _ssfxRand(1.0, 2.2), 0), rise: 0.1, fall: 0.5 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}
// 160차: 원작 회복은 자신→아군으로 푸른 빛줄기가 날아간다(위키 스크린샷). 화면 방향으로 늘인 빛 꼬리 + 머리.
function _ssfxHealBeam(fromU, toU) {
  const g = _ssfxGroup(), ps = [];
  const head = _ssfxPart(g, ps, SSFX_T('global_ss_clarity_manastreak'), new THREE.Vector3(), { size0: 0.55, size1: 0.55, sx: 0.4, life: 0.55, color: 0x6fd0ff, rise: 0.05, fall: 0.6, overlay: true });
  const tail = _ssfxPart(g, ps, SSFX_T('global_ss_clarity_manastreak'), new THREE.Vector3(), { size0: 0.35, size1: 0.3, sx: 0.4, life: 0.55, color: 0x3a8cff, op: 0.85, rise: 0.05, fall: 0.6 });
  const T = 0.32;
  getTexFx().add({ obj: g, life: 0.6, update(fx, dt) {
    const a = _ssfxPos(fromU), b = _ssfxPos(toU); if (!a || !b) { fx.dead = true; return; }
    const A = a.clone().setY(a.y + _ssfxH() * 0.8), B = b.clone().setY(b.y + _ssfxH() * 0.8);
    const f = Math.min(1, fx.t / T), f0 = Math.max(0, f - 0.45);
    const P = A.clone().lerp(B, f), Q = A.clone().lerp(B, f0), mid = P.clone().add(Q).multiplyScalar(0.5);
    const ang = _ssfxScreenAngle(A, B) - Math.PI / 2; // manastreak은 세로로 긴 그림
    head.s.position.copy(P); head.s.material.rotation = ang;
    tail.s.position.copy(mid); tail.s.material.rotation = ang;
    const len = Math.max(0.3, P.distanceTo(Q));
    tail.size0 = tail.size1 = len * 1.1; tail.sx = 0.45 / (len * 1.1);
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 유체화(160차: 원작처럼 몸 높이에 이동 방향으로 늘어진 푸른 잔상 줄기) ---------- */
function _ssfxGhost(u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const p0 = _ssfxPos(u).clone();
  for (let i = 0; i < 3; i++) _ssfxPart(g, ps, SSFX_T('global_ss_ghost_swirl'), p0.clone().setY(p0.y + _ssfxH() * (0.5 + i * 0.35)), { size0: 1.4, size1: 2.2, life: 0.6 + i * 0.1, rot: i * 2.1, spin: 5 - i, color: 0x6fc8ff, op: 0.9, rise: 0.1, fall: 0.4 });
  _ssfxPart(g, ps, SSFX_T('base_haste_proc_shockwave'), p0.clone().setY(p0.y + _ssfxH() * 0.4), { size0: 1.2, size1: 3.0, sx: 1.6, life: 0.4, color: 0x8fd8ff, op: 0.8, rise: 0.05, fall: 0.3 });
  const last = p0.clone(); let t = 0;
  getTexFx().add({ obj: g, life: durSec + 0.8, update(fx, dt) {
    const live = fx.t < durSec && !_ssfxGone(u) && (typeof hasStatus !== 'function' || hasStatus(u, 'GHOST') || fx.t < 0.2);
    const p = _ssfxPos(u);
    if (live && p) {
      const mv = Math.hypot(p.x - last.x, p.z - last.z);
      t = Math.max(-0.2, t - dt);
      if (mv > 1e-4) {
        const ang = _ssfxScreenAngle(last, p);
        while (t <= 0) {
          t += 0.03;
          const at = new THREE.Vector3(p.x + _ssfxRand(-0.15, 0.15), p.y + _ssfxH() * _ssfxRand(0.35, 1.5), p.z + _ssfxRand(-0.15, 0.15));
          if (Math.random() < 0.6) _ssfxPart(g, ps, SSFX_T('global_ss_ghost_linger'), at, { size0: _ssfxRand(0.6, 0.9), size1: 0.9, sx: 2.4, life: _ssfxRand(0.3, 0.45), rot: ang, color: 0x4fb4ff, op: 0.75, rise: 0.1, fall: 0.3 });
          else _ssfxPart(g, ps, SSFX_T('global_ss_clarity_manastreak'), at, { size0: _ssfxRand(0.8, 1.2), size1: 0.6, sx: 0.18, life: _ssfxRand(0.25, 0.4), rot: ang - Math.PI / 2, color: 0x9fe4ff, op: 0.9, rise: 0.05, fall: 0.3 });
        }
        last.copy(p);
      } else if (t <= 0 && Math.random() < dt * 3) { // 멈춰 있으면 가끔 몸에서 김만
        _ssfxPart(g, ps, SSFX_T('global_ss_ghost_linger'), new THREE.Vector3(p.x, p.y + _ssfxH() * _ssfxRand(0.4, 1.3), p.z), { size0: 0.7, size1: 1.1, life: 0.5, rot: Math.random() * 6.28, color: 0x4fb4ff, op: 0.45, vel: new THREE.Vector3(0, 0.4, 0) });
      }
    } else if (fx.t < durSec) fx.t = durSec;
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 방어막(160차: 원작처럼 챔피언 키의 두 배쯤 되는 연한 베이지빛 큰 구체) ---------- */
function _ssfxBarrier(u) {
  const g = _ssfxGroup();
  const bubble = texFxSprite(SSFX_T('global_ss_barrier_sheildflat'), 1, { additive: true, color: 0xf6e4c4, opacity: 0 });
  const inner = texFxSprite(SSFX_T('global_ss_cleanse_bigglow'), 1, { additive: true, color: 0x9a8058, opacity: 0 });
  const sheen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), texFxMaterial(SSFX_T('global_ss_barrier_sheen'), { additive: true, color: 0xfff4dc, opacity: 0 }));
  g.add(inner); g.add(bubble); g.add(sheen);
  const shieldUp = () => { const l = typeof _shieldHost === 'function' ? _shieldHost(u) : null; const now = performance.now(); return !!(l && l.some((s) => s.id === 'summonerBarrier' && s.amount > 0 && s.expiresAt > now)); };
  let endAt = -1;
  getTexFx().add({ obj: g, life: 30, update(fx, dt) {
    const p = _ssfxPos(u);
    if (endAt < 0 && (fx.t > 0.1 && (!shieldUp() || _ssfxGone(u)))) endAt = fx.t;
    if (p) g.position.set(p.x, p.y + _ssfxH() * 0.95, p.z);
    const pop = Math.min(1, fx.t / 0.18), out = endAt >= 0 ? Math.min(1, (fx.t - endAt) / 0.3) : 0;
    const R = BASE_UNIT * 5.2 * (0.6 + 0.4 * (1 - Math.pow(1 - pop, 3))) * (1 + out * 0.15) * (1 + Math.sin(fx.t * 6) * 0.01);
    bubble.scale.set(R, R, 1); inner.scale.set(R * 0.78, R * 0.78, 1);
    const op = pop * (1 - out);
    bubble.material.opacity = 0.8 * op; inner.material.opacity = 0.5 * op;
    texFxFaceCamera(sheen); const sk = (fx.t * 0.6) % 1;
    sheen.position.set(0, (sk - 0.5) * R * 0.7, 0.02); sheen.scale.set(R * 0.72 * Math.sqrt(Math.max(0.05, 1 - Math.pow(sk * 2 - 1, 2))), R * 0.14, 1);
    sheen.material.opacity = 0.45 * op * texFxEnvelope(sk, 0.2, 0.7);
    if (out >= 1) fx.dead = true;
  } });
}

/* ---------- 탈진(160차: 원작처럼 몸을 따라 8자로 도는 큰 분홍·주황 고리 - 위 고리는 머리, 아래 고리는 발치) ---------- */
function _ssfxExhaust(src, u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const cast = _ssfxPos(src); if (cast) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), cast.clone().setY(cast.y + _ssfxH()), { size0: 0.6, size1: 1.4, life: 0.35, color: 0xff4a5a, op: 0.8 });
  // 고리 = 카메라를 보는 판(원작도 화면에 거의 동그랗게 보인다). 위(머리)·아래(발치) 두 묶음, 각 묶음은 기울기·속도가 다른 고리 여러 겹.
  const loops = [];
  const mk = (top, i) => {
    const s = texFxSprite(SSFX_T('global_ss_exhaust_rings'), 1, { additive: true, color: top ? 0xff4a86 : (i % 2 ? 0xff8a3a : 0xff5a4a), opacity: 0, frame: [2, 1, i % 2], renderOrder: 9 });
    g.add(s); loops.push({ s, top, i, ph: Math.random() * 6.28, spin: (i % 2 ? -1 : 1) * _ssfxRand(4, 7), sq: _ssfxRand(0.78, 0.95) });
  };
  for (let i = 0; i < 3; i++) mk(true, i);
  for (let i = 0; i < 4; i++) mk(false, i);
  let tb = 0;
  getTexFx().add({ obj: g, life: durSec + 0.5, update(fx, dt) {
    const p = _ssfxPos(u), live = fx.t < durSec && !_ssfxGone(u);
    if (!live && fx.t < durSec) fx.t = durSec;
    const pop = Math.min(1, fx.t / 0.2), out = fx.t > durSec ? Math.min(1, (fx.t - durSec) / 0.5) : 0, e = pop * (1 - out);
    for (const L of loops) {
      if (p) L.s.position.set(p.x, p.y + _ssfxH() * (L.top ? 2.9 : 0.1), p.z);
      const base = BASE_UNIT * (L.top ? 2.0 : 2.7) * (0.85 + 0.15 * pop) * (1 + Math.sin(fx.t * 5 + L.ph) * 0.05);
      L.s.scale.set(base, base * L.sq, 1);
      L.s.material.rotation = L.ph + fx.t * L.spin;
      L.s.material.opacity = (L.top ? 0.95 : 0.85) * e * (0.75 + 0.25 * Math.sin(fx.t * 9 + L.ph));
    }
    tb = Math.max(-0.3, tb - dt);
    while (live && p && tb <= 0) { // 고리를 따라 흐르는 붉은 줄기
      tb += 0.06;
      const top = Math.random() < 0.45, a = Math.random() * Math.PI * 2, rr = BASE_UNIT * (top ? 0.9 : 1.3);
      _ssfxPart(g, ps, SSFX_T('global_ss_exhaust_bars'), new THREE.Vector3(p.x + Math.cos(a) * rr, p.y + _ssfxH() * (top ? 2.9 : 0.1), p.z + Math.sin(a) * rr * 0.6), { size0: _ssfxRand(0.3, 0.45), size1: 0.2, sx: 2.6, life: _ssfxRand(0.3, 0.45), rot: -a + Math.PI / 2, color: top ? 0xff5a8a : 0xff8a4a, op: 0.8, rise: 0.15, fall: 0.5 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 점화(160차: 원작처럼 대상이 큰 주황 불빛에 휩싸인다) ---------- */
// 253차: 강타 - 원작 텍스처(global_ss_smite_damagebeam 하늘에서 내리꽂는 빛기둥, _damagebase 바닥 섬광, _4x4_embers 불씨).
// 원작 주문 파티클 정의는 공개되지 않아(다른 소환사 주문과 같음) 배치·시간은 근사다.
function _ssfxSmite(src, u) {
  const g = _ssfxGroup(), ps = [];
  const p0 = _ssfxPos(u); if (!p0) return;
  const p = p0.clone(), h = _ssfxH();
  _ssfxPart(g, ps, SSFX_T('global_ss_smite_damagebeam'), p.clone().setY(p.y + h * 2.2), { size0: h * 4.4, size1: h * 4.0, sx: 0.25, life: 0.45, color: 0xffd890, overlay: true, rise: 0.03, fall: 0.55 });
  _ssfxPart(g, ps, SSFX_T('global_ss_smite_damagebeam'), p.clone().setY(p.y + h * 2.2), { size0: h * 4.4, size1: h * 4.4, sx: 0.12, life: 0.3, color: 0xffffff, overlay: true, rise: 0.02, fall: 0.6 });
  _ssfxPart(g, ps, SSFX_T('global_ss_smite_damagebase'), p.clone().setY(p.y + h * 0.6), { size0: h * 1.6, size1: h * 3.2, life: 0.5, color: 0xffc060, overlay: true, rise: 0.03, fall: 0.5 });
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, sp = _ssfxRand(1.2, 2.6);
    _ssfxPart(g, ps, SSFX_T('global_ss_smite_4x4_embers'), p.clone().setY(p.y + h * _ssfxRand(0.3, 1.2)), { size0: _ssfxRand(0.35, 0.6), size1: 0.1, life: _ssfxRand(0.5, 0.9), frames: [4, 4, (Math.random() * 16) | 0], color: 0xffb050,
      vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(1.0, 2.4), Math.sin(a) * sp), drag: 2.5, grav: 2.0 });
  }
  const ground = texFxGroundQuad(SSFX_T('global_ss_smite_damagebase'), BASE_UNIT * 2.6, { additive: true, color: 0xffb040, opacity: 0 }); ground.position.set(p.x, p.y + 0.04, p.z); g.add(ground);
  getTexFx().add({ obj: g, life: 1.0, update(fx, dt) {
    ground.material.opacity = 0.9 * texFxEnvelope(fx.t / 1.0, 0.03, 0.6);
    _ssfxParticles(g, ps, dt);
  } });
}
function _ssfxIgnite(src, u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const p0 = _ssfxPos(u).clone(), c0 = p0.clone().setY(p0.y + _ssfxH());
  _ssfxPart(g, ps, SSFX_T('global_ss_ignite_burst'), c0, { size0: 1.4, size1: 3.2, life: 0.4, color: 0xffb060, overlay: true, rise: 0.04, fall: 0.3 });
  _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c0, { size0: 2.6, size1: 3.8, life: 0.5, color: 0xff8030, overlay: true, rise: 0.05, fall: 0.35 });
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('global_ss_ignite_sparks'), c0, { size0: 0.7, size1: 1.2, life: 0.45, frames: [2, 2, i % 4], color: 0xffc070, vel: new THREE.Vector3(Math.cos(a) * 1.8, 0.8, Math.sin(a) * 1.8), drag: 4 }); }
  const body = _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c0, { size0: 3.6, size1: 3.6, life: durSec, color: 0xff5a10, op: 0.75, rise: 0.03, fall: 0.94 });
  const core = _ssfxPart(g, ps, SSFX_T('global_ss_ignite_glow'), c0, { size0: 2.0, size1: 2.0, life: durSec, color: 0xffa040, op: 0.6, overlay: true, rise: 0.03, fall: 0.94 });
  const ground = texFxGroundQuad(SSFX_T('global_ss_heal_glow-soft'), BASE_UNIT * 3.2, { additive: true, color: 0xff5a14, opacity: 0 }); g.add(ground);
  let t = 0;
  getTexFx().add({ obj: g, life: durSec + 0.8, update(fx, dt) {
    const q = _ssfxPos(u);
    if (q) { body.s.position.set(q.x, q.y + _ssfxH() * 0.9, q.z); core.s.position.set(q.x, q.y + _ssfxH() * 0.9, q.z); ground.position.set(q.x, q.y + 0.04, q.z); }
    body.op = 0.62 + Math.random() * 0.18; core.op = 0.45 + Math.random() * 0.2;
    ground.material.opacity = 0.7 * texFxEnvelope(fx.t / (durSec + 0.8), 0.03, 0.85);
    const p = q, live = fx.t < durSec && !_ssfxGone(u) && (typeof hasStatus !== 'function' || fx.t < 0.3 || (u.statusEffects || []).some((e) => e.id === 'summonerIgnite' && e.expiresAt > performance.now()));
    t = Math.max(-0.25, t - dt);
    if (!live && fx.t < durSec) { fx.t = durSec; for (const f of [body, core]) if (f.age < f.life - 0.4) f.age = f.life - 0.4; }
    while (live && p && t <= 0) {
      t += 0.02;
      const a = Math.random() * Math.PI * 2, r = BASE_UNIT * _ssfxRand(0.05, 0.55), h = _ssfxH() * _ssfxRand(0.2, 1.6);
      const at = new THREE.Vector3(p.x + Math.cos(a) * r, p.y + h, p.z + Math.sin(a) * r);
      const roll = Math.random();
      if (roll < 0.6) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_fire'), at, { size0: _ssfxRand(0.9, 1.5), size1: 0.4, life: _ssfxRand(0.4, 0.6), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffa040, op: 1, vel: new THREE.Vector3(0, _ssfxRand(0.9, 1.6), 0), rise: 0.15, fall: 0.4 });
      else if (roll < 0.8) _ssfxPart(g, ps, SSFX_T('global_ss_ignite_ashes'), at, { size0: _ssfxRand(0.12, 0.22), size1: 0.05, life: _ssfxRand(0.6, 1.0), frames: [2, 2, (Math.random() * 4) | 0], color: 0xffb060, vel: new THREE.Vector3(_ssfxRand(-0.4, 0.4), _ssfxRand(1.0, 1.8), _ssfxRand(-0.4, 0.4)) });
      else _ssfxPart(g, ps, SSFX_T('global_ss_ignite_smoke'), at.setY(p.y + _ssfxH() * _ssfxRand(1.3, 1.8)), { size0: 0.6, size1: 1.3, life: 0.8, additive: false, color: 0x2a1a14, op: 0.25, rot: Math.random() * 6, spin: 0.6, vel: new THREE.Vector3(0, 0.6, 0), rise: 0.2, fall: 0.4 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 정화(160차: 원작처럼 몸을 감싸는 큰 청록 구체 + 청록으로 빛나는 몸 + 반짝이) ---------- */
function _ssfxCleanse(u) {
  const g = _ssfxGroup(), ps = [];
  const fol = [];
  const add = (path, o, hMul) => { const p = _ssfxPart(g, ps, path, new THREE.Vector3(), o); p.hMul = hMul; fol.push(p); return p; };
  add(SSFX_T('global_ss_cleanse_bigglow'), { size0: 3.4, size1: 4.6, life: 1.0, color: 0x2fae9a, op: 0.55, rise: 0.06, fall: 0.55 }, 0.95);
  add(SSFX_T('global_ss_cleanse_shield'), { size0: 3.6, size1: 5.0, life: 1.0, color: 0x9ff8e6, op: 1, rise: 0.06, fall: 0.55 }, 0.95);
  add(SSFX_T('global_ss_cleanse_shield'), { size0: 3.2, size1: 4.6, life: 0.8, color: 0xd8fff6, op: 0.6, rot: 1.2, spin: 0.4, rise: 0.05, fall: 0.5 }, 0.95);
  add(SSFX_T('global_ss_cleanse_ring_3x3'), { size0: 1.6, size1: 3.6, life: 0.55, frames: [3, 3], color: 0x9ff4ff, rise: 0.05, fall: 0.5 }, 0.95);
  add(SSFX_T('global_ss_cleanse_flash_core_2x2'), { size0: 1.5, size1: 2.2, life: 0.45, frames: [2, 2], color: 0xb8fff0, overlay: true, rise: 0.05, fall: 0.4 }, 0.95);
  add(SSFX_T('global_ss_cleanse_bigglow'), { size0: 1.6, size1: 1.6, life: 0.9, color: 0x3fffe0, op: 0.7, overlay: true, rise: 0.05, fall: 0.5 }, 0.9); // 몸이 청록으로 빛난다
  const p0 = _ssfxPos(u);
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, sp = _ssfxRand(0.6, 1.8);
    const r = BASE_UNIT * _ssfxRand(0.2, 1.6), at = new THREE.Vector3(p0.x + Math.cos(a) * r, p0.y + _ssfxH() * _ssfxRand(0.2, 1.8), p0.z + Math.sin(a) * r);
    if (i < 10) _ssfxPart(g, ps, SSFX_T('global_ss_cleanse_star_1'), at, { size0: _ssfxRand(0.25, 0.45), size1: 0.05, life: _ssfxRand(0.6, 1.0), color: 0xd8fff8, rot: Math.random() * 6, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(0.2, 0.8), Math.sin(a) * sp), drag: 3 });
    else _ssfxPart(g, ps, SSFX_T('global_ss_cleanse_flakes'), at, { size0: _ssfxRand(0.18, 0.3), size1: 0.06, life: _ssfxRand(0.6, 1.0), color: 0x9ff8ff, rot: Math.random() * 6, spin: 4, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(0.3, 1.0), Math.sin(a) * sp), drag: 2.5, grav: 0.8 });
  }
  getTexFx().add({ obj: g, life: 1.2, update(fx, dt) { const p = _ssfxPos(u); if (p) for (const f of fol) f.s.position.set(p.x, p.y + _ssfxH() * f.hMul, p.z); _ssfxParticles(g, ps, dt); } });
}

/* ---------- 총명(160차: 원작처럼 몸에서 사방으로 뻗는 푸른 빛줄기 + 마나 구름) ---------- */
function _ssfxClarity(u, S = 1) {
  const g = _ssfxGroup(), ps = [], fol = [];
  const add = (path, o, hMul) => { const p = _ssfxPart(g, ps, path, new THREE.Vector3(), o); p.hMul = hMul; fol.push(p); return p; };
  add(SSFX_T('global_ss_clarity_cloudpuff'), { size0: 1.6 * S, size1: 3.0 * S, life: 0.8, color: 0x4a8cff, op: 0.75, spin: 0.6, rise: 0.08, fall: 0.35 }, 0.6);
  add(SSFX_T('global_ss_clarity_swoosh_2x2'), { size0: 2.0 * S, size1: 2.6 * S, life: 0.5, frames: [2, 2], color: 0x8cc4ff, rise: 0.05, fall: 0.5 }, 0.8);
  add(SSFX_T('flash_halo'), { size0: 1.2 * S, size1: 2.4 * S, life: 0.45, color: 0x6aa8ff, op: 0.8, overlay: true, rise: 0.05, fall: 0.35 }, 0.8);
  // 사방으로 뻗는 빛줄기: 아래 끝(밝은 쪽)을 몸에 붙이고(스프라이트 중심점) 바깥으로 길게 자란다.
  const nR = 18;
  for (let i = 0; i < nR; i++) {
    const r = add(SSFX_T('global_ss_clarity_softrays_4x1'), { size0: 1.0 * S, size1: _ssfxRand(3.4, 4.6) * S, sx: 0.32, life: _ssfxRand(0.5, 0.75), frames: [4, 1, i % 4], color: i % 3 ? 0x7ab4ff : 0xbfe2ff, op: 1, overlay: true, rot: (i / nR) * Math.PI * 2 + _ssfxRand(-0.15, 0.15), rise: 0.06, fall: 0.4 }, 0.8);
    r.s.center.set(0.5, 0.02); r.s.material.rotation += Math.PI; // 밝은 끝이 몸 쪽
  }
  let t = 0;
  getTexFx().add({ obj: g, life: 1.0, update(fx, dt, k) {
    const p = _ssfxPos(u); if (!p) { fx.dead = true; return; }
    for (const f of fol) f.s.position.set(p.x, p.y + _ssfxH() * f.hMul, p.z);
    t = Math.max(-0.25, t - dt);
    while (k < 0.45 && t <= 0) {
      t += 0.03;
      const a = Math.random() * Math.PI * 2, sp = _ssfxRand(3, 5) * S, at = new THREE.Vector3(p.x, p.y + _ssfxH() * _ssfxRand(0.5, 1.1), p.z);
      const vel = new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(-0.2, 0.4), Math.sin(a) * sp);
      if (Math.random() < 0.6) _ssfxPart(g, ps, SSFX_T('global_ss_clarity_manastreak'), at, { size0: 0.5 * S, size1: 0.3 * S, sx: 0.18, life: _ssfxRand(0.3, 0.45), rot: _ssfxScreenAngle(at, at.clone().add(vel)) - Math.PI / 2, color: 0x8cc8ff, vel, drag: 2, rise: 0.1, fall: 0.4 });
      else _ssfxPart(g, ps, SSFX_T('global_ss_clarity_sparkle_2x2'), at, { size0: _ssfxRand(0.2, 0.35) * S, size1: 0.05, life: _ssfxRand(0.4, 0.7), frames: [2, 2, (Math.random() * 4) | 0], color: 0xbfe0ff, vel: vel.multiplyScalar(0.5), drag: 2 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 표식(눈덩이) ---------- */
function _ssfxSnowball(proj, y) {
  const g = _ssfxGroup(), ps = [];
  const ball = texFxSprite(SSFX_T('ball32_02'), BASE_UNIT * 0.55, { additive: false, color: 0xf6fbff, opacity: 1 });
  const glow = texFxSprite(SSFX_T('snowball_sparkle'), BASE_UNIT * 0.9, { additive: true, color: 0xcfe8ff, opacity: 0.9 });
  const halo = texFxSprite(SSFX_T('flash_halo'), BASE_UNIT * 1.4, { additive: true, color: 0x7fc4ff, opacity: 0.85 }); // 160차: 원작 눈덩이는 푸르게 빛나는 공
  g.add(halo); g.add(ball); g.add(glow);
  let t = 0;
  getTexFx().add({ obj: g, life: 10, update(fx, dt) {
    const pm = proj && proj.mesh;
    if (!proj || proj.done || !pm) { if (!fx._fading) { fx._fading = true; for (const s of [ball, glow, halo]) { g.remove(s); s.material.dispose(); } fx.t = fx.life - 0.7; } _ssfxParticles(g, ps, dt); return; }
    ball.position.set(pm.position.x, y, pm.position.z); glow.position.copy(ball.position); halo.position.copy(ball.position); glow.material.rotation += dt * 6;
    t = Math.max(-0.25, t - dt);
    while (t <= 0) { t += 0.02;
      if (Math.random() < 0.5) _ssfxPart(g, ps, SSFX_T('flash_halo'), ball.position.clone(), { size0: BASE_UNIT * 0.9, size1: BASE_UNIT * 0.3, life: 0.3, color: 0x6fb8ff, op: 0.5, rise: 0.02, fall: 0.3 }); // 빛 꼬리
      _ssfxPart(g, ps, SSFX_T('snowdust'), ball.position.clone().add(new THREE.Vector3(_ssfxRand(-0.08, 0.08), _ssfxRand(-0.08, 0.08), _ssfxRand(-0.08, 0.08))), { size0: _ssfxRand(0.35, 0.5), size1: 0.9, life: _ssfxRand(0.3, 0.45), frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xeaf6ff, op: 0.7, rot: Math.random() * 6 }); }
    _ssfxParticles(g, ps, dt);
  } });
}
function _ssfxSnowExplosion(at, S = 1) {
  const g = _ssfxGroup(), ps = [], c = at.clone(); c.y += _ssfxH() * 0.9;
  _ssfxPart(g, ps, SSFX_T('ball32_02'), c, { size0: 1.0 * S, size1: 2.4 * S, life: 0.25, color: 0xdff2ff, overlay: true, rise: 0.05, fall: 0.3 });
  _ssfxPart(g, ps, SSFX_T('base_dash_burst'), c, { size0: 0.6 * S, size1: 1.5 * S, sx: 1.4, life: 0.25, color: 0xe8f6ff, op: 0.45 });
  for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('snowdust'), c, { size0: 0.7 * S, size1: 1.8 * S, life: _ssfxRand(0.5, 0.8), frames: [2, 2, i % 4], additive: false, color: 0xf2f9ff, op: 0.75, rot: a, vel: new THREE.Vector3(Math.cos(a) * 1.4, _ssfxRand(0, 0.8), Math.sin(a) * 1.4), drag: 3 }); }
  for (let i = 0; i < 7; i++) { const a = Math.random() * 6.28, sp = _ssfxRand(2, 3.5); _ssfxPart(g, ps, SSFX_T('snow_chunks'), c, { size0: _ssfxRand(0.18, 0.3) * S, size1: 0.12, life: _ssfxRand(0.45, 0.7), frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xffffff, rot: Math.random() * 6, spin: 6, vel: new THREE.Vector3(Math.cos(a) * sp, _ssfxRand(1.5, 3), Math.sin(a) * sp), grav: 9, rise: 0.02, fall: 0.7 }); }
  for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28; _ssfxPart(g, ps, SSFX_T('base_snowsparkle_2x2'), c, { size0: 0.35, size1: 0.05, life: 0.6, frames: [2, 2, i % 4], color: 0xbfe2ff, vel: new THREE.Vector3(Math.cos(a) * 2, 1, Math.sin(a) * 2), drag: 3 }); }
  getTexFx().add({ obj: g, life: 0.9, update(fx, dt) { _ssfxParticles(g, ps, dt); } });
}
function _ssfxSnowTag(src, u, durSec) {
  const g = _ssfxGroup(), ps = [];
  const flake = _ssfxPart(g, ps, SSFX_T('snowflakes03'), new THREE.Vector3(), { size0: 0.55, size1: 0.55, life: durSec, frames: [2, 2, 0], color: 0xd8efff, op: 0.95, spin: 1.6, rise: 0.05, fall: 0.9 });
  const glow = _ssfxPart(g, ps, SSFX_T('snowball_sparkle'), new THREE.Vector3(), { size0: 0.9, size1: 0.9, life: durSec, color: 0x9fd0ff, op: 0.7, spin: -2, rise: 0.05, fall: 0.9 });
  getTexFx().add({ obj: g, life: durSec + 0.3, update(fx, dt) {
    const p = _ssfxPos(u), m = src && src._summonerMark;
    if (fx.t > 0.2 && ((src && src._summonerMark !== undefined && (!m || m.target !== u)) || _ssfxGone(u))) { for (const q of [flake, glow]) if (q.age < q.life - 0.2) q.age = q.life - 0.2; }
    if (p) { const y = p.y + _ssfxH() * 2.35 + Math.sin(fx.t * 4) * 0.05; flake.s.position.set(p.x, y, p.z); glow.s.position.set(p.x, y, p.z); }
    _ssfxParticles(g, ps, dt);
    if (!ps.length) fx.dead = true;
  } });
}
function _ssfxSnowDash(u, durSec) {
  // 160차: 원작 돌진 중에는 시전자가 푸르고 흰 빛 덩어리가 되어 꼬리를 끌며 날아간다(위키 스크린샷).
  const g = _ssfxGroup(), ps = [];
  const halo = texFxSprite(SSFX_T('flash_halo'), BASE_UNIT * 2.6, { additive: true, color: 0x4a9cff, opacity: 0, overlay: true });
  const ball = texFxSprite(SSFX_T('ball32_02'), BASE_UNIT * 1.2, { additive: true, color: 0xe8f6ff, opacity: 0, overlay: true });
  const spark = texFxSprite(SSFX_T('snowball_sparkle'), BASE_UNIT * 1.8, { additive: true, color: 0xbfe4ff, opacity: 0, overlay: true });
  g.add(halo); g.add(ball); g.add(spark);
  let t = 0, endAt = -1;
  getTexFx().add({ obj: g, life: durSec + 0.6, update(fx, dt) {
    const p = _ssfxPos(u), live = fx.t < durSec && u && ((u._dashState && u.currentActionKey === 'summonerMarkDash') || fx.t < 0.1);
    t = Math.max(-0.25, t - dt);
    if (!live && endAt < 0) { endAt = fx.t; if (fx.t < durSec) fx.t = durSec; }
    const e = Math.min(1, fx.t / 0.08) * (endAt >= 0 ? Math.max(0, 1 - (fx.t - endAt) / 0.25) : 1);
    if (p) for (const s of [halo, ball, spark]) s.position.set(p.x, p.y + _ssfxH() * 0.8, p.z);
    halo.material.opacity = 0.9 * e; ball.material.opacity = 0.95 * e; spark.material.opacity = 0.8 * e; spark.material.rotation += dt * 8;
    while (live && p && t <= 0) {
      t += 0.02;
      const at = new THREE.Vector3(p.x + _ssfxRand(-0.1, 0.1), p.y + _ssfxH() * _ssfxRand(0.5, 1.1), p.z + _ssfxRand(-0.1, 0.1));
      if (Math.random() < 0.55) _ssfxPart(g, ps, SSFX_T('flash_halo'), at, { size0: BASE_UNIT * 1.4, size1: BASE_UNIT * 0.4, life: 0.35, color: 0x5aaaff, op: 0.55, rise: 0.02, fall: 0.3 });
      else _ssfxPart(g, ps, SSFX_T('snowdust'), at, { size0: 0.6, size1: 1.2, life: 0.45, frames: [2, 2, (Math.random() * 4) | 0], additive: false, color: 0xeaf6ff, op: 0.6, rot: Math.random() * 6 });
    }
    _ssfxParticles(g, ps, dt);
  } });
}

/* ---------- 159차: 원작 정의 재생(공개된 것만) ----------
 * assets/lolvfx/data/summoner_global.json(tools/extract_summoner_vfx.py):
 *   회복 = 아레나 Cherry_GoH_Darius_Heal(원작 Global_SS_Heal을 그대로 복사한 시스템), 표식 적중 = 칼바람 기본 Summoner_Snowball_Explosion.
 * 못 읽으면(파일로 열기·네트워크 오류) 위의 텍스처 근사 이펙트로 낸다. */
const SSFX_LOL_URL = 'assets/lolvfx/data/summoner_global.json';
const SSFX_LOL = { heal: 'Maps/Shipping/Map30/Particles/Cherry_GoH_Darius_Heal', snowHit: 'Shared/Particles/Summoner_Snowball_Explosion' };
const _ssfxLol = { state: 'idle' };
function ssfxLolLoad() {
  if (_ssfxLol.state !== 'idle' || typeof fetch !== 'function' || typeof lolVfx === 'undefined' || !lolVfx) return;
  _ssfxLol.state = 'loading';
  fetch(SSFX_LOL_URL).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then((d) => {
    lolVfx.register(JSON.stringify(d.vfx)); lolVfx.preloadTextures(Object.values(SSFX_LOL)); _ssfxLol.state = 'ready';
  }).catch((e) => { _ssfxLol.state = 'failed'; console.warn('[SSFX] 원작 정의를 못 읽어 근사 이펙트를 쓴다:', e && e.message); });
}
function _ssfxLolReady() { if (_ssfxLol.state === 'idle') ssfxLolLoad(); return _ssfxLol.state === 'ready' && typeof lolVfx !== 'undefined' && !!lolVfx && !!lolVfx.find(SSFX_LOL.heal); }
function _ssfxLolSpawn(name, u) {
  try {
    if (u && u.isVector3) return lolVfx.spawn(name, { position: u.clone(), quaternion: new THREE.Quaternion(), groundY: u.y });
    const ref = u.root || u.mesh;
    const attach = () => ({ position: _ssfxPos(u) || ref.position, quaternion: ref ? ref.quaternion : new THREE.Quaternion() });
    return lolVfx.spawn(name, { attach, visible: () => !(ref && ref.visible === false), groundY: (_ssfxPos(u) || { y: 0 }).y });
  } catch (e) { console.warn('[SSFX] 원작 정의 재생 오류:', name, e); return null; }
}
if (typeof window !== 'undefined') window.ssfxLolReady = _ssfxLolReady; // 점검 도구용

// 이펙트 하나 = play(종류, 주인, 대상/지점, 값). 온라인 복제는 이 함수 하나만 기록한다(net_session.js NET_FX_METHODS).
const summonerFxNet = {
  play(kind, a, b, v) {
    if (typeof THREE === 'undefined' || typeof getTexFx !== 'function' || !getTexFx()) return;
    try {
      switch (kind) {
        case 'flash': if (b && v) { _ssfxFlashPoint(b, 1, null); _ssfxFlashPoint(v, 1, a); _ssfxFlashTrail(b, v); _ssfxSound('flash', v); } break; // 160차: a=시전자, b=출발점, v=도착점
        case 'flashFrom': if (a) _ssfxFlashBurst(a.isVector3 ? a : _ssfxPos(a).clone(), true); break;
        case 'flashTo': if (a) _ssfxFlashBurst(a.isVector3 ? a : _ssfxPos(a).clone(), false); break;
        case 'heal':
          if (_ssfxLolReady()) { if (a) _ssfxLolSpawn(SSFX_LOL.heal, a); if (b) _ssfxLolSpawn(SSFX_LOL.heal, b); } // 원작: 자신과 아군에게 같은 회복 이펙트
          else { if (a) _ssfxHealColumn(a, 1); if (b) _ssfxHealColumn(b, 0.85); }
          if (a && b) _ssfxHealBeam(a, b); // 자신→아군 푸른 빛줄기
          _ssfxSound('heal', a); break;
        case 'ghost': if (a) _ssfxGhost(a, v || 10); _ssfxSound('ghost', a); break;
        case 'barrier': if (a) _ssfxBarrier(a); _ssfxSound('barrier', a); break;
        case 'exhaust': if (b) _ssfxExhaust(a, b, v || 3); _ssfxSound('exhaust', b); break;
        case 'ignite': if (b) _ssfxIgnite(a, b, v || 5); _ssfxSound('ignite', b); break;
        case 'cleanse': if (a) _ssfxCleanse(a); _ssfxSound('cleanse', a); break;
        case 'clarity': if (a) _ssfxClarity(a, 1); if (Array.isArray(b)) for (const x of b) _ssfxClarity(x, 0.7); _ssfxSound('clarity', a); break;
        case 'snowball': if (a) _ssfxSnowball(a, v); _ssfxSound('mark', a && a.mesh ? a.mesh.position : null); break;
        case 'snowHit': if (a) { const at = a.isVector3 ? a : _ssfxPos(a).clone(); if (_ssfxLolReady()) _ssfxLolSpawn(SSFX_LOL.snowHit, at.clone().setY(at.y + _ssfxH() * 0.9)); else _ssfxSnowExplosion(at, 1); } break;
        case 'snowTag': if (b) _ssfxSnowTag(a, b, v || 3); break;
        case 'snowDash': if (a) _ssfxSnowDash(a, v || 4); _ssfxSound('dash', a); break;
        case 'smite': if (b) _ssfxSmite(a, b); break;
      }
    } catch (e) { console.warn('[SSFX]', kind, e); }
  },
};
