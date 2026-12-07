/* ============================================================
   블리츠크랭크(Blitzcrank) 전투 로직 - 175차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 blitzcrank 항목(출처·추정 표시도 그쪽 주석). 이번 차수는 전투 로직만 넣었고,
   이펙트는 단순한 도형(손·사슬·고리)이다 - 원작 형식 이펙트는 다음 차수.

   - 패시브(마나 보호막): 체력이 30% 아래로 떨어지면 현재 마나 35%만큼 10초 보호막. 재사용 대기시간 90초.
   - Q(로켓 손): 0.25초 시전 뒤 오른손이 1079 직선으로 날아간다(모델의 오른손은 숨기고 손 모양과 사슬을 그린다).
     처음 맞은 적(미니언 포함)에게 마법 피해를 주고 블리츠크랭크 앞까지 끌어온다(끌려오는 동안 공용 강제 이동 = 공중에 뜸).
     빗나가면 손이 돌아온다. 손이 나가 있는 동안에는 다시 쓸 수 없다.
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

/* ---------------- 패시브 - 마나 보호막 ---------------- */
CharacterController.prototype._blitzPassiveTick = function() {
  const s = this._blitz, p = this._champData().passive, now = performance.now();
  if (!this._blitzIsAlive() || now < s.passiveReadyAt) return;
  if (!(this.maxHp > 0) || this.hp >= this.maxHp * p.hpThreshold) return;
  const amount = p.manaPercent * Math.max(0, this.mp || 0) * getShieldReceivedMultiplier(this);
  s.passiveReadyAt = now + p.cooldownSec * 1000; // 마나가 0이어도 발동한 것으로 친다(원작: 발동 조건은 체력뿐)
  if (amount > 0) { addShield(this, 'blitzP', amount, p.shieldDurationSec); updateBars(this); }
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.9, 0)), undefined, { color: 0xffd24a });
  debugSkillHit('Blitzcrank 패시브(마나 보호막)', this, { shield: amount.toFixed(1) });
};

/* ---------------- 시전 공통 ---------------- */
// 시전 시간 동안 잠그고(clip 재생) fire()를 부른 뒤, 남은 모션은 이동으로 끊을 수 있는 후딜(럭스와 같은 처리).
CharacterController.prototype._blitzBeginCast = function(slot, dir, castTimeSec, fire) {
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
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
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
// 손 모양(주먹 + 손목 고리)과 사슬 - 단순 도형. 사슬은 길이 1짜리 원기둥을 늘려 쓴다.
CharacterController.prototype._blitzMakeFist = function() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a63a, metalness: 0.7, roughness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x5b5a57, metalness: 0.6, roughness: 0.5 });
  // 둥근 주먹(손등 판·손가락 마디 넷·엄지) + 손목 고리 + 뒤로 뿜는 불꽃. 크기는 모델 주먹과 비슷하게(지름 약 60).
  const fist = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10), gold);
  fist.scale.set(1, 0.85, 1.05);
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.25, 0.75), dark);
  plate.position.set(0, 0.38, -0.05);
  g.add(fist, plate);
  for (let i = 0; i < 4; i++) {
    const k = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), gold);
    k.position.set(-0.3 + i * 0.2, 0.1, 0.48);
    g.add(k);
  }
  const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.4, 8), gold);
  thumb.rotation.z = Math.PI / 2; thumb.position.set(0.48, -0.12, 0.25);
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.42, 0.35, 12), dark);
  cuff.rotation.x = Math.PI / 2; cuff.position.z = -0.55;
  const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.9, 8), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  flame.rotation.x = -Math.PI / 2; flame.position.z = -1.15; flame.name = 'flame';
  g.add(thumb, cuff, flame);
  g.scale.setScalar(lolRangeToWorld(62));
  const chainGeo = new THREE.CylinderGeometry(1, 1, 1, 6, 1, true); chainGeo.rotateX(Math.PI / 2); chainGeo.translate(0, 0, 0.5);
  const chain = new THREE.Mesh(chainGeo, new THREE.MeshStandardMaterial({ color: 0x8a8d91, metalness: 0.8, roughness: 0.4 }));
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
    this._blitz.hook = {
      phase: 'out', dir: dir.clone(), origin, traveled: 0,
      maxDist: lolRangeToWorld(q.range), halfWidth: lolRangeToWorld(q.width) * 0.5, speed: lolRangeToWorld(q.missileSpeed),
      pos: new THREE.Vector3(start.x, start.y, start.z), height: Math.max(BASE_UNIT * 0.4, start.y - origin.y),
      lvl, ap: this.stats.abilityPower || 0, unit: null, pullUntil: 0,
      mesh: this._blitzMakeFist(),
    };
    this._blitzSyncHookMesh();
  });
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
      const rx = up.x - h.origin.x, rz = up.z - h.origin.z;
      const along = rx * h.dir.x + rz * h.dir.z;
      if (along < -r || along < prev - r || along > h.traveled + r) continue;
      const lateral = Math.abs(rx * h.dir.z - rz * h.dir.x);
      if (lateral > h.halfWidth + r) continue;
      const contact = Math.max(0, along - r);
      if (!best || contact < best.contact) best = { u, contact };
    }
    h.pos.set(h.origin.x + h.dir.x * h.traveled, h.origin.y + h.height, h.origin.z + h.dir.z * h.traveled);
    if (best) { h.pos.set(h.origin.x + h.dir.x * best.contact, h.origin.y + h.height, h.origin.z + h.dir.z * best.contact); this._blitzHookHit(best.u); }
    else if (h.traveled >= h.maxDist - 1e-6) { h.phase = 'return'; debugSkillMiss('Blitzcrank Q(로켓 손)', '맞은 대상 없음'); }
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
  if (!(u.hp > 0) || !u.mesh) { h.phase = 'return'; return; }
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
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', h.pos.clone(), undefined, { color: 0xffc65a });
};
CharacterController.prototype._blitzSyncHookMesh = function() {
  const h = this._blitz.hook;
  if (!h || !h.mesh) return;
  const { fist, chain } = h.mesh;
  fist.position.copy(h.pos);
  const from = this._blitzHandWorldPos();
  const look = h.phase === 'out' ? h.pos.clone().add(h.dir) : h.pos.clone().add(h.pos.clone().sub(from).setY(0));
  fist.lookAt(look.x, h.pos.y, look.z);
  const flame = fist.getObjectByName('flame');
  if (flame) flame.visible = h.phase === 'out';
  const len = Math.max(1e-3, from.distanceTo(h.pos));
  const thick = lolRangeToWorld(5);
  chain.position.copy(from); chain.scale.set(thick, thick, len); chain.lookAt(h.pos);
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
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0)), undefined, { color: 0x9fe8ff });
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
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', this._blitzHandWorldPos(), undefined, { color: 0xffd36b });
  debugSkillHit('Blitzcrank E(강철 주먹) 준비', this);
};
CharacterController.prototype._blitzEArmed = function() {
  return !!(this._blitz && this._blitz.eUntil > performance.now());
};
CharacterController.prototype._blitzConsumeE = function() {
  this._blitz.eUntil = 0;
  this.clearAttackOverride('blitzE');
};
// 강화 평타 적중: 평타가 이미 총 공격력 100%를 줬으니 나머지(100% + 주문력 25%)를 더하고 1초 띄운다.
CharacterController.prototype._blitzEOnHit = function(target) {
  const e = this._champData().E;
  const bonus = (e.totalAdRatio - 1) * (this.stats.attackDamage || 0) + e.apRatio * (this.stats.abilityPower || 0);
  this._blitzConsumeE();
  if (bonus > 0) applyDamage(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
  if (target.hp > 0 && !target.isStructure) applyStatus(target, { id: 'blitzE_knockup', type: 'KNOCKUP', duration: e.knockupSec, value: 1, source: this });
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', getWorldPosition(target).clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color: 0xffd36b });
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
  if (target.hp > 0 && !target.isStructure && !target.isWard && this._blitzRPassiveOn() && !this._blitz.zaps.has(target)) {
    this._blitz.zaps.set(target, { at: performance.now() + this._champData().R.passiveDelaySec * 1000, lvl: this.skillLevels.R });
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
    if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', getWorldPosition(u).clone().add(new THREE.Vector3(0, BASE_UNIT * 1.1, 0)), undefined, { color: 0x8fd8ff });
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
      hits++;
    }
    if (typeof vfx !== 'undefined' && vfx && vfx.groundShockwave) vfx.groundShockwave(center, lolRangeToWorld(r.radius), 0x8fd8ff, 0.45);
    debugSkillHit('Blitzcrank R(정전기장)', this, { hits });
  });
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._blitzUpdate = function(dt) {
  if (this.championId !== 'blitzcrank' || !this._blitz) return;
  const s = this._blitz, now = performance.now();
  this._blitzPassiveTick();
  this._blitzTickHook(dt);
  // 손이 나가 있는 동안 모델의 오른손을 숨긴다(mixer가 이번 프레임 뼈 크기를 덮어쓴 뒤)
  if (s.hook && this._blitzHandBone()) s.handBone.scale.setScalar(1e-3);
  if (s.eUntil && s.eUntil <= now) this._blitzConsumeE();
  if (s.wEndAt && now >= s.wEndAt) {
    s.wEndAt = 0;
    if (this._blitzIsAlive()) {
      const w = this._champData().W;
      applyStatus(this, { id: 'blitzW_slow', type: 'SLOW', duration: w.endSlowSec, value: w.endSlowPercent / 100 });
    }
  }
  if (s.zaps.size) this._blitzTickZaps();
};
CharacterController.prototype._blitzReset = function() {
  if (this._blitz) this._blitzDisposeHook();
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
