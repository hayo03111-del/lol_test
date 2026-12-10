/* ============================================================
   오공(Wukong) 전투 로직 - 186차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 wukong 항목(출처·추정 표시도 그쪽 주석).
   원작 형식 이펙트는 아직 없다 - 금빛 섬광·회전 고리 같은 단순 도형으로 보여 준다.

   - 패시브(바위 피부): 추가 방어력(레벨 1~18: 4.5~10)과 5초마다 최대 체력 0.35% 회복.
     오공·분신이 평타·스킬로 적 챔피언을 맞힐 때마다 5초 동안 효과 +100%(최대 5중첩 = 6배).
   - Q(파쇄격): 즉시. 다음 평타(6초 안)의 사거리 +135~175, 추가 물리 피해(20~120 + 추가 공격력 50%), 맞은 적 방어력 10~30% 감소 3초.
     평타 초기화. 오공·분신이 평타·스킬로 적을 맞힐 때마다 Q 재사용 대기시간 0.5초 감소.
   - W(분신 전사): 커서 방향으로 100~300 돌진(속도 900)하며 1초 투명. 제자리에 4초 동안 움직이지 않는 분신을 남긴다.
     분신은 오공이 최근 피해를 준 가까운 적을 평타로 치고(피해 35~55%), 오공의 R을 따라 한다. Q 강화·E 공격 속도도 함께 받는다.
   - E(근두운 급습): 적(650)에게 돌진(속도 1050). 대상 주변(700) 적 최대 2명에게 분신이 함께 날아간다.
     맞은 적마다 마법 피해 80~240(+주문력 100%). 오공은 5초 동안 공격 속도 +40~60%.
   - R(회전격): 즉시. 2초 동안 여의봉을 휘둘러 반경 315 적에게 0.25초마다 피해(초당 총 공격력 137.5% + 대상 최대 체력 4/6/8%),
     처음 맞은 적은 0.6초 공중에 뜬다. 이동 속도 +20%. 도는 동안 평타·다른 스킬을 쓸 수 없다[추정].
     8초 안에 한 번 더 쓸 수 있다(첫 사용 1초 뒤부터). 재사용 대기시간은 두 번째를 쓰거나 8초가 지나면 시작한다.
   ============================================================ */

const WUKONG_GOLD = 0xffcf4a;
// 투명(오공 W): 시야 계산(vision_system.js)이 이 함수로 투명한 유닛을 가린다 - 적 포탑 범위 안이거나 드러내기 효과로만 보인다.
function unitIsInvisible(u) {
  return !!(u && u._wukong && u._wukong.stealthUntil > performance.now() && u.hp > 0);
}
CharacterController.prototype._wukongIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._wukongCastGate = function() {
  return this._wukongIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
CharacterController.prototype._wukongSpinning = function() {
  return !!(this._wukong && this._wukong.spin && this._wukong.spin.until > performance.now());
};
function _wukongHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  return !(typeof canRealmInteract === 'function' && !canRealmInteract(c, u));
}
function _wukongAdd(m) {
  if (typeof scene !== 'undefined' && scene) scene.add(m);
  if (typeof netMirror === 'function') netMirror(m);
  return m;
}
function _wukongDispose(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry && !o.isSkinnedMesh) o.geometry.dispose(); if (o.material) for (const x of (Array.isArray(o.material) ? o.material : [o.material])) x.dispose(); });
}
function _wukongFx(pos, color = WUKONG_GOLD) {
  if (typeof vfx !== 'undefined' && vfx && pos) vfx.spawn('hit', pos.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color });
}
// R 회전 표시 - 반경 315 금빛 고리(유닛을 따라간다)
function _wukongMakeSpinRing(radiusLol) {
  const r = lolRangeToWorld(radiusLol);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.9, r, 48), new THREE.MeshBasicMaterial({ color: WUKONG_GOLD, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2;
  const g = new THREE.Group(); g.add(ring);
  return _wukongAdd(g);
}

/* ---------------- 패시브 - 바위 피부 ---------------- */
CharacterController.prototype._wukongStackMult = function() {
  const s = this._wukong, p = this._champData().passive;
  const stacks = s && s.stackUntil > performance.now() ? s.stacks : 0;
  return 1 + stacks * p.stackMultiplier;
};
CharacterController.prototype._wukongPassiveArmor = function() {
  if (!this._wukong) return 0;
  const p = this._champData().passive;
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  return (p.armorLevel1 + (p.armorLevel18 - p.armorLevel1) * (lvl - 1) / 17) * this._wukongStackMult();
};
// 오공·분신이 평타·스킬로 적을 맞혔을 때: 챔피언이면 패시브 중첩, 어떤 적이든 Q 재사용 대기시간 0.5초 감소.
CharacterController.prototype._wukongOnHitEnemy = function(target, fromClone = false) {
  const s = this._wukong; if (!s || !target) return;
  const now = performance.now();
  if (!fromClone && !target.isStructure) s.recent.set(target, now);
  if (target.isChampion || typeof target.championId === 'string') {
    const p = this._champData().passive;
    s.stacks = Math.min(p.maxStacks, (s.stackUntil > now ? s.stacks : 0) + 1);
    s.stackUntil = now + p.stackDurationSec * 1000;
    this.recomputeStats();
  }
  const q = this._champData().Q;
  if (this.cooldowns.Q > 0) this.cooldowns.Q = Math.max(0, this.cooldowns.Q - q.cdReducePerHitSec);
};

/* ---------------- Q - 파쇄격 ---------------- */
CharacterController.prototype._wukongQArmed = function() {
  return !!(this._wukong && this._wukong.qUntil > performance.now());
};
CharacterController.prototype._wukongRangeBonusLol = function() {
  return this._wukongQArmed() ? skillVal(this._champData().Q.rangeBonusByLevel, this._wukong.qLvl) : 0;
};
CharacterController.prototype._wukongQBonus = function(lvl) {
  const q = this._champData().Q;
  return skillVal(q.bonusDamageByLevel, lvl) + q.bonusAdRatio * this._getBonusAD();
};
CharacterController.prototype._wukongCastQ = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate()) return;
  if (!this._payCost('Q', free)) return;
  const q = this._champData().Q, s = this._wukong;
  s.qLvl = Math.max(1, this.skillLevels.Q || 1);
  s.qUntil = performance.now() + q.buffDurationSec * 1000;
  if (s.clone) s.clone.qArmed = true; // 분신의 다음 평타도 강화
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  const clips = ['Spell1'].filter((c) => this.findAnimation && this.findAnimation(c));
  if (clips.length) this.registerAttackOverride({ id: 'wukongQ', clips, priority: 10, oneShot: true, uses: 1, durationSec: q.buffDurationSec, beatsCrit: true });
  _wukongFx(this.root.position);
  debugSkillHit('Wukong Q(파쇄격) 준비', this);
};
CharacterController.prototype._wukongConsumeQ = function() {
  if (!this._wukong) return;
  this._wukong.qUntil = 0;
  this.clearAttackOverride('wukongQ');
};
CharacterController.prototype._wukongQOnHit = function(target, mult = 1, src = this) {
  const q = this._champData().Q, lvl = (this._wukong && this._wukong.qLvl) || Math.max(1, this.skillLevels.Q || 1);
  const bonus = this._wukongQBonus(lvl) * mult;
  if (bonus > 0) applyDamage(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
  if (target.hp > 0 && !target.isStructure) applyStatus(target, { id: 'wukongQ_shred', type: 'ARMOR_SHRED', duration: q.shredSec, value: skillVal(q.armorShredByLevel, lvl) / 100, source: this });
  _wukongFx(getWorldPosition(target));
  return bonus;
};
// controller_combat.js _onBasicAttackHit()에서
CharacterController.prototype._wukongOnBasicAttackHit = function(target, overrideId) {
  if (!target || !this._wukong) return;
  if (overrideId === 'wukongQ' || this._wukongQArmed()) {
    const bonus = this._wukongQOnHit(target);
    this._wukongConsumeQ();
    debugSkillHit('Wukong Q(파쇄격)', target, { bonus: bonus.toFixed(1) });
  }
  this._wukongOnHitEnemy(target);
};
// 구조물을 친 강화 평타 - 추가 물리 피해만
CharacterController.prototype._wukongOnStructureHit = function(target, applyFn) {
  if (!this._wukongQArmed()) return;
  const bonus = this._wukongQBonus(this._wukong.qLvl);
  this._wukongConsumeQ();
  if (bonus > 0 && applyFn) applyFn(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, source: this });
};

/* ---------------- 투명 ---------------- */
CharacterController.prototype._wukongBreakStealth = function() {
  const s = this._wukong;
  if (s && s.stealthUntil > performance.now()) s.stealthUntil = 0;
};
// 평타를 시작하기 직전(controller_combat.js _beginAttackSwing): 도는 동안은 평타를 못 한다. 투명 중 평타는 투명을 깬다.
CharacterController.prototype._wukongBeforeAttack = function() {
  if (this._wukongSpinning()) return false;
  this._wukongBreakStealth();
  return true;
};
// 자기 팀 화면에서는 투명한 오공을 반투명하게 보여 준다(적 화면에서는 시야 계산이 숨긴다).
CharacterController.prototype._wukongApplyTranslucent = function(on) {
  const s = this._wukong; if (!s || !this.model || s.translucent === on) return;
  s.translucent = on;
  this.model.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    for (const m of (Array.isArray(o.material) ? o.material : [o.material])) {
      if (on) { m.userData.wkPrev = { t: m.transparent, o: m.opacity, d: m.depthWrite }; m.transparent = true; m.opacity = 0.35; m.depthWrite = false; }
      else if (m.userData.wkPrev) { m.transparent = m.userData.wkPrev.t; m.opacity = m.userData.wkPrev.o; m.depthWrite = m.userData.wkPrev.d; delete m.userData.wkPrev; }
      m.needsUpdate = true;
    }
  });
};

/* ---------------- W - 분신 전사 ---------------- */
// 분신 몸: 오공 모델을 지금 자세로 복제(재질도 복제 - 오공이 반투명해져도 분신은 그대로)하고 자기 애니메이션 믹서를 단다.
// 온라인: 참가자 쪽은 같은 유닛에서 이 함수를 불러 만든다(netMirror via - 참가자 화면의 분신은 움직이지 않는다).
CharacterController.prototype._wukongCloneBody = function(pos, dir) {
  if (!this.model || typeof cloneSkeleton !== 'function' || typeof scene === 'undefined' || !scene) return null;
  try {
    const clone = cloneSkeleton(this.model);
    clone.traverse((o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); });
    if (this._wukong && this._wukong.translucent) clone.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m.userData.wkPrev) { m.transparent = m.userData.wkPrev.t; m.opacity = m.userData.wkPrev.o; m.depthWrite = m.userData.wkPrev.d; delete m.userData.wkPrev; } });
    const wrap = new THREE.Group();
    wrap.scale.copy((this.model.parent && this.model.parent.scale) || new THREE.Vector3(1, 1, 1));
    wrap.add(clone);
    const outer = new THREE.Group();
    outer.add(wrap);
    outer.position.set(pos.x, this.root.position.y, pos.z);
    if (dir && dir.lengthSq() > 1e-8) outer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().setY(0).normalize());
    else outer.quaternion.copy(this.root.quaternion);
    scene.add(outer);
    if (typeof netMirror === 'function') netMirror(outer, { via: [this, '_wukongCloneBody', pos, dir] });
    outer.userData.wkModel = clone;
    return outer;
  } catch (err) { console.error('[Wukong] 분신 몸 오류(무시):', err); return null; }
};
CharacterController.prototype._wukongClonePlay = function(cl, name, loop = false) {
  if (!cl || !cl.mixer) return;
  const clip = this.findAnimation && this.findAnimation(name); if (!clip) return;
  const a = cl.mixer.clipAction(clip);
  if (cl.action && cl.action !== a) cl.action.fadeOut(0.08);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.fadeIn(0.08).play();
  cl.action = a; cl.actionName = name;
};
CharacterController.prototype._wukongCastW = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate() || (typeof isRooted === 'function' && isRooted(this))) return;
  if (this._wukongSpinning()) return; // [추정] 도는 동안은 다른 스킬을 못 쓴다
  const w = this._champData().W;
  const from = this.root.position.clone();
  const dir = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, from).setY(0) : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  const want = dir.length();
  if (want < 1e-6) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion); else dir.normalize();
  if (!this._payCost('W', free)) return;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  const distLol = Math.max(w.minRange, Math.min(w.range, worldDistanceToLol(want)));
  let to = from.clone().addScaledVector(dir, lolRangeToWorld(distLol));
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) to = howlingAbyssMap.clampPosition(to);
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, to);
  to.y = from.y;
  const s = this._wukong, now = performance.now();
  // 분신(남은 분신은 사라진다)
  this._wukongRemoveClone();
  const body = this._wukongCloneBody(from, dir);
  const cl = { pos: from.clone(), dir: dir.clone(), until: now + w.cloneSec * 1000, lvl, mult: skillVal(w.cloneDamageByLevel, lvl) / 100, body, mixer: null, action: null,
    nextAttackAt: now + 250, pendingHit: null, qArmed: false, spin: null, ring: null };
  if (body && body.userData.wkModel) { cl.mixer = new THREE.AnimationMixer(body.userData.wkModel); this._wukongClonePlay(cl, 'Idle1', true); }
  s.clone = cl;
  // 투명 + 돌진
  s.stealthUntil = now + w.stealthSec * 1000;
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'wukongW'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.W_CAST);
  this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: false });
  const duration = Math.max(0.05, worldDistanceToLol(getHorizontalDistance(from, to)) / w.dashSpeed);
  this._dashState = { from, to, duration, elapsed: 0, faceDir: dir.clone(),
    onArrive: () => { if (this.currentActionKey === 'wukongW') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); } } };
  _wukongFx(from, 0xfff2c0);
  debugSkillHit('Wukong W(분신 전사)', this, { dist: distLol.toFixed(0) });
};
CharacterController.prototype._wukongRemoveClone = function() {
  const s = this._wukong; if (!s || !s.clone) return;
  const cl = s.clone; s.clone = null;
  if (cl.mixer) cl.mixer.stopAllAction();
  if (cl.body) { _wukongFx(cl.body.position, 0xfff2c0); if (cl.body.parent) cl.body.parent.remove(cl.body); cl.body.traverse((x) => { if (x.isMesh && x.material) for (const m of (Array.isArray(x.material) ? x.material : [x.material])) m.dispose(); }); }
  _wukongDispose(cl.ring);
};
// 분신 평타 대상: 오공이 최근(cloneRecentSec) 피해를 준 적 중 사거리 안에서 가장 가까운 것
CharacterController.prototype._wukongClonePickTarget = function(cl) {
  const s = this._wukong, w = this._champData().W, now = performance.now();
  const rangeLol = (this._champData().stats.range || 175) + (cl.qArmed ? skillVal(this._champData().Q.rangeBonusByLevel, s.qLvl || Math.max(1, this.skillLevels.Q || 1)) : 0);
  let best = null, bestD = Infinity;
  for (const [u, at] of s.recent) {
    if (now - at > w.cloneRecentSec * 1000 || !_wukongHittable(this, u)) continue;
    const up = getWorldPosition(u); if (!up) continue;
    const d = getHorizontalDistance(cl.pos, up);
    if (d <= lolRangeToWorld(rangeLol) + getCollisionRadius(this) + getCollisionRadius(u) && d < bestD) { best = u; bestD = d; }
  }
  return best;
};
CharacterController.prototype._wukongTickClone = function(dt) {
  const s = this._wukong, cl = s.clone, now = performance.now();
  if (now >= cl.until || !this._wukongIsAlive()) { this._wukongRemoveClone(); return; }
  if (cl.mixer) cl.mixer.update(dt);
  if (cl.spin) { this._wukongTickSpin(cl.spin, cl.pos, cl.mult, true); if (cl.ring) cl.ring.position.set(cl.pos.x, 0.06, cl.pos.z); if (now >= cl.spin.until) { cl.spin = null; _wukongDispose(cl.ring); cl.ring = null; this._wukongClonePlay(cl, 'Idle1', true); } return; }
  // 평타 - 맞는 순간(선딜 뒤) 피해
  if (cl.pendingHit && now >= cl.pendingHit.at) {
    const { target, q } = cl.pendingHit; cl.pendingHit = null;
    if (_wukongHittable(this, target)) {
      const raw = (this.stats.attackDamage || 0) * cl.mult;
      applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: false, isAbility: true, source: this });
      if (q && target.hp > 0) this._wukongQOnHit(target, cl.mult);
      this._wukongOnHitEnemy(target, true);
    }
  }
  if (now < cl.nextAttackAt || cl.pendingHit) return;
  const target = this._wukongClonePickTarget(cl);
  if (!target) { if (cl.actionName !== 'Idle1' && (!cl.action || !cl.action.isRunning())) this._wukongClonePlay(cl, 'Idle1', true); return; }
  let interval = typeof getAttackInterval === 'function' ? getAttackInterval(this.stats) : NaN;
  if (!(interval > 0)) interval = 1 / Math.max(0.2, (this.stats.baseAttackSpeed || 0.69) * (1 + (this.stats.bonusAttackSpeedPercent || 0) / 100));
  const tp = getWorldPosition(target), d = new THREE.Vector3(tp.x - cl.pos.x, 0, tp.z - cl.pos.z);
  if (d.lengthSq() > 1e-8 && cl.body) cl.body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  const q = cl.qArmed; cl.qArmed = false;
  this._wukongClonePlay(cl, q ? 'Spell1' : (Math.random() < 0.5 ? 'Attack1' : 'Attack2'), false);
  cl.pendingHit = { target, q, at: now + interval * (this.stats.windupPercent || 0.2083) * 1000 };
  cl.nextAttackAt = now + interval * 1000;
};

/* ---------------- E - 근두운 급습 ---------------- */
CharacterController.prototype._wukongEDamage = function(u, lvl) {
  const e = this._champData().E;
  const raw = skillVal(e.damageByLevel, lvl) + e.apRatio * (this.stats.abilityPower || 0);
  const dealt = applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
  _wukongFx(getWorldPosition(u));
  this._wukongOnHitEnemy(u);
  return dealt;
};
// E 분신(대상 주변 적에게 날아가는 반투명 오공) - 모양만(분신 몸과 같은 복제, 애니메이션 없음)
CharacterController.prototype._wukongEGhost = function(from) {
  const g = this._wukongCloneBody(from, null);
  if (!g) return null;
  g.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; } });
  return g;
};
CharacterController.prototype._wukongCastE = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate() || (typeof isRooted === 'function' && isRooted(this))) return;
  if (this._wukongSpinning()) return; // [추정]
  const e = this._champData().E;
  const target = this.currentTarget;
  if (!target || !_wukongHittable(this, target) || (target.team || ENEMY_TEAM) === (this.team || PLAYER_TEAM)) return;
  if (!isInRange(this, target, e.range)) return;
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  this._wukongBreakStealth();
  const from = this.root.position.clone();
  const tp = getWorldPosition(target);
  // 대상 주변(700) 적 최대 2명 - 챔피언 먼저, 가까운 순[추정]
  const extra = getAllEnemyUnits().filter((u) => u !== target && _wukongHittable(this, u) && getHorizontalDistance(getWorldPosition(u), tp) <= lolRangeToWorld(e.extraTargetRange))
    .sort((a, b) => ((b.isChampion ? 1 : 0) - (a.isChampion ? 1 : 0)) || (getHorizontalDistance(getWorldPosition(a), tp) - getHorizontalDistance(getWorldPosition(b), tp)))
    .slice(0, e.extraTargets);
  const speed = lolRangeToWorld(e.dashSpeed);
  for (const u of extra) {
    this._wukong.ghosts.push({ target: u, pos: from.clone(), speed, lvl, body: this._wukongEGhost(from), until: performance.now() + 3000 });
  }
  const dir = new THREE.Vector3().subVectors(tp, from).setY(0);
  if (dir.lengthSq() > 1e-8) { dir.normalize(); this.faceDirectionInstant(dir); }
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'wukongE'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.E_CAST);
  this.playFirstAvailable(['Spell3'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });
  const stopDist = lolRangeToWorld(e.endOffset);
  this._dashState = {
    from, to: tp.clone().setY(from.y), duration: 3, elapsed: 0, faceDir: dir.clone(),
    follow: { target, speed, stopDist, lastTargetPos: tp.clone() },
    onArrive: () => {
      if (_wukongHittable(this, target) && getHorizontalDistance(this.root.position, getWorldPosition(target)) <= stopDist + lolRangeToWorld(100) + getCollisionRadius(target)) {
        this._wukongEDamage(target, lvl);
        debugSkillHit('Wukong E(근두운 급습)', target, { extra: extra.length });
      }
      applyStatus(this, { id: 'wukongE_as', type: 'AS_BUFF', duration: e.attackSpeedSec, value: skillVal(e.attackSpeedByLevel, lvl) / 100 });
      if (this.currentActionKey === 'wukongE') { this.currentActionKey = null; this.currentPhase = null; this.currentTarget = target.hp > 0 ? target : null; this._resumeAfterAction(); }
    },
  };
};
CharacterController.prototype._wukongTickGhosts = function(dt) {
  const s = this._wukong, now = performance.now();
  for (let i = s.ghosts.length - 1; i >= 0; i--) {
    const g = s.ghosts[i], t = g.target;
    const alive = t && t.hp > 0 && !t.isDead;
    const tp = alive ? getWorldPosition(t) : null;
    let done = !alive || now >= g.until;
    if (!done) {
      const d = new THREE.Vector3(tp.x - g.pos.x, 0, tp.z - g.pos.z), dist = d.length(), step = g.speed * dt;
      if (dist <= step + lolRangeToWorld(75)) { done = true; if (_wukongHittable(this, t)) this._wukongEDamage(t, g.lvl); }
      else { d.normalize(); g.pos.addScaledVector(d, step); if (g.body) { g.body.position.set(g.pos.x, g.body.position.y, g.pos.z); g.body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); } }
    }
    if (done) { if (g.body) { if (g.body.parent) g.body.parent.remove(g.body); g.body.traverse((x) => { if (x.isMesh && x.material) for (const m of (Array.isArray(x.material) ? x.material : [x.material])) m.dispose(); }); } s.ghosts.splice(i, 1); }
  }
};

/* ---------------- R - 회전격 ---------------- */
// 회전 한 번(오공 또는 분신): 0.25초마다 반경 315 적에게 피해, 처음 맞은 적은 공중에 뜬다.
CharacterController.prototype._wukongTickSpin = function(sp, center, mult, fromClone) {
  const r = this._champData().R, now = performance.now();
  while (sp.nextTick <= now && sp.ticksDone < sp.ticks) {
    sp.ticksDone++; sp.nextTick += r.tickSec * 1000;
    let any = false;
    for (const { unit } of findEnemiesInRadius(center, r.radius)) {
      if (!_wukongHittable(this, unit)) continue;
      const raw = (r.adRatioPerSec * (this.stats.attackDamage || 0) + skillVal(r.maxHpPercentPerSecByLevel, sp.lvl) / 100 * (unit.maxHp || 0)) * r.tickSec * mult;
      applyDamage(unit, { isUltimate: true, rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, source: this });
      if (!sp.knocked.has(unit) && unit.hp > 0) { sp.knocked.add(unit); applyStatus(unit, { id: 'wukongR_knockup', type: 'KNOCKUP', duration: r.knockupSec, value: 1, source: this }); _wukongFx(getWorldPosition(unit)); }
      if (unit.isChampion && !sp.stacked) { sp.stacked = true; this._wukongOnHitEnemy(unit, fromClone); } // [추정] 한 번 시전에 패시브 1중첩
      else if (!fromClone) this._wukong.recent.set(unit, now);
      any = true;
    }
    // [추정] Q 재사용 대기시간 감소는 맞힌 피해 틱마다 한 번
    if (any && !sp.stacked && this.cooldowns.Q > 0) this.cooldowns.Q = Math.max(0, this.cooldowns.Q - this._champData().Q.cdReducePerHitSec);
  }
};
CharacterController.prototype._wukongStartSpin = function(lvl) {
  const r = this._champData().R, s = this._wukong, now = performance.now();
  s.spin = { until: now + r.spinSec * 1000, nextTick: now + r.tickSec * 1000, ticks: Math.round(r.spinSec / r.tickSec), ticksDone: 0, knocked: new Set(), lvl, stacked: false };
  applyStatus(this, { id: 'wukongR_ms', type: 'MS_BUFF', duration: r.spinSec, value: r.moveSpeedPercent / 100 });
  this.setSubState('R', r.spinSec);
  if (!s.ring) s.ring = _wukongMakeSpinRing(r.radius);
  // 동작: 여의봉 회전(Spell4)을 반복 - 서 있든 걷든(ability DB의 R substateLocomotion)
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell4'], { loop: THREE.LoopRepeat, fade: 0.06 });
  // 분신도 따라 돈다
  const cl = s.clone;
  if (cl) {
    cl.spin = { until: now + r.spinSec * 1000, nextTick: now + r.tickSec * 1000, ticks: Math.round(r.spinSec / r.tickSec), ticksDone: 0, knocked: new Set(), lvl, stacked: false };
    cl.pendingHit = null;
    if (!cl.ring) cl.ring = _wukongMakeSpinRing(r.radius);
    this._wukongClonePlay(cl, 'Spell4', true);
  }
};
CharacterController.prototype._wukongCastR = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate()) return;
  const r = this._champData().R, s = this._wukong, now = performance.now();
  if (s.rRecastUntil > now) {
    // 두 번째 사용(비용 없음[추정]) - 첫 사용 1초 뒤부터
    if (now < s.rLockUntil) { if (typeof showSkillToast === 'function') showSkillToast(`R - ${((s.rLockUntil - now) / 1000).toFixed(1)}초 뒤 다시 사용 가능`); return; }
    s.rRecastUntil = 0;
    this.cooldowns.R = abilityHasteCooldown(this, s.rCdSec, 'R');
    this._wukongBreakStealth();
    this._wukongStartSpin(s.rLvl);
    debugSkillHit('Wukong R(회전격 - 두 번째)', this);
    return;
  }
  if (!this._payCost('R', free)) return;
  s.rLvl = Math.max(1, this.skillLevels.R || 1);
  s.rCdSec = skillVal(r.cooldown, s.rLvl);
  this.cooldowns.R = 0; // 재사용 대기시간은 두 번째를 쓰거나 8초가 지나면
  s.rRecastUntil = now + r.recastWindowSec * 1000;
  s.rLockUntil = now + r.recastLockSec * 1000;
  this._wukongBreakStealth();
  this._wukongStartSpin(s.rLvl);
  debugSkillHit('Wukong R(회전격)', this);
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._wukongUpdate = function(dt) {
  if (this.championId !== 'wukong' || !this._wukong) return;
  const s = this._wukong, now = performance.now(), p = this._champData().passive;
  // 패시브 중첩 만료 → 방어력 다시 계산
  if (s.stacks && s.stackUntil <= now) { s.stacks = 0; this.recomputeStats(); }
  // 패시브 회복(5초마다 최대 체력 0.35% × 중첩 배율)
  if (this._wukongIsAlive() && this.hp < this.maxHp) {
    const heal = this.maxHp * p.hpPercentPer5 * this._wukongStackMult() * dt / 5 * (typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(this) : 1);
    this.hp = Math.min(this.maxHp, this.hp + heal);
  }
  if (s.qUntil && s.qUntil <= now) this._wukongConsumeQ();
  // 투명: 평타 동작이 시작되면 깨진다(_wukongBeforeAttack). 자기 팀 화면에서는 반투명
  const viewTeam = typeof visionSystem !== 'undefined' && visionSystem && visionSystem.viewTeam ? visionSystem.viewTeam : PLAYER_TEAM;
  this._wukongApplyTranslucent(unitIsInvisible(this) && (this.team || PLAYER_TEAM) === viewTeam);
  // R
  if (s.spin) {
    this._wukongTickSpin(s.spin, this.root.position, 1, false);
    if (s.ring) s.ring.position.set(this.root.position.x, 0.06, this.root.position.z);
    if (now >= s.spin.until) {
      s.spin = null; _wukongDispose(s.ring); s.ring = null;
      this.clearSubState('R');
      if (!this.currentActionKey && !this._dashState) this._resumeAfterAction();
    }
  }
  if (s.rRecastUntil && now >= s.rRecastUntil) { s.rRecastUntil = 0; this.cooldowns.R = abilityHasteCooldown(this, s.rCdSec, 'R'); }
  if (s.clone) this._wukongTickClone(dt);
  if (s.ghosts.length) this._wukongTickGhosts(dt);
  if (s.recent.size > 20) for (const [u, at] of s.recent) if (now - at > 10000) s.recent.delete(u);
};
CharacterController.prototype._wukongReset = function() {
  const s = this._wukong;
  if (s) {
    this._wukongRemoveClone();
    for (const g of s.ghosts) if (g.body && g.body.parent) g.body.parent.remove(g.body);
    _wukongDispose(s.ring);
    this._wukongApplyTranslucent(false);
    if (typeof this.clearAttackOverride === 'function') this.clearAttackOverride('wukongQ');
  }
  this._wukong = { stacks: 0, stackUntil: 0, qUntil: 0, qLvl: 1, stealthUntil: 0, translucent: false, clone: null, ghosts: [], recent: new Map(),
    spin: null, ring: null, rRecastUntil: 0, rLockUntil: 0, rCdSec: 0, rLvl: 1 };
};
// 죽으면: 투명·회전·분신·E 분신을 거둔다. 남은 R 두 번째 사용 창도 닫고 재사용 대기시간을 시작한다.
CharacterController.prototype._wukongOnDeath = function() {
  const s = this._wukong; if (!s) return;
  s.stealthUntil = 0; this._wukongApplyTranslucent(false);
  if (s.spin) { s.spin = null; this.clearSubState('R'); }
  _wukongDispose(s.ring); s.ring = null;
  this._wukongRemoveClone();
  for (const g of s.ghosts) if (g.body && g.body.parent) g.body.parent.remove(g.body);
  s.ghosts = [];
  if (s.rRecastUntil) { s.rRecastUntil = 0; this.cooldowns.R = abilityHasteCooldown(this, s.rCdSec, 'R'); }
  this._wukongConsumeQ();
};
