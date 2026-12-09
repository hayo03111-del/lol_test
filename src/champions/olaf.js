/* ============================================================
   올라프(Olaf) 전투 로직 - 185차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 olaf 항목(출처·추정 표시도 그쪽 주석).

   - 패시브(광전사의 분노): 잃은 체력에 비례해 추가 공격 속도·생명력 흡수(체력 30% 이하에서 최대, 레벨에 따라 50~100%·8~25%).
     공격 속도는 _syncDynamicStats(매 프레임), 생명력 흡수는 item_system.js applyItemPhysicalVamp가 olafPassiveLifeSteal로 더한다.
   - Q(역류): 0.25초 시전 뒤 도끼가 커서 쪽(425~1000)으로 날아가며 닿는 적 모두에게 물리 피해·둔화(날아간 거리 400→1초, 800→3초),
     적 챔피언은 방어력 20% 감소 4초. 끝자리에 도끼가 꽂혀 Q 재사용 대기시간이 끝날 때까지 남는다.
     올라프가 도끼를 주우면 재사용 대기시간이 "던진 뒤 2.5초"로 줄어든다(이미 지났으면 바로 쓸 수 있다).
   - W(버티기): 즉시. 5초 공격 속도, 2.5초 보호막(잃은 체력 비례), 평타 초기화.
   - E(무모한 강타): 대상 지정(325). 고정 피해, 체력 소모(피해의 40%) - 처치하면 돌려받는다. 평타마다 재사용 대기시간 1초(몬스터 2초) 감소.
   - R(라그나로크): 기본 지속 효과 방어력·마법 저항력. 사용 시(기절 중에도) 이동 불가·방해 효과를 지우고 3초 면역, 공격력 증가,
     챔피언에게 평타·E를 맞히면 2.5초 연장, 처음 1초 동안 적 챔피언 쪽으로 이동할 때 이동 속도.
   ============================================================ */

CharacterController.prototype._olafIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._olafCastGate = function() {
  return this._olafIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
function _olafHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  return !(typeof canRealmInteract === 'function' && !canRealmInteract(c, u));
}
// 원작 능력치 성장 곡선(레벨 1→18)으로 시작값~끝값 사이를 고른다(계산식 ByCharLevelInterpolation, mScaleByStatProgressionMultiplier).
function _olafByLevel(start, end, level) {
  const k = typeof statGrowthFactor === 'function' ? statGrowthFactor(level) / statGrowthFactor(18) : (Math.max(1, level) - 1) / 17;
  return start + (end - start) * Math.max(0, Math.min(1, k));
}

/* ---------------- 이펙트(원작 형식은 olaf_lol_vfx.js - 없으면 단순 도형) ---------------- */
const OLAF_AXE = 0xc9d3dc, OLAF_RAGE = 0xff4a2a;
const _olafLol = (c, name, at, opts) => typeof olafLolPlay === 'function' && olafLolPlay(c, name, at, opts);
const _olafLolStop = (c, key, hard) => { if (typeof olafLolStop === 'function') olafLolStop(c, key, hard); };
function _olafAdd(m) {
  if (typeof scene !== 'undefined' && scene) scene.add(m);
  if (typeof netMirror === 'function') netMirror(m);
  return m;
}
function _olafDispose(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
// 단순 도끼(자루 + 날) - 데이터를 못 읽을 때
function _olafMakeAxe() {
  const g = new THREE.Group();
  const s = BASE_UNIT;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.04 * s, 0.04 * s, 0.9 * s, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.8 }));
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.42 * s, 0.32 * s, 0.05 * s), new THREE.MeshStandardMaterial({ color: OLAF_AXE, metalness: 0.7, roughness: 0.3 }));
  blade.position.set(0.2 * s, 0.32 * s, 0);
  g.add(handle, blade);
  return _olafAdd(g);
}
function _olafFx(pos, color) {
  if (typeof vfx !== 'undefined' && vfx && pos) vfx.spawn('hit', pos.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color });
}
const _olafFxPos = (u) => (getWorldPosition(u) || new THREE.Vector3()).clone();

/* ---------------- 시전 공통(리산드라와 같은 처리) ---------------- */
CharacterController.prototype._olafBeginCast = function(slot, dir, castTimeSec, clipNames, fire) {
  const key = 'olaf' + slot;
  if (dir) this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clip = this.resolveClip(clipNames);
  this.playFirstAvailable(clipNames, { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._olafIsAlive()) return;
    this.currentPhase = 'ACTIVE';
    fire();
    if (this.currentActionKey !== key) return;
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === key) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, Math.max(castTimeSec + 0.05, clip ? Math.min(clip.duration, castTimeSec + 0.5) : castTimeSec + 0.3) * 1000);
  this._actionTimers.push(doneTimer);
};

/* ---------------- 패시브 - 광전사의 분노 ---------------- */
// 0(체력 가득) ~ 1(체력 30% 이하)
CharacterController.prototype._olafRageRatio = function() {
  if (!(this.maxHp > 0) || !(this.hp > 0)) return 0;
  const p = this._champData().passive;
  const missing = 1 - this.hp / this.maxHp;
  return Math.max(0, Math.min(1, missing / (1 - p.maxStatsThreshold)));
};
CharacterController.prototype._olafPassiveAsBonus = function() {
  const p = this._champData().passive;
  return this._olafRageRatio() * _olafByLevel(p.maxAttackSpeedStart, p.maxAttackSpeedEnd, this.champLevel || 1);
};
function olafPassiveLifeSteal(c) {
  if (!c || c.championId !== 'olaf' || typeof c._olafRageRatio !== 'function') return 0;
  const p = c._champData().passive;
  return c._olafRageRatio() * _olafByLevel(p.maxLifeStealStart, p.maxLifeStealEnd, c.champLevel || 1);
}

/* ---------------- Q - 역류 ---------------- */
CharacterController.prototype._olafCastQ = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  const q = this._champData().Q;
  const to = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0) : null;
  const dir = to && to.lengthSq() > 1e-8 ? to.clone().normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0).normalize();
  const wantLol = to ? worldDistanceToLol(to.length()) : q.range;
  const distLol = Math.max(q.minRange, Math.min(q.range, wantLol));
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  const s = this._olaf;
  // 새로 던지면 땅에 있던 도끼는 사라진다(한 번에 하나)
  this._olafRemoveAxe(false);
  s.qThrownAt = performance.now();
  this._olafBeginCast('Q', dir, q.castTimeSec, ['Spell1'], () => {
    const origin = this.root.position.clone();
    const m = {
      origin, dir: dir.clone(), traveled: 0, maxDist: lolRangeToWorld(distLol), speed: lolRangeToWorld(q.missileSpeed),
      halfWidth: lolRangeToWorld(q.width) * 0.5, lvl, bonusAd: this._getBonusAD(), hit: new Set(), mesh: null, fxKey: 'qMis' + (++s.serial),
    };
    s.missile = m;
    _olafLol(this, 'Olaf_Base_Q_cas', 'unit', {});
    if (!_olafLol(this, 'Olaf_Base_Q_mis', 'path', { position: origin.clone().setY(origin.y + BASE_UNIT * 0.7), dir, speed: m.speed, length: m.maxDist, key: m.fxKey, stopAfter: m.maxDist / m.speed + 0.05 })) m.mesh = _olafMakeAxe();
  });
};
CharacterController.prototype._olafQHit = function(m, u, alongWorld) {
  const q = this._champData().Q;
  const raw = skillVal(q.damageByLevel, m.lvl) + q.bonusAdRatio * m.bonusAd;
  applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isAbility: true, source: this });
  if (u.hp > 0) {
    // 둔화 지속시간은 도끼가 날아간 거리(맞은 자리까지)에 비례한다: 400 이하 1초 ~ 800 이상 3초
    const d = worldDistanceToLol(alongWorld);
    const k = Math.max(0, Math.min(1, (d - q.slowMinDist) / (q.slowMaxDist - q.slowMinDist)));
    const sec = q.slowMinSec + (q.slowMaxSec - q.slowMinSec) * k;
    applyStatus(u, { id: 'olafQ_slow', type: 'SLOW', duration: sec, value: skillVal(q.slowPercentByLevel, m.lvl) / 100, source: this });
    if (u.isChampion) applyStatus(u, { id: 'olafQ_shred', type: 'ARMOR_SHRED', duration: q.shredSec, value: q.shredPercent / 100, source: this });
    _olafLol(this, 'Olaf_Base_Q_slow', 'unit', { unit: u, stopAfter: sec });
  }
  if (!_olafLol(this, 'Olaf_Base_Q_tar', 'fixed', { position: _olafFxPos(u), dir: m.dir })) _olafFx(getWorldPosition(u), OLAF_AXE);
  debugSkillHit('Olaf Q(역류)', u, { dmg: raw.toFixed(1), distLol: worldDistanceToLol(alongWorld).toFixed(0) });
};
CharacterController.prototype._olafTickMissile = function(dt) {
  const s = this._olaf, m = s.missile;
  const prev = m.traveled;
  m.traveled = Math.min(m.maxDist, m.traveled + m.speed * dt);
  for (const u of getAllEnemyUnits()) {
    if (!_olafHittable(this, u) || m.hit.has(u)) continue;
    const up = getWorldPosition(u); if (!up) continue;
    const r = getCollisionRadius(u);
    const rx = up.x - m.origin.x, rz = up.z - m.origin.z;
    const along = rx * m.dir.x + rz * m.dir.z;
    if (along < prev - r || along > m.traveled + r || along < -r) continue;
    if (Math.abs(rx * m.dir.z - rz * m.dir.x) > m.halfWidth + r) continue;
    m.hit.add(u);
    this._olafQHit(m, u, Math.max(0, Math.min(m.maxDist, along)));
  }
  if (m.mesh) {
    m.mesh.position.set(m.origin.x + m.dir.x * m.traveled, m.origin.y + BASE_UNIT * 0.7, m.origin.z + m.dir.z * m.traveled);
    m.mesh.rotation.set(0, Math.atan2(m.dir.x, m.dir.z), (performance.now() / 1000) * -18); // 빙글빙글 돈다
  }
  if (m.traveled >= m.maxDist - 1e-6) {
    if (!m.hit.size) debugSkillMiss('Olaf Q(역류)', '맞은 대상 없음');
    _olafLolStop(this, m.fxKey, true);
    s.missile = null;
    this._olafLandAxe(new THREE.Vector3(m.origin.x + m.dir.x * m.maxDist, 0, m.origin.z + m.dir.z * m.maxDist), m.dir, m.mesh);
  }
};
// 끝자리에 도끼가 꽂힌다 - Q 재사용 대기시간이 끝날 때까지 남는다
CharacterController.prototype._olafLandAxe = function(pos, dir, flyingMesh) {
  const s = this._olaf;
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) pos = howlingAbyssMap.clampPosition(pos);
  pos.y = this.root.position.y;
  let mesh = flyingMesh || null;
  const lol = _olafLol(this, 'Olaf_Base_Q_Axe_Ally', 'fixed', { position: pos.clone(), dir, key: 'qAxe' });
  if (lol) { _olafDispose(mesh); mesh = null; _olafLol(this, 'Olaf_Base_Q_Axe_Smoke', 'fixed', { position: pos.clone(), dir }); }
  else {
    if (!mesh) mesh = _olafMakeAxe();
    mesh.position.set(pos.x, pos.y + BASE_UNIT * 0.35, pos.z);
    mesh.rotation.set(0, Math.atan2(dir.x, dir.z), -2.4); // 날이 땅에 박힌 모습
  }
  s.axe = { pos, dir: dir.clone(), mesh, landedAt: performance.now() };
};
CharacterController.prototype._olafRemoveAxe = function(pickedUp) {
  const s = this._olaf;
  if (!s || !s.axe) return;
  _olafDispose(s.axe.mesh);
  _olafLolStop(this, 'qAxe', true);
  if (pickedUp) _olafLol(this, 'Olaf_Base_Q_buf_pickup', 'unit', {});
  s.axe = null;
};
CharacterController.prototype._olafTickAxe = function() {
  const s = this._olaf, a = s.axe, q = this._champData().Q;
  // Q를 다시 쓸 수 있게 되면 도끼는 사라진다
  if (!(this.cooldowns.Q > 0)) { this._olafRemoveAxe(false); return; }
  if (!this._olafIsAlive()) return;
  const d = getHorizontalDistance(this.root.position, a.pos);
  if (d > lolRangeToWorld(q.pickupRadius) + (this.collisionRadius || 0)) return;
  // 줍기: 던진 뒤 2.5초(스킬 가속 적용)로 - 이미 지났으면 바로
  const elapsed = (performance.now() - (s.qThrownAt || 0)) / 1000;
  const target = typeof abilityHasteCooldown === 'function' ? abilityHasteCooldown(this, q.pickupCooldownSec, 'Q') : q.pickupCooldownSec;
  this.cooldowns.Q = Math.max(0, Math.min(this.cooldowns.Q, target - elapsed));
  this._olafRemoveAxe(true);
  debugSkillHit('Olaf Q(도끼 줍기)', this, { cd: this.cooldowns.Q.toFixed(2) });
};

/* ---------------- W - 버티기 ---------------- */
CharacterController.prototype._olafCastW = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  if (!this._payCost('W', free)) return;
  const w = this._champData().W;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  applyStatus(this, { id: 'olafW_as', type: 'AS_BUFF', duration: w.durationSec, value: skillVal(w.attackSpeedPercentByLevel, lvl) / 100, source: this });
  const missing = Math.min(Math.max(0, this.maxHp - this.hp), this.maxHp * (1 - w.shieldMaxThreshold));
  const shield = (skillVal(w.shieldByLevel, lvl) + w.shieldMissingHpRatio * missing) * (typeof getShieldReceivedMultiplier === 'function' ? getShieldReceivedMultiplier(this) : 1);
  addShield(this, 'olafW', shield, w.shieldSec);
  this._olaf.wUntil = performance.now() + w.durationSec * 1000;
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  if (typeof this.recomputeStats === 'function') this.recomputeStats();
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  if (_olafLol(this, 'Olaf_Base_W_cas', 'unit', {})) {
    _olafLol(this, 'Olaf_Base_W_buf_blood', 'unit', { key: 'wBuf', stopAfter: w.durationSec });
    _olafLol(this, 'Olaf_Base_W_shield', 'unit', { key: 'wShield', stopAfter: w.shieldSec });
  } else _olafFx(this.root.position, 0xff6a4a);
  debugSkillHit('Olaf W(버티기)', this, { shield: shield.toFixed(1), as: skillVal(w.attackSpeedPercentByLevel, lvl) });
};

/* ---------------- E - 무모한 강타 ---------------- */
CharacterController.prototype._olafETarget = function() {
  const t = this.currentTarget;
  if (!t || t === this || t.hp <= 0 || t.isDead || t.isStructure || t.isUntargetable) return null;
  if ((t.team || ENEMY_TEAM) === (this.team || PLAYER_TEAM)) return null;
  if (typeof canRealmInteract === 'function' && !canRealmInteract(this, t)) return null;
  return t;
};
CharacterController.prototype._olafECastTime = function() {
  const e = this._champData().E;
  const bonus = typeof this._totalBonusAttackSpeed === 'function' ? this._totalBonusAttackSpeed() : 0;
  return e.castTimeSec - (e.castTimeSec - e.castTimeMinSec) * Math.max(0, Math.min(1, bonus / e.castTimeAsCap));
};
CharacterController.prototype._olafEDamage = function(lvl) {
  const e = this._champData().E;
  return skillVal(e.damageByLevel, lvl) + e.adRatio * (this.stats.attackDamage || 0);
};
CharacterController.prototype._olafCastE = function(mouseWorldPoint, free = false) {
  if (!this._olafCastGate()) return;
  const e = this._champData().E;
  const target = this._olafETarget();
  if (!target) { debugSkillMiss('Olaf E(무모한 강타)', '대상 없음'); return; }
  if (!isInRange(this, target, e.range)) { debugSkillMiss('Olaf E(무모한 강타)', 'out of range'); return; }
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  const dir = new THREE.Vector3().subVectors(getWorldPosition(target), this.root.position).setY(0);
  _olafLol(this, 'Olaf_Base_E_cas', 'unit', {});
  this._olafBeginCast('E', dir.lengthSq() > 1e-8 ? dir.normalize() : null, this._olafECastTime(), ['Spell3'], () => {
    if (!(target.hp > 0) || target.isDead || target.isUntargetable) { debugSkillMiss('Olaf E(무모한 강타)', '대상 없음'); return; }
    const raw = this._olafEDamage(lvl);
    // 체력 소모(피해의 40%) - 자기 체력으로는 죽지 않는다(1 남김)
    const cost = free ? 0 : raw * e.healthCostPercent;
    if (cost > 0) { this.hp = Math.max(1, this.hp - cost); if (typeof updateBars === 'function') updateBars(this); }
    const hpBefore = target.hp, floored = typeof isFlooredTrainingDummy === 'function' && isFlooredTrainingDummy(target);
    const dealt = applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, isAbility: true, source: this }) || 0;
    const killed = !floored && hpBefore > 0 && (hpBefore <= dealt || target.hp <= 0);
    if (killed && cost > 0) { this.hp = Math.min(this.maxHp, this.hp + cost); if (typeof updateBars === 'function') updateBars(this); } // 처치하면 돌려받는다
    if (target.isChampion) this._olafExtendR();
    if (!_olafLol(this, 'Olaf_Base_E_tar', 'fixed', { position: _olafFxPos(target), dir: this._olafFacing() })) _olafFx(getWorldPosition(target), 0xffe9a8);
    debugSkillHit('Olaf E(무모한 강타)', target, { dmg: raw.toFixed(1), hpCost: cost.toFixed(1), killed });
  });
};
CharacterController.prototype._olafFacing = function() {
  return new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0).normalize();
};
// 평타가 맞을 때(controller_combat.js _onBasicAttackHit): E 재사용 대기시간 1초(몬스터 2초) 감소, 챔피언이면 R 연장
CharacterController.prototype._olafOnBasicAttackHit = function(target) {
  if (!target) return;
  const e = this._champData().E;
  if ((this.skillLevels.E || 0) >= 1 && this.cooldowns.E > 0) this.cooldowns.E = Math.max(0, this.cooldowns.E - (target.isMonster ? e.monsterRefreshSec : e.attackRefreshSec));
  if (target.isChampion) this._olafExtendR();
};

/* ---------------- R - 라그나로크 ---------------- */
// 면역(남이 건 것만 막는다 - 01_status_effect_system.js applyStatus). 둔화·방어력 감소는 막지 않는다.
const OLAF_R_IMMUNE = new Set(['STUN', 'ROOT', 'SILENCE', 'CHARM', 'FEAR', 'TAUNT', 'KNOCKUP', 'SUPPRESSION']);
function olafIsCcImmune(u, type) {
  return !!(u && u.championId === 'olaf' && u._olaf && u._olaf.rUntil > performance.now() && (!type || OLAF_R_IMMUNE.has(type)));
}
CharacterController.prototype._olafRActive = function() {
  return !!(this._olaf && this._olaf.rUntil > performance.now());
};
CharacterController.prototype._olafRResist = function() {
  const lvl = this.skillLevels ? (this.skillLevels.R || 0) : 0;
  return lvl >= 1 ? skillVal(this._champData().R.passiveResistByLevel, lvl) : 0;
};
// recomputeStats()가 부른다 - 활성 중 공격력(10/20/30 + 총 공격력 25%). total은 이 보너스를 더하기 전 총 공격력.
CharacterController.prototype._olafRBonusAd = function(total) {
  if (!this._olafRActive()) return 0;
  const r = this._champData().R, lvl = Math.max(1, this._olaf.rLvl || 1);
  return skillVal(r.flatAdByLevel, lvl) + r.totalAdRatio * (total || 0);
};
CharacterController.prototype._olafCastR = function(mouseWorldPoint, free = false) {
  // 기절·침묵 중에도 쓸 수 있다(게임 데이터 canCastWhileDisabled) - 살아 있기만 하면
  if (!this._olafIsAlive()) return;
  if (!this._payCost('R', free)) return;
  const r = this._champData().R, s = this._olaf, now = performance.now();
  s.rLvl = Math.max(1, this.skillLevels.R || 1);
  s.rUntil = now + r.durationSec * 1000;
  s.rHasteUntil = now + r.hasteSec * 1000;
  // 정화: 걸려 있는 이동 불가·방해 효과를 지운다
  this.statusEffects = (this.statusEffects || []).filter((e) => !(OLAF_R_IMMUNE.has(e.type) && e.source !== this));
  if (this._yasuoAirborne) this._yasuoAirborne.elapsed = this._yasuoAirborne.duration; // 공중에 뜬 상태도 바로 내려온다
  if (typeof refreshUnitCcTags === 'function') refreshUnitCcTags(this);
  applyStatus(this, { id: 'olafR_ms', type: 'MS_BUFF', duration: r.hasteSec, value: skillVal(r.hastePercentByLevel, s.rLvl) / 100, source: this });
  this.recomputeStats();
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  if (_olafLol(this, 'Olaf_Base_R_cas', 'unit', {})) {
    _olafLol(this, 'Olaf_Base_R_buf', 'unit', { key: 'rBuf' });
    _olafLol(this, 'Olaf_Base_R_buff_weap', 'unit', { key: 'rWeap' });
  } else _olafFx(this.root.position, OLAF_RAGE);
  debugSkillHit('Olaf R(라그나로크)', this, { ad: this._olafRBonusAd(this.stats.attackDamage).toFixed(1) });
};
CharacterController.prototype._olafExtendR = function() {
  if (!this._olafRActive()) return;
  this._olaf.rUntil += this._champData().R.extendSec * 1000;
};
CharacterController.prototype._olafEndR = function() {
  const s = this._olaf;
  s.rUntil = 0; s.rHasteUntil = 0;
  clearStatus(this, 'olafR_ms');
  _olafLolStop(this, 'rBuf', false); _olafLolStop(this, 'rWeap', false);
  this.recomputeStats();
};
// _syncDynamicStats(): R 이동 속도는 적 챔피언 쪽으로 갈 때만(세트 Q와 같은 방식)
function olafRHasteApplies(c) {
  const t = c.currentTarget;
  if (c.isChasing && t && t.isChampion && t.hp > 0) return true;
  if (!c.targetPos) return false;
  const dx = c.targetPos.x - c.root.position.x, dz = c.targetPos.z - c.root.position.z;
  const len = Math.hypot(dx, dz); if (len < 1e-4) return false;
  // 이동 방향 45° 안에 적 챔피언이 있으면 "그쪽으로 간다"고 본다[추정]
  for (const u of (typeof getAllEnemyUnits === 'function' ? getAllEnemyUnits() : [])) {
    if (!u.isChampion || !(u.hp > 0)) continue;
    const p = getWorldPosition(u); if (!p) continue;
    const ux = p.x - c.root.position.x, uz = p.z - c.root.position.z, ul = Math.hypot(ux, uz);
    if (ul > 1e-4 && (ux * dx + uz * dz) / (ul * len) > Math.SQRT1_2) return true;
  }
  return false;
}

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._olafUpdate = function(dt) {
  if (this.championId !== 'olaf' || !this._olaf) return;
  if (typeof olafLolVfxUpdate === 'function') olafLolVfxUpdate(this);
  const s = this._olaf, now = performance.now();
  if (s.missile) this._olafTickMissile(dt);
  if (s.axe) this._olafTickAxe();
  if (s.rUntil && now >= s.rUntil) this._olafEndR();
  // R 랭크(기본 지속 효과 방어력·마법 저항력)가 바뀌면 능력치를 다시 계산한다
  const rl = this.skillLevels ? (this.skillLevels.R || 0) : 0;
  if (rl !== s.rStatLvl) { s.rStatLvl = rl; this.recomputeStats(); }
};
CharacterController.prototype._olafReset = function() {
  const s = this._olaf;
  if (s) {
    if (s.missile) { _olafDispose(s.missile.mesh); _olafLolStop(this, s.missile.fxKey, true); }
    if (s.axe) { _olafDispose(s.axe.mesh); _olafLolStop(this, 'qAxe', true); }
    for (const k of ['wBuf', 'wShield', 'rBuf', 'rWeap']) _olafLolStop(this, k, true);
  }
  this._olaf = { missile: null, axe: null, qThrownAt: 0, wUntil: 0, rUntil: 0, rHasteUntil: 0, rLvl: 0, rStatLvl: -1, serial: 0 };
};
// 죽으면 라그나로크가 끝난다. 이미 날아간 도끼·땅의 도끼는 그대로 둔다(땅의 도끼는 Q 재사용 대기시간이 끝나면 사라진다).
CharacterController.prototype._olafOnDeath = function() {
  const s = this._olaf;
  if (!s) return;
  if (s.rUntil) this._olafEndR();
  for (const k of ['wBuf', 'wShield']) _olafLolStop(this, k, true);
};
