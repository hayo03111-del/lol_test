/* darius_vfx.js — 114차: 다리우스 스킬 이펙트(원작 텍스처 + 위키 스킬 영상 대조).
 * 원작 파티클 정의는 공용 Multi bin에 있어 공개 자료(CommunityDragon)로 받을 수 없다 - 원작 텍스처를 쓰고, 모양·시각·색은
 * 위키 스킬 영상(Darius_QVideo/WVideo/EVideo/RVideo.ogv)을 프레임 단위로 보고 맞췄다(README 114차에 장면별 대조).
 *  - Q 학살: 시전(0.75초) 동안 바닥 붉은 고리(innerring) → 휘두를 때 도끼날 띠(outterring, 밝은 머리가 실제 도끼 뼈 각도를 따라 돈다)
 *    + 흰 도끼 잔상(q_axe_blur) + 흰 회전 선(axe_spin_trail). 날에 맞은 적: 흰 섬광 + 붉은 별빛 + 바닥 피 튀김 + 핏방울.
 *    자루에 맞은 적: 작은 섬광만. 회복하면 다리우스에게 초록 회복(소환사 회복과 같은 global_ss_heal 텍스처).
 *  - W 마비의 일격: 강화 동안 도끼날 붉은 빛, 맞히면 붉은 별빛 + 피 튀김.
 *  - E 포획: 끌려오는 적마다 주황·붉은 섬광 + 끌려온 길에 핏방울.
 *  - R 녹서스의 단두대: 내려찍는 곳에 검붉은 원형 폭발(groundshadow) + 붉은 섬광 + 바닥 피(ult_blood_spatter_ground) + 피 조각(shards).
 *  - 패시브 녹서스의 힘: 몸이 붉게 빛나고(원작 red_overlay - 재질 발광색) 도끼 끝 불꽃 + 발밑 붉은 균열.
 * 온라인: 방장이 만든 이펙트는 netMirror(obj, { via: [다리우스, '_dariusFx', 종류, 인자…] })로 참가자 화면에서 같은 함수를 불러 만든다.
 */
const DARIUS_FX_DIR = 'assets/characters/darius/skins/base/particles/';
const DFX = (n) => DARIUS_FX_DIR + n;
TEX_FX_PRELOAD.darius = ['bleed_blood_drop_alpha.png','darius_acidsplatter32.png','darius_aura_self.png','darius_base_p_axe_tip_fill.png','darius_base_p_axe_tip_flare.png','darius_base_p_eraged_rage_trail.png','darius_base_p_icon.png','darius_base_q_darius_axe_spin_trail.png','darius_base_q_innerring_blur.png','darius_base_q_outterring_blur.png','darius_base_r_sion_base_w_hit_circle_swipe.png','darius_base_r_sion_base_w_hit_groundshadow.png','darius_blurdrops_deep_red.png','darius_env_mb_brazierfire_glow.png','darius_hiteffect.png','darius_props_ult_blood_spatter_ground.png','darius_q_axe_blur_05.png','darius_sru_chaos_activation_flash.png','darius_w_buff_weapon_03.png','global_ss_heal_flash_core_2x2.png','global_ss_heal_sparkle_2x2.png','red_flash_01.png','shards_02.png'].map(DFX); // 116차: 미리 받기
const DARIUS_Q_RING_HEAD_DEG = 15; // outterring 텍스처의 밝은 머리 각도(그림 좌표 atan2(아래, 오른쪽)) - 꼬리는 각도가 커지는 쪽(픽셀로 잼)

// 도끼 머리 뼈: BuffBone_Cstm_Weapon_1~9 중 오른손에서 가장 먼 것(원작 무기 부착 뼈).
CharacterController.prototype._dariusAxeTipBone = function() {
  if (this._dariusTipBone && this._dariusTipBone.parent) return this._dariusTipBone;
  const m = this.model; if (!m) return null;
  const hand = m.getObjectByName('R_Hand'); let best = null, bestD = -1;
  const hp = hand ? hand.getWorldPosition(new THREE.Vector3()) : null;
  for (let i = 1; i <= 9; i++) {
    const b = m.getObjectByName('BuffBone_Cstm_Weapon_' + i); if (!b) continue;
    const d = hp ? b.getWorldPosition(new THREE.Vector3()).distanceTo(hp) : i;
    if (d > bestD) { bestD = d; best = b; }
  }
  this._dariusTipBone = best || m.getObjectByName('BuffBone_Glb_Weapon_1') || m.getObjectByName('Weapon');
  return this._dariusTipBone;
};
CharacterController.prototype._dariusAxeTipPos = function() {
  const b = this._dariusAxeTipBone();
  return b ? b.getWorldPosition(new THREE.Vector3()) : this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT, 0));
};
// 방장이 만든 이펙트를 참가자 화면에도(같은 함수 호출로) 만든다.
CharacterController.prototype._dariusFxShare = function(obj, kind, ...args) {
  if (obj && typeof netMirror === 'function') netMirror(obj, { via: [this, '_dariusFx', kind, ...args] });
  return obj;
};
CharacterController.prototype._dariusFx = function(kind, a, b) {
  const fx = getTexFx(); if (!fx) return null;
  const f = this['_dfx_' + kind]; if (typeof f !== 'function') return null;
  return f.call(this, fx, a, b);
};
// 이펙트 생성 + (방장이면) 공유
CharacterController.prototype._dariusFxPlay = function(kind, a, b, unit) {
  if (typeof dariusLolKind === 'function' && dariusLolKind(this, kind, a, b, unit)) return null; // unit: 맞은 대상(원작 형식은 대상 몸에 붙인다) // 197차: 원작 형식 이펙트(darius_lol_vfx.js)를 냈으면 예전 것은 건너뛴다
  const obj = this._dariusFx(kind, a, b);
  return this._dariusFxShare(obj, kind, a, b);
};
const _dfxV = (p) => (p && p.isVector3 ? p : new THREE.Vector3(p ? p.x : 0, p ? p.y : 0, p ? p.z : 0));
const _dfxQ = () => (CHAMPION_DATA.darius && CHAMPION_DATA.darius.Q) || { range: 425, handleRange: 205, prepDuration: 0.75 };

/* ---------- Q ---------- */
// 시전 동안 바닥 고리: 날 구간에 검붉은 고리가 점점 진해지다(0.75초) 휘두르면 사라진다. 다리우스를 따라간다.
CharacterController.prototype._dfx_qWindup = function(fx) {
  const q = _dfxQ(), R = lolRangeToWorld(q.range);
  const g = new THREE.Group();
  // 원작(Darius_Q_Ring_Windup): 위키 영상의 시전 전·중 프레임 차이로 보면 날 끝의 흐릿한 띠 + 반경 약 0.54의 안쪽 띠(자루 경계) 두 줄이고
  // 바닥을 빛내지 않고 검붉게 물들인다(가장 진한 곳에서 바닥 색 ×(0.89, 0.68, 0.59)). innerring_blur 그림의 두 띠(0.47·0.875, 비 0.54)가 그대로 맞는다 -
  // 그림 본래 색 그대로, 일반 섞기. 바깥 띠 가운데(그림 반경 0.875)가 날 끝(사거리) 바로 안쪽에 오게 판 반지름 = 사거리/0.9.
  const ring = texFxGroundQuad(DFX('darius_base_q_innerring_blur.png'), R * 2 / 0.9, { color: 0xffffff, opacity: 0, y: 0.04 });
  g.add(ring);
  const self = this, life = (q.prepDuration || 0.75) + 0.12;
  fx.add({ obj: g, life, update: (e, dt, k) => {
    if (self.championId !== 'darius' || texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, 0, self.root.position.z);
    // 원작: 시전 첫 프레임부터 옅게 보이고 0.2초쯤에 가장 진해져 휘두를 때까지 유지, 휘두르면 바로 사라진다.
    const hold = life - 0.12, peak = 0.9;
    ring.material.opacity = e.t < hold ? peak * Math.min(1, 0.35 + e.t / 0.2) : Math.max(0, peak * (1 - (e.t - hold) / 0.12));
  } });
  return g;
};
// 휘두르기: 날 띠의 밝은 머리가 도끼 머리 뼈의 각도를 따라 한 바퀴 돈다(0.45초).
CharacterController.prototype._dfx_qSwing = function(fx) {
  const q = _dfxQ(), R = lolRangeToWorld(q.range), size = R * 2 / 0.95;
  const g = new THREE.Group(); const spin = new THREE.Group(); g.add(spin);
  const band = texFxGroundQuad(DFX('darius_base_q_outterring_blur.png'), size, { color: 0xffffff, opacity: 0, y: 0.05 });
  const glow = texFxGroundQuad(DFX('darius_base_q_outterring_blur.png'), size, { color: 0xff7a40, opacity: 0, additive: true, y: 0.06 });
  const blur = texFxGroundQuad(DFX('darius_q_axe_blur_05.png'), size * 0.98, { color: 0xffffff, opacity: 0, additive: true, y: 0.07 });
  const trail = texFxGroundQuad(DFX('darius_base_q_darius_axe_spin_trail.png'), size * 1.02, { color: 0xffe9d0, opacity: 0, additive: true, y: 0.08 });
  spin.add(band, glow, blur, trail);
  const self = this; let lastA = null, dirSign = 0;
  const head = THREE.MathUtils.degToRad(DARIUS_Q_RING_HEAD_DEG);
  fx.add({ obj: g, life: 0.45, update: (e, dt, k) => {
    if (self.championId !== 'darius' || texFxOwnerGone(self)) { e.dead = true; return; }
    const c = self.root.position; g.position.set(c.x, 0, c.z);
    const tip = self._dariusAxeTipPos(); const a = Math.atan2(tip.z - c.z, tip.x - c.x);
    if (lastA != null && !dirSign) { let d = a - lastA; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; if (Math.abs(d) > 0.02) dirSign = d < 0 ? 1 : -1; }
    lastA = a;
    // 텍스처 꼬리는 각도가 커지는 쪽 - 도끼가 각도가 커지는 쪽으로 돌면 거울로 뒤집어 꼬리가 뒤를 따르게 한다.
    spin.scale.set(1, 1, dirSign === -1 ? -1 : 1);
    const headNow = dirSign === -1 ? -head : head;
    spin.rotation.y = headNow - a; // 회전 φ: 그림 각도 θ → 월드 θ - φ
    const env = texFxEnvelope(k, 0.12, 0.55);
    band.material.opacity = 0.95 * env; glow.material.opacity = 0.55 * env; blur.material.opacity = 0.45 * env; trail.material.opacity = 0.8 * env;
  } });
  return g;
};
// 적중: blade=true면 날(큰 섬광·피 튀김), 아니면 자루(작은 섬광).
CharacterController.prototype._dfx_hit = function(fx, pos, blade) {
  const p = _dfxV(pos); const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const U = BASE_UNIT;
  // 원작 영상: 날에 맞은 적에게 몸집만 한 흰 별빛 섬광(약 0.2초) + 붉은 십자 별빛, 그 뒤 몸 주변으로 붉은 피가 크게 튄다(약 1초).
  const W0 = U * (blade ? 2.6 : 1.1), S0 = U * (blade ? 2.8 : 1.2);
  const white = texFxSprite(DFX('darius_hiteffect.png'), W0, { additive: true, opacity: 1 , overlay: true });
  white.position.y = U * 0.8;
  const star = texFxSprite(DFX('red_flash_01.png'), S0, { additive: true, color: 0xff4a30, opacity: 1 , overlay: true });
  star.position.y = U * 0.85; g.add(white, star);
  const spray = [];
  if (blade) for (let i = 0; i < 4; i++) { // 서 있는 높이에서 튀는 피(카메라를 보는 판)
    const s = texFxSprite(DFX('darius_acidsplatter32.png'), U * (0.7 + Math.random() * 0.5), { color: 0xc00808, opacity: 0 });
    s.material.rotation = Math.random() * 6.28; s.position.set((Math.random() - 0.5) * U * 0.6, U * (0.6 + Math.random() * 0.6), (Math.random() - 0.5) * U * 0.6);
    s.userData.d = i * 0.03; spray.push(s); g.add(s);
  }
  let splat = null; const drops = [];
  if (blade) {
    splat = texFxGroundQuad(DFX('darius_acidsplatter32.png'), lolRangeToWorld(230), { color: 0x9a0606, opacity: 0.9, y: 0.035 });
    splat.rotation.z = Math.random() * Math.PI * 2; g.add(splat);
    for (let i = 0; i < 7; i++) {
      const s = texFxSprite(DFX('darius_blurdrops_deep_red.png'), U * (0.22 + Math.random() * 0.14), { opacity: 1, color: 0xd01010, frame: [4, 4, (Math.random() * 16) | 0] }); // 투명 배경 핏방울(bleed_blood_drop은 검은 배경 아이콘)
      const ang = Math.random() * Math.PI * 2, sp = U * (1.2 + Math.random() * 1.6);
      s.userData.v = new THREE.Vector3(Math.cos(ang) * sp, U * (1.6 + Math.random() * 1.6), Math.sin(ang) * sp);
      s.position.set(0, U * 0.8, 0); drops.push(s); g.add(s);
    }
  }
  fx.add({ obj: g, life: blade ? 1.3 : 0.3, update: (e, dt, k) => {
    const tf = e.t;
    const pop = Math.max(0, 1 - tf / 0.22);
    white.material.opacity = pop; white.scale.setScalar(W0 * (0.75 + 0.45 * (1 - pop)));
    star.material.opacity = Math.max(0, 1 - tf / 0.3); star.material.rotation = tf * 2;
    for (const s of spray) { const t = tf - s.userData.d; s.material.opacity = t < 0 ? 0 : 0.95 * (t < 0.5 ? 1 : Math.max(0, 1 - (t - 0.5) / 0.5)); s.scale.setScalar(s.scale.x * (1 + dt * 0.6)); s.position.y -= dt * U * 0.5; }
    if (splat) { const grow = Math.min(1, tf / 0.12); splat.scale.setScalar(0.5 + 0.5 * grow); splat.material.opacity = 0.85 * (tf < 0.8 ? 1 : Math.max(0, 1 - (tf - 0.8) / 0.5)); }
    for (const s of drops) { if (s.position.y <= 0.02) { s.material.opacity = Math.max(0, s.material.opacity - dt * 2); continue; } s.userData.v.y -= U * 9 * dt; s.position.addScaledVector(s.userData.v, dt); if (s.position.y < 0.02) s.position.y = 0.02; }
  } });
  return g;
};
// 회복(초록): 몸을 감싸는 빛 + 위로 오르는 반짝이 + 가운데 섬광.
CharacterController.prototype._dfx_heal = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this;
  const glow = texFxSprite('assets/characters/darius/skins/base/particles/global_ss_heal_glow-soft.png', U * 2.4, { additive: true, color: 0x43ff6a, opacity: 0 });
  glow.position.y = U * 0.9; g.add(glow);
  const core = texFxSprite(DFX('global_ss_heal_flash_core_2x2.png'), U * 1.6, { additive: true, color: 0x9dffb0, opacity: 0, frame: [2, 2, 0] });
  core.position.y = U * 0.9; g.add(core);
  const sparks = [];
  for (let i = 0; i < 8; i++) {
    const s = texFxSprite(DFX('global_ss_heal_sparkle_2x2.png'), U * 0.35, { additive: true, color: 0x7dff8a, opacity: 0, frame: [2, 2, i % 4] });
    const ang = (i / 8) * Math.PI * 2; s.userData.a = ang; s.userData.r = U * (0.35 + Math.random() * 0.25); s.userData.d = Math.random() * 0.3;
    sparks.push(s); g.add(s);
  }
  fx.add({ obj: g, life: 1.1, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) { e.dead = true; return; }
    g.position.set(self.root.position.x, 0, self.root.position.z);
    const env = texFxEnvelope(k, 0.12, 0.45);
    glow.material.opacity = 0.55 * env; core.material.opacity = 0.8 * Math.max(0, 1 - e.t / 0.35);
    for (const s of sparks) { const t = Math.max(0, e.t - s.userData.d); s.userData.a += dt * 3; s.position.set(Math.cos(s.userData.a) * s.userData.r, U * (0.2 + t * 1.6), Math.sin(s.userData.a) * s.userData.r); s.material.opacity = t > 0 ? 0.9 * texFxEnvelope(Math.min(1, t / 0.8), 0.15, 0.5) : 0; }
  } });
  return g;
};

/* ---------- W ---------- */
// 강화 동안 도끼날 붉은 빛(맞히거나 강화가 끝나면 사라진다).
CharacterController.prototype._dfx_wArmed = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this;
  const aura = texFxSprite(DFX('darius_aura_self.png'), U * 1.1, { additive: true, color: 0xff2a18, opacity: 0 });
  const smear = texFxSprite(DFX('darius_w_buff_weapon_03.png'), U * 1.0, { additive: true, color: 0xff5040, opacity: 0, frame: [2, 2, 0] });
  g.add(aura, smear);
  const armed = () => self.championId === 'darius' && (self.attackOverrides || []).some((o) => o.id === 'W' || o.slot === 'W');
  fx.add({ obj: g, life: 0.6, until: armed, update: (e, dt, k) => {
    if (self.championId !== 'darius' || !self.model || texFxOwnerGone(self)) { e.dead = true; return; }
    const tip = self._dariusAxeTipPos(); g.position.copy(tip);
    const on = armed() ? Math.min(1, e.t / 0.15) : Math.max(0, 1 - (e.t - 0.3) / 0.3);
    const pulse = 0.8 + 0.2 * Math.sin(performance.now() / 90);
    aura.material.opacity = 0.75 * on * pulse; smear.material.opacity = 0.6 * on; smear.material.rotation += dt * 4;
  } });
  return g;
};
CharacterController.prototype._dfx_wHit = function(fx, pos) { return this._dfx_hit(fx, pos, true); };

/* ---------- E ---------- */
// 끌려오는 적: 주황·붉은 섬광 + 다리우스 쪽으로 핏방울 줄.
CharacterController.prototype._dfx_ePull = function(fx, pos, toward) {
  const p = _dfxV(pos), t = _dfxV(toward), U = BASE_UNIT;
  const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const fire = texFxSprite(DFX('darius_env_mb_brazierfire_glow.png'), U * 1.4, { additive: true, color: 0xffb070, opacity: 0.95, overlay: true });
  fire.position.y = U * 0.8;
  const star = texFxSprite(DFX('red_flash_01.png'), U * 1.4, { additive: true, color: 0xff2a1a, opacity: 0.9, overlay: true });
  star.position.y = U * 0.85; g.add(fire, star);
  const dx = t.x - p.x, dz = t.z - p.z, drops = [];
  for (let i = 0; i < 6; i++) {
    const s = texFxGroundQuad(DFX('darius_acidsplatter32.png'), lolRangeToWorld(40 + Math.random() * 40), { color: 0x700808, opacity: 0, y: 0.035 });
    const f = (i + 0.5) / 6; s.position.set(dx * f * 0.85 + (Math.random() - 0.5) * U * 0.3, 0.035, dz * f * 0.85 + (Math.random() - 0.5) * U * 0.3); s.rotation.z = Math.random() * 6.28;
    s.userData.at = f * 0.3; drops.push(s); g.add(s);
  }
  fx.add({ obj: g, life: 1.2, update: (e, dt, k) => {
    fire.material.opacity = 0.95 * Math.max(0, 1 - e.t / 0.3); fire.scale.setScalar(U * 1.4 * (0.8 + e.t));
    star.material.opacity = 0.9 * Math.max(0, 1 - e.t / 0.25);
    for (const s of drops) s.material.opacity = e.t < s.userData.at ? 0 : 0.8 * (e.t < 0.8 ? 1 : Math.max(0, 1 - (e.t - 0.8) / 0.4));
  } });
  return g;
};

/* ---------- R ---------- */
CharacterController.prototype._dfx_rImpact = function(fx, pos) {
  const p = _dfxV(pos), U = BASE_UNIT; const g = new THREE.Group(); g.position.set(p.x, 0, p.z);
  const shadow = texFxGroundQuad(DFX('darius_base_r_sion_base_w_hit_groundshadow.png'), lolRangeToWorld(700), { color: 0x400000, opacity: 0, y: 0.033 });
  const blood = texFxGroundQuad(DFX('darius_props_ult_blood_spatter_ground.png'), lolRangeToWorld(520), { color: 0xffffff, opacity: 0, y: 0.036 });
  blood.rotation.z = Math.random() * 6.28;
  const swipe = texFxGroundQuad(DFX('darius_base_r_sion_base_w_hit_circle_swipe.png'), lolRangeToWorld(420), { color: 0xff3020, opacity: 0, additive: true, y: 0.045 });
  const star = texFxSprite(DFX('red_flash_01.png'), U * 3.2, { additive: true, color: 0xff2414, opacity: 1, overlay: true }); star.position.y = U * 0.9;
  const flash = texFxSprite(DFX('darius_sru_chaos_activation_flash.png'), U * 2.6, { additive: true, color: 0xff4030, opacity: 1, overlay: true }); flash.position.y = U * 1.2;
  g.add(shadow, blood, swipe, star, flash);
  const shards = [];
  for (let i = 0; i < 12; i++) {
    const s = texFxSprite(DFX('shards_02.png'), U * (0.25 + Math.random() * 0.2), { color: 0xc01010, opacity: 1, frame: [4, 2, i % 8] });
    const ang = Math.random() * Math.PI * 2, sp = U * (2 + Math.random() * 3);
    s.userData.v = new THREE.Vector3(Math.cos(ang) * sp, U * (2 + Math.random() * 3), Math.sin(ang) * sp); s.position.y = U * 0.7; shards.push(s); g.add(s);
  }
  fx.add({ obj: g, life: 2.6, update: (e, dt, k) => {
    const t = e.t;
    shadow.material.opacity = 0.85 * (t < 0.08 ? t / 0.08 : Math.max(0, 1 - (t - 0.08) / 0.9)); shadow.scale.setScalar(0.6 + 0.4 * Math.min(1, t / 0.12));
    blood.material.opacity = t < 0.1 ? t / 0.1 : t < 1.9 ? 1 : Math.max(0, 1 - (t - 1.9) / 0.7);
    swipe.material.opacity = 0.9 * Math.max(0, 1 - t / 0.35); swipe.rotation.z = t * 5;
    star.material.opacity = Math.max(0, 1 - t / 0.3); star.material.rotation = t * 1.5;
    flash.material.opacity = Math.max(0, 1 - t / 0.22);
    for (const s of shards) { if (s.position.y <= 0.02) { s.material.opacity = Math.max(0, s.material.opacity - dt * 1.5); continue; } s.userData.v.y -= U * 12 * dt; s.position.addScaledVector(s.userData.v, dt); if (s.position.y < 0.02) s.position.y = 0.02; }
  } });
  return g;
};

/* ---------- 패시브: 녹서스의 힘 ---------- */
// 몸 붉은 빛(재질 발광색 - 끝나면 되돌린다) + 도끼 끝 불꽃 + 발밑 붉은 균열(0.35초마다).
CharacterController.prototype._dfx_might = function(fx) {
  const U = BASE_UNIT, g = new THREE.Group(), self = this;
  const tipFire = texFxSprite(DFX('darius_base_p_axe_tip_fill.png'), U * 0.9, { additive: true, color: 0xff3a20, opacity: 0 });
  const tipFlare = texFxSprite(DFX('darius_base_p_axe_tip_flare.png'), U * 0.7, { additive: true, color: 0xff5030, opacity: 0 });
  const aura = texFxGroundQuad(DFX('darius_aura_self.png'), lolRangeToWorld(260), { color: 0xff1a10, opacity: 0, additive: true, y: 0.04 });
  g.add(tipFire, tipFlare, aura);
  const cracks = [];
  const tinted = [];
  if (self.model) self.model.traverse((o) => { if (o.isMesh && o.material && o.material.emissive && !o.userData.__dariusMightTint) { o.userData.__dariusMightTint = { c: o.material.emissive.clone(), i: o.material.emissiveIntensity }; tinted.push(o); } });
  const active = () => self.championId === 'darius' && self._darius && self._darius.empoweredUntil > performance.now();
  let crackAcc = 0;
  fx.add({ obj: g, life: 0.8, until: active, update: (e, dt, k) => {
    if (texFxOwnerGone(self)) e.dead = true; // 죽거나 빠지면 곧바로 끝낸다(아래에서 몸 색을 되돌린다)
    if (!e.dead) {
    const on = active() ? Math.min(1, e.t / 0.2) : Math.max(0, 1 - (e.t - 0.4) / 0.4);
    const tip = self._dariusAxeTipPos(); tipFire.position.copy(tip).sub(g.position); tipFlare.position.copy(tipFire.position);
    g.position.set(self.root.position.x, 0, self.root.position.z); tipFire.position.copy(tip).sub(g.position); tipFlare.position.copy(tipFire.position);
    const pulse = 0.85 + 0.15 * Math.sin(performance.now() / 70);
    tipFire.material.opacity = 0.8 * on * pulse; tipFlare.material.opacity = 0.7 * on; tipFlare.material.rotation += dt * 3;
    aura.material.opacity = 0.35 * on * pulse;
    for (const o of tinted) { const m = o.material; if (!m || !m.emissive) continue; m.emissive.setRGB(0.55 * on, 0.02 * on, 0.0); m.emissiveIntensity = 1; }
    crackAcc += dt;
    if (on > 0.5 && crackAcc > 0.35) {
      crackAcc = 0;
      const c = texFxGroundQuad(DFX('darius_base_p_eraged_rage_trail.png'), lolRangeToWorld(160), { color: 0xff2010, opacity: 0.9, additive: true, y: 0.045 });
      c.position.set(self.root.position.x + (Math.random() - 0.5) * U * 0.8, 0.045, self.root.position.z + (Math.random() - 0.5) * U * 0.8); c.rotation.z = Math.random() * 6.28;
      fx.add({ obj: c, life: 0.6, update: (ce, cdt, ck) => { c.material.opacity = 0.9 * (1 - ck); } });
      cracks.push(c);
    }
    if (on <= 0 && !active()) e.t = e.life;
    }
    if (e.t >= e.life || e.dead) for (const o of tinted) { const r = o.userData.__dariusMightTint; if (r && o.material && o.material.emissive) { o.material.emissive.copy(r.c); o.material.emissiveIntensity = r.i; } delete o.userData.__dariusMightTint; }
  } });
  return g;
};

/* ---------- 패시브 출혈 중첩 표시(원작 리소스 darius_hemo_counter_01~05 + darius_passive_overhead_max_stack) ---------- */
// 중첩 수만큼 핏방울(bleed_blood_drop)이 대상 가슴 높이에서 몸 둘레를 돌고(원작 R 영상: 1개 → 2개가 마주 보며 돈다),
// 5중첩이면 머리 위에 녹서스 문장(darius_base_p_icon)이 붉은 빛과 함께 뜬다. 출혈이 끝나면 사라진다.
// 온라인: 방장의 표시 상태(핏방울 보임·문장 보임)가 그대로 복제된다(참가자 쪽은 중첩 기록이 없어 스스로 바꾸지 않는다).
function _dfxUnitHeight(u) {
  if (u && u.__dfxH) return u.__dfxH;
  let h = BASE_UNIT * 1.8;
  try { const m = u && (u.model || u.mesh); if (m) { const b = new THREE.Box3().setFromObject(m); if (isFinite(b.max.y) && b.max.y > 0.2) h = b.max.y - Math.max(0, b.min.y); } } catch (e) {}
  if (u) u.__dfxH = h; return h;
}
CharacterController.prototype._dfx_bleedMark = function(fx, target) {
  if (!target) return null;
  const U = BASE_UNIT, g = new THREE.Group(), self = this, MAX = 5;
  const drops = [];
  for (let i = 0; i < MAX; i++) { const s = texFxSprite(DFX('bleed_blood_drop_alpha.png'), U * 0.5, { opacity: 1 }); s.visible = false; drops.push(s); g.add(s); }
  const glow = texFxSprite(DFX('darius_aura_self.png'), U * 1.5, { additive: true, color: 0xff1a10, opacity: 0.55 }); glow.visible = false;
  const crest = texFxSprite(DFX('darius_base_p_icon.png'), U * 1.05, { opacity: 1 }); crest.visible = false;
  g.add(glow, crest);
  const guest = () => typeof netGuestMode !== 'undefined' && netGuestMode;
  const live = () => self.championId === 'darius' && self._darius && typeof self._dariusLiveStacks === 'function' && self._dariusLiveStacks(target) > 0 && target.hp > 0;
  let ang = Math.random() * 6.28, shown = 0;
  fx.add({ obj: g, life: 0.4, until: () => (guest() ? !!g.parent : live()), update: (e, dt, k) => {
    if (!target || !(target.hp > 0) || (!guest() && self.championId !== 'darius')) { e.dead = true; return; }
    const p = getWorldPosition(target); const h = _dfxUnitHeight(target); const r = (getCollisionRadius(target) || U * 0.5) * 1.15;
    g.position.set(p.x, 0, p.z);
    if (!guest()) shown = live() ? Math.min(MAX, self._dariusLiveStacks(target)) : 0;
    else shown = drops.filter((d) => d.visible).length;
    ang += dt * 2.4;
    for (let i = 0; i < MAX; i++) {
      const d = drops[i];
      if (!guest()) d.visible = i < shown;
      if (!d.visible) continue;
      const a = ang + (i / Math.max(1, shown)) * Math.PI * 2;
      d.position.set(Math.cos(a) * r, h * 0.55 + Math.sin(ang * 1.7 + i) * U * 0.04, Math.sin(a) * r);
    }
    const max = shown >= MAX;
    if (!guest()) { crest.visible = max; glow.visible = max; }
    if (crest.visible) {
      const pulse = 1 + 0.06 * Math.sin(performance.now() / 140);
      crest.position.set(0, h + U * 0.95, 0); crest.scale.set(U * 1.05 * pulse, U * 1.05 * pulse, 1);
      glow.position.copy(crest.position); glow.material.opacity = 0.45 + 0.15 * Math.sin(performance.now() / 140);
    }
  } });
  return g;
};
// 출혈을 걸 때 그 대상의 표시가 없으면 만든다(대상마다 하나).
CharacterController.prototype._dariusEnsureBleedMark = function(target) {
  if (!target || typeof getTexFx !== 'function' || !getTexFx()) return;
  if (!this._dariusBleedMarks) this._dariusBleedMarks = new Map();
  const old = this._dariusBleedMarks.get(target);
  if (old && old.parent && getTexFx().list.some((f) => f.obj === old)) return;
  this._dariusBleedMarks.set(target, this._dariusFxPlay('bleedMark', target));
};
