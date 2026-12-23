/* ============================================================
   블리츠크랭크(Blitzcrank) 전투 로직 - 175차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 blitzcrank 항목(출처·추정 표시도 그쪽 주석).
   178차: 원작 형식 이펙트(blitzcrank_lol_vfx.js - 데이터를 못 읽으면 예전 단순 이펙트). 손·사슬은 여기서 그리고 원작 텍스처를 입힌다.

   - 패시브(마나 보호막): 체력이 30% 아래로 떨어지면 현재 마나 35%만큼 10초 보호막. 재사용 대기시간 90초.
   - Q(로켓 손): 0.25초 시전 뒤 오른손이 1079 직선으로 날아간다(모델의 오른손은 숨기고 손 모양과 사슬을 그린다).
     처음 맞은 적(미니언 포함)에게 마법 피해를 주고 기절시키며 블리츠크랭크 앞까지 끌어온다(끌려오는 동안 공용 강제 이동 = 공중에 뜸).
     빗나가면 손이 돌아온다. 손이 나가 있는 동안에는 다시 쓸 수 없다.
     178차: 손이 날아가는 동안과 맞힌 뒤 0.25초는 블리츠크랭크가 움직이거나 공격할 수 없다(위키 검색 결과 요약 - 아래 _blitzQHold).
   - W(폭주): 즉시. 이동 속도 60~80%(2.5초에 걸쳐 10%까지 줄고 남은 시간 10%), 공격 속도 30~70%가 5초. 끝나면 1.5초 30% 둔화.
   - E(강철 주먹): 즉시. 평타 초기화 + 다음 평타가 총 공격력 200% + 주문력 25% 물리 피해, 1초 공중에 뜸.
   - R(정전기장): 기본 지속 효과 - R이 재사용 대기 중이 아니면 평타 대상에 표식, 1초 뒤 감전 마법 피해.
     사용 시(0.25초 시전) - 반경 600 적에게 마법 피해 + 0.5초 침묵 + 보호막 파괴.
   ============================================================ */

CharacterController.prototype._blitzIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._blitzAimDir = function(mouseWorldPoint) {
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  return dir.setY(0).normalize();
};
CharacterController.prototype._blitzCastGate = function() {
  return this._blitzIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
CharacterController.prototype._blitzMagic = function(u, raw, isUltimate = false) {
  if (!u || u.hp <= 0 || u.isStructure) return 0;
  return applyDamage(u, { isUltimate, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
};
CharacterController.prototype._blitzDisposeMesh = function(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
};

// 178차: 원작 형식 이펙트 - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _bzLolPlay = (c, name, at, opts, net = true) => typeof blitzLolPlay === 'function' && blitzLolPlay(c, name, at, opts, net);
const _bzLolStop = (c, key) => { if (typeof blitzLolStop === 'function') blitzLolStop(c, key); };

/* ---------------- 패시브 - 마나 보호막 ---------------- */
CharacterController.prototype._blitzPassiveTick = function() {
  const s = this._blitz, p = this._champData().passive, now = performance.now();
  if (!this._blitzIsAlive() || now < s.passiveReadyAt) return;
  if (!(this.maxHp > 0) || this.hp >= this.maxHp * p.hpThreshold) return;
  const amount = p.manaPercent * Math.max(0, this.mp || 0) * getShieldReceivedMultiplier(this);
  s.passiveReadyAt = now + p.cooldownSec * 1000; // 마나가 0이어도 발동한 것으로 친다(원작: 발동 조건은 체력뿐)
  if (amount > 0) { addShield(this, 'blitzP', amount, p.shieldDurationSec); updateBars(this); }
  // 178차: 가슴 섬광 → 금빛 격자 구(보호막이 있는 동안 - _blitzShieldFxTick이 끈다)
  if (_bzLolPlay(this, 'Blitzcrank_Base_P_cas_shield', 'unit', {})) {
    if (amount > 0) { _bzLolPlay(this, 'Blitzcrank_Base_P_Shield_01', 'unit', { key: 'pShield' }); s.pShieldAmt = getShieldById(this, 'blitzP'); }
  } else if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.9, 0)), undefined, { color: 0xffd24a });
  debugSkillHit('Blitzcrank 패시브(마나 보호막)', this, { shield: amount.toFixed(1) });
};

// 178차: 보호막 이펙트 - 보호막이 줄면 맞은 불꽃, 다 없어지면 격자 구를 끈다
CharacterController.prototype._blitzShieldFxTick = function() {
  const s = this._blitz;
  if (s.pShieldAmt == null) return;
  const now = performance.now(), amt = getShieldById(this, 'blitzP');
  if (amt < s.pShieldAmt - 0.5 && amt > 0 && now >= (s.pHitFxAt || 0)) { s.pHitFxAt = now + 250; _bzLolPlay(this, 'Blitzcrank_Base_P_Shield_hit_01', 'unit', {}); }
  if (amt <= 0) { _bzLolStop(this, 'pShield'); s.pShieldAmt = null; } else s.pShieldAmt = amt;
};

/* ---------------- 시전 공통 ---------------- */
// 시전 시간 동안 잠그고(clip 재생) fire()를 부른 뒤, 남은 모션은 이동으로 끊을 수 있는 후딜(럭스와 같은 처리).
// hold: fire() 뒤에도 행동을 잡아 둔다(Q - 손이 날아가는 동안) - _blitzQRelease가 푼다
CharacterController.prototype._blitzBeginCast = function(slot, dir, castTimeSec, fire, hold = false) {
  const key = 'blitz' + slot;
  if (dir) this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clipName = 'Spell' + { Q: 1, W: 2, E: 3, R: 4 }[slot];
  const clip = this.findAnimation(clipName);
  this.playFirstAvailable([clipName], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._blitzIsAlive()) return;
    this.currentPhase = 'ACTIVE';
    fire();
    if (this.currentActionKey !== key) return;
    if (hold && this._blitz.qHold) return; // 손이 날아가는 동안은 움직이거나 공격할 수 없다
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
    if (hold && this._blitz.qHold) return;
    if (this.currentActionKey === key) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, Math.max(castTimeSec + 0.05, clip ? clip.duration : castTimeSec + 0.3) * 1000);
  this._actionTimers.push(doneTimer);
};

/* ---------------- Q - 로켓 손 ---------------- */
// 모델의 오른손 - 주먹 메시는 뼈대 맨 위에 따로 붙은 R_hand_grab 뼈에 입혀져 있다(원작이 Q 때 이 뼈만 떼어 날리는 구조).
// 손이 나가 있는 동안 그 뼈 크기를 0에 가깝게 줄여 숨긴다(mixer가 매 프레임 덮어쓰므로 _blitzUpdate에서 다시 건다).
// 사슬은 팔 끝 손목(R_hand - 팔뚝의 자식)에서 나온다.
CharacterController.prototype._blitzHandBone = function() {
  const s = this._blitz;
  if (s.handBone === undefined) {
    const m = this.model;
    s.handBone = (m && (m.getObjectByName('R_hand_grab') || m.getObjectByName('R_hand'))) || null;
    s.handBoneScale = s.handBone ? s.handBone.scale.clone() : null;
    s.wristBone = (m && m.getObjectByName('R_hand')) || s.handBone;
  }
  return s.handBone;
};
CharacterController.prototype._blitzHandWorldPos = function() {
  this._blitzHandBone();
  const b = this._blitz.wristBone;
  if (b) { b.updateMatrixWorld(true); return new THREE.Vector3().setFromMatrixPosition(b.matrixWorld); }
  return this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0));
};
// 178차: 원작 주먹·사슬 텍스처(Blitzcrank_Base_Z_fist·Z_cable - 원작 메시는 공개되지 않아 모양은 단순 도형)
const BLITZ_TEX_DIR = 'assets/lolvfx/assets/characters/blitzcrank/skins/base/particles/';
const _blitzTex = {};
function _blitzLoadTex(name) {
  if (_blitzTex[name] !== undefined) return _blitzTex[name];
  _blitzTex[name] = null;
  if (typeof THREE === 'undefined' || !THREE.TextureLoader || typeof document === 'undefined') return null;
  try {
    const t = new THREE.TextureLoader().load(BLITZ_TEX_DIR + name + '.png');
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if ('colorSpace' in t && THREE.SRGBColorSpace) t.colorSpace = THREE.SRGBColorSpace;
    _blitzTex[name] = t;
  } catch (e) { _blitzTex[name] = null; }
  return _blitzTex[name];
}
// 손 모양(주먹 + 손목 고리)과 사슬 - 단순 도형. 사슬은 길이 1짜리 원기둥을 늘려 쓴다.
CharacterController.prototype._blitzMakeFist = function() {
  const g = new THREE.Group();
  const fistTex = _blitzLoadTex('blitzcrank_base_z_fist'), cableTex = _blitzLoadTex('blitzcrank_base_z_cable');
  // 공식 Q1 영상: 갈색 도는 금빛 주먹(손등·손가락 마디·손목 고리 모두 금빛), 푸른 회색 마디 사슬.
  //   주먹 텍스처는 여러 부품을 모은 그림이라 둥근 금빛 판 한 칸만 잘라 입힌다(178차 1차 녹화: 통째로 입히니 검은 상자처럼 보였다).
  let plateMap = null;
  if (fistTex) { plateMap = fistTex.clone(); plateMap.needsUpdate = true; plateMap.repeat.set(0.38, 0.38); plateMap.offset.set(0.05, 0.6); }
  // 264차: 2차 녹화에서 위에서 본 주먹이 어두운 갈색 원판으로 보였다 - 공식 Q1 영상 주먹은 밝은 금빛이다(스스로 빛을 조금 더)
  const gold = new THREE.MeshStandardMaterial({ color: plateMap ? 0xffe6a8 : 0xe8b440, map: plateMap, emissive: 0x6a440c, metalness: 0.4, roughness: 0.45 });
  const brown = new THREE.MeshStandardMaterial({ color: 0xc8902e, emissive: 0x3a2408, metalness: 0.4, roughness: 0.5 });
  // 둥근 주먹(손등 판·손가락 마디 넷·엄지) + 손목 고리. 크기는 모델 주먹과 비슷하게(지름 약 70).
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.5, 16, 12), gold);
  fist.scale.set(1.05, 0.85, 1.05);
  const plate = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), gold); // 손등 판(위가 볼록)
  plate.position.set(0, 0.18, -0.05);
  g.add(fist, plate);
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), brown);
    k.position.set(-0.32 + i * 0.21, 0.05, 0.45);
    g.add(k);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.42, 8), brown);
  thumb.rotation.z = Math.PI / 2; thumb.position.set(0.5, -0.1, 0.22);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 0.38, 14), brown);
  cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.55;
  g.add(thumb, cuff);
  g.scale.setScalar(lolRangeToWorld(95)); // 264차: 공식 Q1 영상 - 날아가는 주먹이 블리츠크랭크 팔뚝만 하다(70 → 95)
  const chainGeo = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true); chainGeo.rotateX(Math.PI / 2); chainGeo.translate(0, 0, 0.5);
  const chainMap = cableTex ? cableTex.clone() : null;
  if (chainMap) { chainMap.needsUpdate = true; chainMap.wrapS = chainMap.wrapT = THREE.RepeatWrapping; }
  // 사슬은 위에서 비치는 빛을 옆으로 받아 어두워진다 - 텍스처를 스스로 빛나게(emissiveMap) 해 원작처럼 밝은 푸른 회색으로
  const chain = new THREE.Mesh(chainGeo, new THREE.MeshStandardMaterial({ color: chainMap ? 0xffffff : 0x8a9bb0, map: chainMap, emissive: 0x9aa4b0, emissiveMap: chainMap, metalness: 0.5, roughness: 0.5 }));
  if (typeof scene !== 'undefined') { scene.add(g); scene.add(chain); }
  if (typeof netMirror === 'function') { netMirror(g); netMirror(chain); } // 100차 방식: 온라인 대전 참가자 화면에도
  return { fist: g, chain };
};
CharacterController.prototype._blitzDisposeHook = function() {
  const h = this._blitz && this._blitz.hook;
  if (!h) return;
  this._blitzDisposeMesh(h.mesh && h.mesh.fist); this._blitzDisposeMesh(h.mesh && h.mesh.chain);
  this._blitz.hook = null;
  const b = this._blitz.handBone;
  if (b && this._blitz.handBoneScale) b.scale.copy(this._blitz.handBoneScale);
};
CharacterController.prototype._blitzCastQ = function(mouseWorldPoint, free = false) {
  if (!this._blitzCastGate()) return;
  if (this._blitz.hook) return; // 손이 아직 나가 있다
  const q = this._champData().Q;
  const dir = this._blitzAimDir(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  this._blitzBeginCast('Q', dir, q.castTimeSec, () => {
    const origin = this.root.position.clone();
    const start = this._blitzHandWorldPos();
    this._blitz.qHold = true; this._blitz.qHoldUntil = 0;
    this._blitz.hook = {
      phase: 'out', dir: dir.clone(), origin, traveled: 0,
      maxDist: lolRangeToWorld(q.range), halfWidth: lolRangeToWorld(q.width) * 0.5, speed: lolRangeToWorld(q.missileSpeed),
      pos: new THREE.Vector3(start.x, start.y, start.z), height: Math.max(BASE_UNIT * 0.4, start.y - origin.y),
      lvl, ap: this.stats.abilityPower || 0, unit: null, pullUntil: 0,
      mesh: this._blitzMakeFist(),
    };
    this._blitzSyncHookMesh();
    // 178차: 손목 섬광·증기 + 원작 손 이펙트(Q_mis - 빛·꼬리·연기, 손 위치를 따라간다: 함수라 이 화면에만)
    const hook = this._blitz.hook;
    if (_bzLolPlay(this, 'Blitzcrank_Base_Q_cas', 'bone', { bone: 'R_hand' })) {
      _bzLolPlay(this, 'Blitzcrank_Base_Q_mis', 'proj', { getPos: () => (this._blitz.hook === hook && hook.phase === 'out' ? hook.pos : null), dir }, false);
    }
  }, true);
};
CharacterController.prototype._blitzTickHook = function(dt) {
  const h = this._blitz.hook;
  if (!h) return;
  const q = this._champData().Q;
  if (h.phase === 'out') {
    const prev = h.traveled;
    h.traveled = Math.min(h.maxDist, h.traveled + h.speed * dt);
    // 이번 프레임에 손이 지나간 구간에 닿은 적 중 가장 앞의 대상(노틸러스 Q·공용 직선 판정과 같은 기준)
    let best = null;
    for (const u of getAllEnemyUnits()) {
      if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) continue;
      if (typeof canRealmInteract === 'function' && !canRealmInteract(this, u)) continue;
      const up = getWorldPosition(u); if (!up) continue;
      const r = getCollisionRadius(u);
      const contact = missileSweepContact(up.x - h.origin.x, up.z - h.origin.z, h.dir.x, h.dir.z, prev, h.traveled, h.halfWidth + r); // 240차
      if (contact < 0) continue;
      if (!best || contact < best.contact) best = { u, contact };
    }
    h.pos.set(h.origin.x + h.dir.x * h.traveled, h.origin.y + h.height, h.origin.z + h.dir.z * h.traveled);
    if (best) { h.pos.set(h.origin.x + h.dir.x * best.contact, h.origin.y + h.height, h.origin.z + h.dir.z * best.contact); this._blitzHookHit(best.u); }
    else if (h.traveled >= h.maxDist - 1e-6) { h.phase = 'return'; this._blitzQRelease(); debugSkillMiss('Blitzcrank Q(로켓 손)', '맞은 대상 없음'); }
  } else if (h.phase === 'pull') {
    const u = h.unit;
    const up = u && getWorldPosition(u);
    if (!u || u.hp <= 0 || !up || (!u._pullState && performance.now() >= h.pullUntil)) h.phase = 'return';
    else h.pos.set(up.x, (up.y || 0) + h.height, up.z);
  }
  else if (h.phase === 'return') { // 끝에 닿은 프레임에는 그 자리에 둔다(다음 프레임부터 돌아온다)
    const to = this._blitzHandWorldPos();
    const d = to.clone().sub(h.pos); const len = d.length();
    const step = lolRangeToWorld(q.returnSpeed) * dt;
    if (len <= step + 1e-4) { this._blitzDisposeHook(); return; }
    h.pos.addScaledVector(d.divideScalar(len), step);
  }
  this._blitzSyncHookMesh();
};
CharacterController.prototype._blitzHookHit = function(u) {
  const h = this._blitz.hook, q = this._champData().Q;
  const raw = skillVal(q.damageByLevel, h.lvl) + q.apRatio * h.ap;
  this._blitzMagic(u, raw);
  debugSkillHit('Blitzcrank Q(로켓 손)', u, { dmg: raw.toFixed(1) });
  this._blitz.qHoldUntil = performance.now() + q.selfLockAfterHitSec * 1000; // 맞힌 뒤 0.25초 더 묶인다
  const hitFx = _bzLolPlay(this, 'Blitzcrank_Base_Q_mis_return', 'unit', { unit: u }); // 178차: 원작 끌어올 때 이펙트(섬광·번개 조각·연기)
  if (!(u.hp > 0) || !u.mesh) { h.phase = 'return'; return; }
  applyStatus(u, { id: 'blitzQ_stun', type: 'STUN', duration: q.stunSec, value: 1, source: this }); // 178차: 끌려오며 기절
  _bzLolPlay(this, 'Blitzcrank_Base_Q_tar_stun', 'unit', { unit: u, stopAfter: q.stunSec }); // 264차: 머리 위 보라 소용돌이(공식 Q1 영상 0.4~0.9초)
  // 블리츠크랭크 바로 앞(두 몸이 맞닿는 거리)까지 끌어온다 - 공용 강제 이동(tickPullEffects)이 끌려가는 동안 공중에 뜸을 건다.
  const from = u.mesh.position.clone();
  const me = this.root.position;
  const dir = new THREE.Vector3(from.x - me.x, 0, from.z - me.z);
  const dist = dir.length();
  if (dist > 1e-6) dir.divideScalar(dist); else dir.copy(h.dir);
  const stopAt = getCollisionRadius(this) + getCollisionRadius(u);
  const pullDist = Math.max(0, dist - stopAt);
  const duration = Math.max(0.05, pullDist / lolRangeToWorld(q.pullSpeed));
  const to = new THREE.Vector3(me.x + dir.x * stopAt, from.y, me.z + dir.z * stopAt);
  if (pullDist > 1e-4) u._pullState = { from, to, duration, elapsed: 0 };
  h.phase = 'pull'; h.unit = u; h.pullUntil = performance.now() + duration * 1000 + 50;
  if (!hitFx && typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', h.pos.clone(), undefined, { color: 0xffc65a });
};
CharacterController.prototype._blitzQRelease = function() {
  const s = this._blitz;
  if (!s || !s.qHold) return;
  s.qHold = false; s.qHoldUntil = 0;
  if (this.currentActionKey === 'blitzQ') { this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = true; this._resumeAfterAction(); }
};
CharacterController.prototype._blitzSyncHookMesh = function() {
  const h = this._blitz.hook;
  if (!h || !h.mesh) return;
  const { fist, chain } = h.mesh;
  fist.position.copy(h.pos);
  const from = this._blitzHandWorldPos();
  const look = h.phase === 'out' ? h.pos.clone().add(h.dir) : h.pos.clone().add(h.pos.clone().sub(from).setY(0));
  fist.lookAt(look.x, h.pos.y, look.z);
  const len = Math.max(1e-3, from.distanceTo(h.pos));
  const thick = lolRangeToWorld(12); // 178차: 공식 Q1 영상의 사슬 굵기. 264차: 주먹을 키운 영상 비교에서 사슬이 주먹 폭의 1/4쯤이라 지름 16 → 24
  chain.position.copy(from); chain.scale.set(thick, thick, len); chain.lookAt(h.pos);
  const map = chain.material && chain.material.map;
  if (map) map.repeat.set(1, len / lolRangeToWorld(28)); // 사슬 마디 간격 약 28
};

/* ---------------- W - 폭주 ---------------- */
CharacterController.prototype._blitzCastW = function(mouseWorldPoint, free = false) {
  if (!this._blitzCastGate()) return;
  if (!this._payCost('W', free)) return;
  const w = this._champData().W;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  const peak = skillVal(w.moveSpeedPercentByLevel, lvl) / 100, min = w.moveSpeedMinPercent / 100;
  // 2.5초에 걸쳐 peak → 10%로 줄어드는 몫(선형 감쇠)과 5초 내내 남는 10% 몫으로 나눠 건다.
  applyStatus(this, { id: 'blitzW_ms_min', type: 'MS_BUFF', duration: w.durationSec, value: min });
  applyStatus(this, { id: 'blitzW_ms_decay', type: 'MS_BUFF', duration: w.moveSpeedDecaySec, value: Math.max(0, peak - min), decayLinear: true });
  applyStatus(this, { id: 'blitzW_as', type: 'AS_BUFF', duration: w.durationSec, value: skillVal(w.attackSpeedPercentByLevel, lvl) / 100 });
  this._blitz.wEndAt = performance.now() + w.durationSec * 1000;
  if (typeof this.recomputeStats === 'function') this.recomputeStats();
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  // 178차: 증기 분출 + 폭주 중 뒤로 흐르는 빛줄기(5초)
  if (_bzLolPlay(this, 'Blitzcrank_Base_W_cas', 'unit', {})) _bzLolPlay(this, 'Blitzcrank_Base_W_buf', 'unit', { key: 'wBuf', stopAfter: w.durationSec });
  else if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0)), undefined, { color: 0x9fe8ff });
  debugSkillHit('Blitzcrank W(폭주)', this, { ms: peak, as: skillVal(w.attackSpeedPercentByLevel, lvl) });
};

/* ---------------- E - 강철 주먹 ---------------- */
CharacterController.prototype._blitzCastE = function(mouseWorldPoint, free = false) {
  if (!this._blitzCastGate()) return;
  if (!this._payCost('E', free)) return;
  const e = this._champData().E;
  this._blitz.eUntil = performance.now() + e.durationSec * 1000;
  this._blitz.eLvl = Math.max(1, this.skillLevels.E || 1);
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  const db = this._championAbilityDbEntry();
  const clips = (db && db.E && db.E.empoweredAttackClips || []).filter((c) => this.findAnimation && this.findAnimation(c));
  if (clips.length) this.registerAttackOverride({ id: 'blitzE', clips, priority: 10, oneShot: true, uses: 1, durationSec: e.durationSec, beatsCrit: true });
  // 178차: 두 주먹·몸에 보라 전기(강화가 끝나면 _blitzConsumeE가 끈다)
  if (_bzLolPlay(this, 'Blitzcrank_Base_E_pfist_01', 'bone', { bone: 'R_hand', key: 'eR' })) {
    _bzLolPlay(this, 'Blitzcrank_Base_E_pfist_02', 'bone', { bone: 'L_hand', key: 'eL' });
    _bzLolPlay(this, 'Blitzcrank_Base_E_buf', 'unit', { key: 'eBody' });
  } else if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this._blitzHandWorldPos(), undefined, { color: 0xffd36b });
  debugSkillHit('Blitzcrank E(강철 주먹) 준비', this);
};
CharacterController.prototype._blitzEArmed = function() {
  return !!(this._blitz && this._blitz.eUntil > performance.now());
};
CharacterController.prototype._blitzConsumeE = function() {
  this._blitz.eUntil = 0;
  this.clearAttackOverride('blitzE');
  _bzLolStop(this, 'eR'); _bzLolStop(this, 'eL'); _bzLolStop(this, 'eBody');
};
// 강화 평타 적중: 평타가 이미 총 공격력 100%를 줬으니 나머지(100% + 주문력 25%)를 더하고 1초 띄운다.
CharacterController.prototype._blitzEOnHit = function(target) {
  const e = this._champData().E;
  const bonus = (e.totalAdRatio - 1) * (this.stats.attackDamage || 0) + e.apRatio * (this.stats.abilityPower || 0);
  this._blitzConsumeE();
  if (bonus > 0) applyDamage(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
  if (target.hp > 0 && !target.isStructure) applyStatus(target, { id: 'blitzE_knockup', type: 'KNOCKUP', duration: e.knockupSec, value: 1, source: this });
  if (_bzLolPlay(this, 'Blitzcrank_Base_E_tar_1', 'unit', { unit: target })) _bzLolPlay(this, 'Blitzcrank_Base_E_tar_blood', 'unit', { unit: target }); // 178차: 보라 섬광 + 피
  else if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', getWorldPosition(target).clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color: 0xffd36b });
  debugSkillHit('Blitzcrank E(강철 주먹)', target, { bonus: bonus.toFixed(1) });
};

/* ---------------- R - 정전기장 ---------------- */
CharacterController.prototype._blitzRPassiveOn = function() {
  return (this.skillLevels.R || 0) >= 1 && !((this.cooldowns && this.cooldowns.R) > 0);
};
// controller_combat.js _onBasicAttackHit()에서: E 강화 평타 처리 + R 기본 지속 효과(감전 표식)
CharacterController.prototype._blitzOnBasicAttackHit = function(target, overrideId) {
  if (!target || !this._blitz) return;
  if (overrideId === 'blitzE' || this._blitzEArmed()) this._blitzEOnHit(target);
  else _bzLolPlay(this, 'Blitzcrank_Base_BA_tar', 'unit', { unit: target }); // 178차: 평타 적중 불꽃
  if (target.hp > 0 && !target.isStructure && !target.isWard && this._blitzRPassiveOn() && !this._blitz.zaps.has(target)) {
    this._blitz.zaps.set(target, { at: performance.now() + this._champData().R.passiveDelaySec * 1000, lvl: this.skillLevels.R });
    _bzLolPlay(this, 'Blitzcrank_Base_R_ZapTargetIndicator', 'unit', { unit: target }); // 178차: 머리 위 전기 공(1초)
  }
};
// 구조물을 친 강화 평타 - 추가 물리 피해만(공중에 뜸·감전 없음).
CharacterController.prototype._blitzOnStructureHit = function(target, applyFn) {
  if (!this._blitzEArmed()) return;
  const e = this._champData().E;
  const bonus = (e.totalAdRatio - 1) * (this.stats.attackDamage || 0) + e.apRatio * (this.stats.abilityPower || 0);
  this._blitzConsumeE();
  if (bonus > 0 && applyFn) applyFn(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, source: this });
};
CharacterController.prototype._blitzTickZaps = function() {
  const now = performance.now(), r = this._champData().R;
  for (const [u, z] of this._blitz.zaps) {
    if (now < z.at) continue;
    this._blitz.zaps.delete(u);
    if (!u || u.hp <= 0) continue;
    if (typeof canRealmInteract === 'function' && !canRealmInteract(this, u)) continue;
    const raw = skillVal(r.passiveDamageByLevel, z.lvl) + skillVal(r.passiveApRatioByLevel, z.lvl) * (this.stats.abilityPower || 0) + r.passiveMaxManaRatio * (this.maxMp || 0);
    this._blitzMagic(u, raw);
    if (!_bzLolPlay(this, 'Blitzcrank_Base_R_tar_passive', 'unit', { unit: u }) && typeof vfx !== 'undefined' && vfx) // 178차: 하늘에서 번개
      vfx.spawn('hit', getWorldPosition(u).clone().add(new THREE.Vector3(0, BASE_UNIT * 1.1, 0)), undefined, { color: 0x8fd8ff });
    debugSkillHit('Blitzcrank R 기본 지속 효과(감전)', u, { dmg: raw.toFixed(1) });
  }
};
CharacterController.prototype._blitzCastR = function(mouseWorldPoint, free = false) {
  if (!this._blitzCastGate()) return;
  if (!this._payCost('R', free)) return;
  const r = this._champData().R;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  this._blitzBeginCast('R', null, r.castTimeSec, () => {
    const center = this.root.position.clone();
    const raw = skillVal(r.damageByLevel, lvl) + r.apRatio * (this.stats.abilityPower || 0);
    let hits = 0;
    for (const { unit } of findEnemiesInRadius(center, r.radius)) {
      if (!unit || unit.hp <= 0 || unit.isStructure || unit.isWard) continue;
      if (typeof canRealmInteract === 'function' && !canRealmInteract(this, unit)) continue;
      if (typeof clearShields === 'function') { clearShields(unit); updateBars(unit); } // 보호막 파괴(피해보다 먼저)
      this._blitzMagic(unit, raw, true);
      if (unit.hp > 0) applyStatus(unit, { id: 'blitzR_silence', type: 'SILENCE', duration: r.silenceSec, value: 1, source: this });
      _bzLolPlay(this, 'Blitzcrank_Base_R_tar', 'unit', { unit }); // 178차: 파란 반짝이
      hits++;
    }
    if (!_bzLolPlay(this, 'Blitzcrank_Base_R_cas', 'fixed', { position: center }) && typeof vfx !== 'undefined' && vfx && vfx.groundShockwave) // 178차: 번개 그물
      vfx.groundShockwave(center, lolRangeToWorld(r.radius), 0x8fd8ff, 0.45);
    debugSkillHit('Blitzcrank R(정전기장)', this, { hits });
  });
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._blitzUpdate = function(dt) {
  if (this.championId !== 'blitzcrank' || !this._blitz) return;
  const s = this._blitz, now = performance.now();
  this._blitzPassiveTick();
  this._blitzShieldFxTick();
  this._blitzTickHook(dt);
  if (s.qHold && (s.qHoldUntil ? now >= s.qHoldUntil : !s.hook)) this._blitzQRelease();
  if (typeof blitzLolVfxTick === 'function') blitzLolVfxTick(this); // 178차: 등 증기·R 기본 지속 가슴 빛
  // 손이 나가 있는 동안 모델의 오른손을 숨긴다(mixer가 이번 프레임 뼈 크기를 덮어쓴 뒤)
  if (s.hook && this._blitzHandBone()) s.handBone.scale.setScalar(1e-3);
  if (s.eUntil && s.eUntil <= now) this._blitzConsumeE();
  if (s.wEndAt && now >= s.wEndAt) {
    s.wEndAt = 0;
    if (this._blitzIsAlive()) {
      const w = this._champData().W;
      applyStatus(this, { id: 'blitzW_slow', type: 'SLOW', duration: w.endSlowSec, value: w.endSlowPercent / 100 });
      _bzLolPlay(this, 'Blitzcrank_Base_W_Overdrive_Tires_01', 'unit', { key: 'wSlow', stopAfter: w.endSlowSec }); // 178차: 발밑 금빛 전기
    }
  }
  if (s.zaps.size) this._blitzTickZaps();
};
CharacterController.prototype._blitzReset = function() {
  if (this._blitz) this._blitzDisposeHook();
  for (const k of ['pShield', 'wBuf', 'wSlow', 'eR', 'eL', 'eBody']) _bzLolStop(this, k);
  this._blitz = { passiveReadyAt: 0, hook: null, wEndAt: 0, eUntil: 0, eLvl: 1, zaps: new Map() }; // 손 뼈는 다음에 쓸 때 지금 모델에서 다시 찾는다
  if (typeof this.clearAttackOverride === 'function') this.clearAttackOverride('blitzE');
};
// 죽으면: 손·사슬을 거두고 강화 평타·감전 표식·폭주 끝 둔화를 지운다(패시브 재사용 대기시간은 남는다).
CharacterController.prototype._blitzOnDeath = function() {
  if (!this._blitz) return;
  const ready = this._blitz.passiveReadyAt;
  this._blitzReset();
  this._blitz.passiveReadyAt = ready;
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.blitzcrank = {
  onHit(c, target, ctx) { c._blitzOnBasicAttackHit(target, ctx.overrideId); }, // 175차: 강철 주먹·정전기장 감전 표식
  deferOverrideConsume: ['blitzE'], // 175차: 강철 주먹도 실제로 맞힐 때 소모(_blitzConsumeE)
  onStructureHit(c, target, applyFn) { c._blitzOnStructureHit(target, applyFn); }, // 175차: 강철 주먹은 구조물에도 추가 피해
};

// 196차: 캐릭터 본체(character_controller.js) 안의 블리츠크랭크 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.blitzcrank = {
  update(c, dt) { c._blitzUpdate(dt); },
  onDeath(c) { if (typeof c._blitzOnDeath === 'function') c._blitzOnDeath(); }, // 175차: 손·사슬·강화 평타·감전 표식 정리(197차에 옮김)
};
