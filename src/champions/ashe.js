/* ============================================================
   애쉬(Ashe) 전투 로직
   ------------------------------------------------------------
   다른 챔피언들(바루스/이즈리얼/아리 등)과 동일한 패턴 - CharacterController.
   prototype 확장으로 챔피언 전용 메서드를 분리하고, character_controller.js의
   _beginAttackSwing/_onBasicAttackHit/castAbility/_dispatchCast/_die()/
   update() 해당 지점에서 championId === 'ashe'면 이 파일의 커스텀 함수로
   위임한다(공용 Controller 코드를 직접 뒤섞지 않는다는 이 프로젝트의
   원칙 그대로).

   사용자가 제공한 실제 애쉬.glb(87노드/24클립)로 모션을 구현했다. 이
   세션은 조직 네트워크 정책상 wiki.leagueoflegends.com/leagueoflegends.
   fandom.com/mobafire.com/공식 KR 챔피언 페이지 전부 EGRESS_BLOCKED라
   실시간 툴팁 원문 전체 대조는 하지 못했다 - 대신 WebSearch 스니펫으로
   교차 확인 가능했던 수치만 반영했고, champion_data.js의 ashe 항목
   상단 주석에 어떤 부분이 확인됐고 어떤 부분이 명시적 근사인지
   정리해뒀다(README도 참고).

   E(매 날리기)/R(마법의 수정화살)은 이 프로젝트에 새로 추가한 시야
   시스템(src/core/vision_system.js)에 연결되어 실제로 해당 지점의
   시야를 밝힌다 - visionSystem.grantVision(위치, 반경, 지속시간)이
   유일한 연결 지점이고, 수치는 전부 champion_data.js의 ashe
   (visionRadius/visionDurationSec)에서 가져오므로 튜닝이 쉽다.

   구현 범위상 명시적으로 근사/생략한 부분(수치를 지어내지 않고 명시적으로
   근사한 것 - 이 프로젝트의 기존 원칙 그대로):
   - E의 "경로"에 대한 실시간 시야는 구현하지 않았다 - 도착 지점에서만
     원형 시야를 부여한다(champion_data.js 주석 참고).
   - 패시브(서리 화살)의 치명타 강화 둔화는 실제로는 1초에 걸쳐 원래
     세기로 감쇠하지만, 이 프로젝트의 SLOW 상태이상 시스템에는 아직 감쇠
     기능이 없어 고정 세기로 근사한다.
   - W(일제 사격)의 정확한 사거리/폭(각도)과 마나 비용은 이번 세션에
     실시간으로 재검증하지 못해 널리 알려진 근사값을 사용했다.
   ============================================================ */

/* ---------------------------------------------------------------
   공용 - 살아있는지 확인(바루스 BUG 25와 동일한 이유 - UI 비활성화만
   믿지 않고 각 캐스트 함수 자체가 직접 검증한다)
   --------------------------------------------------------------- */
// 172차: 원작 형식 이펙트(ashe_lol_vfx.js) - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _asLolPlay = (c, name, at, opts) => typeof asheLolPlay === 'function' && asheLolPlay(c, name, at, opts);
const _asLolOn = () => typeof asheLolVfxActive === 'function' && asheLolVfxActive();
const _asLolStop = (c, key, hard) => { if (typeof asheLolStop === 'function') asheLolStop(c, key, hard); };
const _asHitPos = (t) => (getWorldPosition(t) || (t.mesh || t.root).position).clone();
// 투사체를 원작 형식 화살로 그린다: 기본 화살을 숨기고 기본 적중 섬광을 끈다(스킬이 자기 적중 이펙트를 낸다)
function _asLolProjectile(c, proj, name, dir) {
  if (!proj || !_asLolPlay(c, name, 'proj', { proj, dir })) return false;
  if (proj.mesh && proj.mesh.parent) proj.mesh.parent.remove(proj.mesh);
  proj.quietHit = true;
  return true;
}
// 끌 때까지 남는 이펙트를 모두 끈다(챔피언 교체·사망)
CharacterController.prototype._asheLolStopAll = function() {
  for (const k of ['qBow', 'qReady', 'eMis', 'rMis']) _asLolStop(this, k, true);
  this._asheQReadyOn = false;
  if (this._asheFreeze) { for (const key of this._asheFreeze.values()) _asLolStop(this, key, true); this._asheFreeze.clear(); }
};
// 서리 화살 둔화 중 서리 안개 - 대상마다 하나, 둔화(일반·치명타)가 모두 풀리거나 대상이 죽으면 끈다
CharacterController.prototype._asheFreezeFx = function(target) {
  const m = this._asheFreeze || (this._asheFreeze = new Map());
  if (m.has(target)) return;
  const key = 'frz' + (this._asheFreezeSeq = (this._asheFreezeSeq || 0) + 1);
  if (_asLolPlay(this, 'Ashe_Base_freeze', 'unit', { unit: target, key })) m.set(target, key);
};
CharacterController.prototype._asheTickFreezeFx = function() {
  const m = this._asheFreeze;
  if (!m || !m.size) return;
  for (const [t, key] of m) {
    if (t.hp > 0 && (getStatus(t, 'asheFrostShot') || getStatus(t, 'asheFrostShotCrit'))) continue;
    _asLolStop(this, key); m.delete(t);
  }
};
// 평타 화살·적중(controller_combat.js가 원거리 평타 탄을 만든 뒤 부른다)
CharacterController.prototype._asheBasicAttackFx = function(proj, crit) {
  if (!proj || !_asLolProjectile(this, proj, 'Ashe_Base_BA_mis')) return;
  const onHit = proj.onHit, self = this;
  proj.onHit = function(t) { const r = onHit ? onHit.apply(this, arguments) : undefined; if (t) _asLolPlay(self, crit ? 'Ashe_Base_BA_Crit_tar' : 'Ashe_Base_BA_tar', 'fixed', { position: _asHitPos(t) }); return r; };
};

CharacterController.prototype._asheIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};

/* ---------------------------------------------------------------
   패시브 - 서리 화살(Frost Shot)
   --------------------------------------------------------------- */

CharacterController.prototype._asheApplyFrostShot = function(target, isCritical) {
  if (!target || target.hp <= 0) return;
  const p = this._champData().passive;
  const slowPercent = this._asheFrostSlowPercent();
  const duration = p.slowDurationSec || 2.0;
  applyStatus(target, { id: 'asheFrostShot', type: 'SLOW', duration, value: slowPercent / 100, source: this });
  // 치명타: 둔화 2배로 시작해 첫 1초에 걸쳐 원래 세기로 감소(PC 위키). 둔화는 가장 강한 것 하나만 적용되므로
  // "2배 세기에서 2초에 걸쳐 0으로 선형 감소"하는 상태를 함께 걸면 처음 1초는 2배→1배로 내려오고
  // 그 뒤엔 기본 둔화가 남는다 - 원작 곡선과 정확히 같다.
  if (isCritical) {
    const mult = p.critSlowMultiplier || 2;
    const decaySec = p.critDecaySec || 1.0;
    applyStatus(target, { id: 'asheFrostShotCrit', type: 'SLOW', duration: decaySec * mult / (mult - 1), value: Math.min(0.99, slowPercent * mult / 100), decayLinear: true, source: this });
  }
  if (_asLolOn()) this._asheFreezeFx(target); // 172차: 둔화 동안 서리 안개
  else vfx.spawn('hit', getWorldPosition(target)?.clone() || target.mesh.position.clone(), undefined, { color: 0xbfe8ff });
};

// 기본 공격 명중 공통 훅(_onBasicAttackHit) - 서리 화살 둔화 적용 +
// 궁사의 집중(Q) 스택 획득. Q의 다발 공격(_asheFireFlurry)은 다중 대상이라
// 이 단일 대상 훅을 거치지 않고 완전히 분리 처리하므로, 여기서는 항상
// "일반 평타"만 다룬다 - 다발 공격 때문에 스택이 이중으로 쌓일 걱정이 없다.
// 서리 화살 둔화 세기(%): 1레벨 20% → 18레벨 30%(레벨 사이는 선형 보간 - 곡선 미공개).
CharacterController.prototype._asheFrostSlowPercent = function() {
  const p = this._champData().passive;
  const t = Math.min(1, Math.max(0, ((this.champLevel || 1) - 1) / 17));
  return p.slowPercentAtLevel1 + (p.slowPercentAtLevel18 - p.slowPercentAtLevel1) * t;
};

// 서리 화살 추가 피해 배율: 평타가 치명타 확률 × (100% + 무한의 대검 30%)만큼 추가 피해, 치명타 자체는 추가 피해 없음.
CharacterController.prototype._asheBasicAttackDamageMultiplier = function() {
  const p = this._champData().passive;
  const crit = Math.max(0, Math.min(1, this.stats.critChance || 0));
  const ratio = (p.critChanceBonusDamageRatio || 1) + (((this.itemBonusCritDamagePercent || 0) > 0) ? (p.critChanceBonusDamageRatioIE || 0) : 0);
  return 1 + crit * ratio;
};

CharacterController.prototype._asheOnBasicAttackHit = function(target, isCritical) {
  if (!target) return;
  this._asheApplyFrostShot(target, isCritical);
  const q = this._champData().Q;
  const maxStacks = q.maxStacks || 4;
  this._ashe.focusStacks = Math.min(maxStacks, (this._ashe.focusStacks || 0) + 1);
  this._ashe.focusExpiresAt = performance.now() + (q.stackWindowSec || 4) * 1000;
};

/* ---------------------------------------------------------------
   Q(궁사의 집중) - 스택 소모형 자기 자신 대상 상태 스킬
   --------------------------------------------------------------- */

CharacterController.prototype._asheCastQ = function(free = false) {
  if (!this._asheIsAlive()) return; // BUG 25와 동일한 이유
  if (isSilenced(this)) return;
  const q = this._champData().Q;
  const maxStacks = q.maxStacks || 4;
  if ((this._ashe.focusStacks || 0) < maxStacks) {
    const msg = `Q - 궁사의 집중 스택 부족 (${this._ashe.focusStacks || 0}/${maxStacks})`;
    console.log(`[SKILL BLOCKED] ${msg}`);
    showSkillToast(msg);
    return;
  }
  if (!this._payCost('Q', free)) return; // 쿨다운/마나는 0 - 실제 제약은 위 스택 게이트
  this._ashe.focusStacks = 0;
  this._ashe.focusExpiresAt = 0;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  const asPercent = skillVal(q.attackSpeedPercentByLevel, lvl);
  const durationSec = q.buffDurationSec || 6.0;
  applyStatus(this, { id: 'asheRangersFocus', type: 'AS_BUFF', duration: durationSec, value: asPercent / 100 });
  this._ashe.qActiveUntil = performance.now() + durationSec * 1000;
  this._ashe.flurryPending = true; // 시전 후 첫 다발은 화살 1발 추가(6발). 이후 지속시간 동안의 평타는 5발 다발.
  // 172차: 발동 - 몸 둘레 얼음 조각·빛, 지속 시간 동안 활이 파랗게 빛난다
  if (_asLolPlay(this, 'Ashe_Base_Q_buf', 'unit')) _asLolPlay(this, 'Ashe_Base_Q_Buf_bow', 'bone', { bone: 'BUFFBONE_GLB_WEAPON_1', key: 'qBow', stopAfter: durationSec });
  else vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 1.2, 0)), undefined, { color: 0xbfe8ff });
  debugSkillHit('Ashe Q (궁사의 집중 발동)', this, { attackSpeedPercent: asPercent, durationSec });
};

// Q로 강화된 첫 기본 공격 - character_controller.js의 _beginAttackSwing()이
// flurryPending을 확인해 일반 단일 대상 공격 대신 이 함수를 호출한다.
// 궁사의 집중 다발 공격: 평타 대상 하나에게 화살 5발(첫 다발 6발). 화살마다 피해·서리 화살,
// 적중 시 효과(아이템 등)는 다발당 1회. 평타처럼 서리 화살 추가 피해 배율이 적용된다.
CharacterController.prototype._asheFireFlurry = function(originalTarget, originPos, dirToTarget, willCrit, isFirst) {
  const q = this._champData().Q;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  const arrows = (q.flurryArrowCount || 5) + (isFirst ? (q.firstFlurryBonusArrows || 0) : 0);
  const perArrow = (skillVal(q.flurryArrowAdPercentByLevel, lvl) / 100) * this.stats.attackDamage * this._asheBasicAttackDamageMultiplier();
  if (!originalTarget || originalTarget.hp <= 0) { debugSkillMiss('Ashe Q (다발 공격)', '대상 없음'); return; }
  const t = originalTarget;
  for (let i = 0; i < arrows; i++) {
    const dmg = perArrow;
    const firstArrow = i === 0;
    const fp = projectiles.spawn({
      from: originPos, target: t, speed: q.flurryMissileSpeed ? lolRangeToWorld(q.flurryMissileSpeed) : this.stats.projectileSpeed * 2,
      color: 0xbfe8ff, realmId: this.realmId,
      onHit: (u) => {
        // 91차: 화살은 모두 평타 피해(대상 종류와 무관하게 같은 분류). 적중 효과는 다발당 한 번이라 둘째 화살부터는
        // isOnHitBonus로 표시해 룬·아이템이 공격 횟수를 화살마다 세지 않게 한다. 예전엔 챔피언/미니언/구조물마다 분류가 달랐다.
        const hit = { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, source: this, isBasicAttack: true, isAbility: false, isOnHitBonus: !firstArrow, armorPenPercent: this.armorPenPercent || 0 };
        if (u.isTurret) { applyDamageToTurret(u, hit, { isRanged: true, source: this, basicAttack: firstArrow }); return; }
        if (u.isMinion) { applyDamageToMinion(u, hit, true); this._asheApplyFrostShot(u, willCrit); return; }
        if (u.isInhibitor) { applyDamageToInhibitor(u, hit); return; }
        if (u.isNexus) { applyDamageToNexus(u, hit); return; }
        applyDamage(u, hit);
        this._asheApplyFrostShot(u, willCrit);
        // 적중 시 효과(아이템·집중 중첩 등)는 다발당 한 번 - 첫 화살에서만.
        if (firstArrow && typeof itemOnBasicAttackHit === 'function') itemOnBasicAttackHit(this, u, willCrit);
        debugSkillHit('Ashe Q (다발 공격)', u, { arrow: i + 1, of: arrows, dmg: dmg.toFixed(1) });
      },
    });
    // 172차: 다발 화살 - 굵고 밝은 파란 빛줄기, 적중 빛
    if (_asLolProjectile(this, fp, 'Ashe_Base_Q_mis')) { const onHit = fp.onHit, self = this; fp.onHit = function(u) { const r = onHit.apply(this, arguments); if (u) _asLolPlay(self, 'Ashe_Base_Q_tar', 'fixed', { position: _asHitPos(u) }); return r; }; }
  }
};

/* ---------------------------------------------------------------
   W(일제 사격) - 부채꼴 다중 대상 스킬샷(대상별 단일 판정)
   --------------------------------------------------------------- */

CharacterController.prototype._asheCastW = function(mouseWorldPoint, free = false) {
  if (!this._asheIsAlive()) return;
  if (isSilenced(this) || isCrowdControlled(this)) return;
  const w = this._champData().W;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  if (!this._payCost('W', free)) return;
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.currentActionKey = 'asheW'; this.currentPhase = 'STARTUP'; this.phaseCancelable = true;
  this.setState(STATE.W_CAST);
  this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });
  const castTime = w.castTimeSec != null ? w.castTimeSec : 0.25; // SKILL_TIMING_DATABASE.ashe.W와 동일
  this._ashe.wPending = {
    dir: dir.clone(), lvl: Math.max(1, this.skillLevels.W || 1),
    remainingFireSec: castTime, remainingRecoverySec: castTime + 0.15,
    fireDone: false, recoveryDone: false,
  };
};

CharacterController.prototype._asheResolveWImpact = function(p) {
  const w = this._champData().W;
  const origin = this.root.position.clone();
  // 화살 N발(7~11)이 부채꼴(27.75~46.25°)로 퍼진다. 화살마다 처음 맞은 적 하나에만 피해(한 대상은 한 번만).
  const coneDeg = skillVal(w.coneAngleDegByLevel, p.lvl) || 46;
  const arrows = skillVal(w.arrowsByLevel, p.lvl) || 9;
  // 28차: 화살 표시가 없어 범위가 보이지 않았다 - 판정 부채꼴(사거리·레벨별 각도)을 바닥에 잠깐 그린다(색·수명은 연출값).
  if (!_asLolOn() && typeof vfx.groundShapeFlash === 'function') vfx.groundShapeFlash(origin, p.dir, { kind: 'cone', range: lolRangeToWorld(w.range || 1200), angleDeg: coneDeg }, 0xbfe8ff, 0.45);
  // 94차(원작): 화살 하나하나가 실제로 날아가는 투사체(애쉬 앞 75에서 출발, 속도 2000)이고, 처음 닿은 적 하나에만 맞는다(한 적은
  // 화살 하나만). 예전엔 시전 순간의 적 위치로 맞을 대상을 미리 정해 거리만큼 늦게 피해만 줘서, 쏜 뒤에 움직여도 피할 수 없었다.
  const raw = skillVal(w.damageByLevel, p.lvl) + (w.bonusAdRatio || 0) * this._getBonusAD();
  const speedLol = w.missileSpeed || 2000, startLol = w.spawnOffset != null ? w.spawnOffset : 75;
  const taken = new Set();
  let anyHit = false, flying = arrows;
  for (let i = 0; i < arrows; i++) {
    const ang = THREE.MathUtils.degToRad(-coneDeg / 2 + (arrows > 1 ? (coneDeg * i) / (arrows - 1) : coneDeg / 2));
    const adir = p.dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), ang).setY(0).normalize();
    const from = origin.clone().addScaledVector(adir, lolRangeToWorld(startLol)); from.y = origin.y + BASE_UNIT * 0.6;
    const wp = projectiles.spawn({
      from, speed: lolRangeToWorld(speedLol), damage: 0, color: 0xbfe8ff, realmId: this.realmId,
      line: {
        dir: adir, maxDist: lolRangeToWorld(Math.max(0, (w.range || 1200) - startLol)), halfWidth: lolRangeToWorld(20), // 화살 반지름 20(240차: 게임 데이터 VolleyAttack mMissileWidth 20으로 확인)
        filter: (u) => !taken.has(u) && !u.isStructure && !u.isWard,
        onMiss: () => { if (--flying === 0 && !anyHit) debugSkillMiss('Ashe W (일제 사격)', '맞은 대상 없음'); },
      },
      onHit: (u) => { if (taken.has(u)) return; taken.add(u); anyHit = true; flying--; this._asheApplyWHit(u, raw, p.lvl); },
    });
    _asLolProjectile(this, wp, 'Ashe_Base_W_mis', adir); // 172차: 얼음 화살과 긴 빛 꼬리(공식 W1 - 판정 부채꼴 대신 화살이 보인다)
  }
};

CharacterController.prototype._asheApplyWHit = function(unit, raw, lvl) {
  {
    if (!unit || unit.hp <= 0) return;
    if (unit.isStructure) return; // 59차: 원작 - 일제 사격(스킬)은 구조물에 피해를 주지 않는다
    if (unit.isMinion) { applyDamageToMinion(unit, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1 }, true); this._asheApplyFrostShot(unit, false); _asLolPlay(this, 'Ashe_Base_W_tar', 'fixed', { position: _asHitPos(unit) }); return; }
    applyDamage(unit, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, source: this });
    this._asheApplyFrostShot(unit, false);
    if (!_asLolPlay(this, 'Ashe_Base_W_tar', 'fixed', { position: _asHitPos(unit) })) vfx.spawn('hit', getWorldPosition(unit)?.clone() || unit.mesh.position.clone(), undefined, { color: 0xbfe8ff });
    debugSkillHit('Ashe W (일제 사격)', unit);
  }
};

/* ---------------------------------------------------------------
   E(매 날리기) - 순수 정찰(비피해) 스킬 - 실제 시야 시스템에 연결됨
   --------------------------------------------------------------- */

CharacterController.prototype._asheCastE = function(mouseWorldPoint, free = false) {
  if (!this._asheIsAlive()) return;
  if (isSilenced(this)) return;
  const e = this._champData().E;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  const rawDist = mouseWorldPoint ? dir.length() : 0; // 45차: 커서가 없으면 최대 사거리(예전엔 단위 벡터 길이 1 = 아주 짧은 거리)
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  // 충전 2회(재충전 90~50초, 하나씩) + 사용 간격 5초(PC 위키).
  if (!free && (this._ashe.eCharges || 0) <= 0) { showSkillToast('E - 충전 없음'); return; }
  if (!this._payCost('E', free)) return;
  if (!free) {
    this._ashe.eCharges -= 1;
    if (!this._ashe.eRechargeEndAt) this._ashe.eRechargeEndAt = performance.now() + abilityHasteCooldown(this, skillVal(e.rechargeTime, Math.max(1, this.skillLevels.E || 1))) * 1000;
  }
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.currentActionKey = 'asheE'; this.currentPhase = 'STARTUP'; this.phaseCancelable = true;
  this.setState(STATE.E_CAST);
  this.playFirstAvailable(['Spell3'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });

  const worldRange = lolRangeToWorld(e.range || 4000);
  const dist = Math.min(rawDist || worldRange, worldRange);
  const targetPoint = this.root.position.clone().addScaledVector(dir, dist);
  const castTime = e.castTimeSec != null ? e.castTimeSec : 0.25; // SKILL_TIMING_DATABASE.ashe.E와 동일
  const flightSec = e.missileSpeed ? dist / lolRangeToWorld(e.missileSpeed) : 1.0;
  this._ashe.ePending = {
    targetPoint: targetPoint.clone(), origin: this.root.position.clone(), dir: dir.clone(), totalDist: dist, nextPathLol: 0, flightSec,
    remainingArriveSec: flightSec, remainingRecoverySec: castTime + 0.15,
    arriveDone: false, recoveryDone: false,
  };
  // 172차: 매(흰 빛 정령 새)가 같은 속도로 목적지까지 난다
  _asLolPlay(this, 'Ashe_Base_E_mis', 'path', { position: this.root.position.clone(), dir: dir.clone(), speed: e.missileSpeed ? lolRangeToWorld(e.missileSpeed) : dist / 1.0, length: dist, key: 'eMis' });
  debugSkillHit('Ashe E (매 날리기 - 정찰)', this, { dist: worldDistanceToLol(dist).toFixed(0) });
};

// 매가 목적지에 도착했을 때 - 실제 시야 시스템(visionSystem)에 임시
// 시야 공급원을 등록한다(이 데모의 핵심 "진짜 정찰" 기능).
CharacterController.prototype._asheResolveEArrival = function(p) {
  const e = this._champData().E;
  if (typeof visionSystem !== 'undefined' && visionSystem) {
    visionSystem.grantVision(p.targetPoint, e.visionRadius || 900, e.visionDurationSec || 5.0, this.team, { revealsBrush: true });
  }
  // 172차: 도착 - 큰 흰빛이 터지고, 시야를 밝히는 동안 옅은 빛기둥이 남는다
  _asLolStop(this, 'eMis');
  if (_asLolPlay(this, 'Ashe_Base_E_tar_explode', 'fixed', { position: p.targetPoint.clone() })) _asLolPlay(this, 'Ashe_Base_E_tar_linger', 'fixed', { position: p.targetPoint.clone(), stopAfter: e.visionDurationSec || 5.0 });
  else vfx.spawn('hit', p.targetPoint.clone(), undefined, { color: 0xd8f3ff });
  debugSkillHit('Ashe E (매 날리기 - 도착/시야 확보)', this);
};

/* ---------------------------------------------------------------
   R(마법의 수정화살) - 전 맵 사거리(Global) 관통형 스킬샷
   --------------------------------------------------------------- */

CharacterController.prototype._asheStunDurationForDistance = function(lolDistance) {
  const r = this._champData().R;
  const minSec = r.minStunSec != null ? r.minStunSec : 1.0;
  const maxSec = r.maxStunSec != null ? r.maxStunSec : 3.5;
  const maxDist = r.maxStunLolDistance || r.range || 20000;
  const frac = Math.max(0, Math.min(1, lolDistance / maxDist));
  return minSec + (maxSec - minSec) * frac;
};

CharacterController.prototype._asheCastR = function(mouseWorldPoint, free = false) {
  if (!this._asheIsAlive()) return;
  if (isSilenced(this) || isCrowdControlled(this)) return;
  const r = this._champData().R;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  if (!this._payCost('R', free)) return;
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.currentActionKey = 'asheR'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.R_CAST);
  this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });

  const castTime = r.castTimeSec != null ? r.castTimeSec : 0.5; // SKILL_TIMING_DATABASE.ashe.R과 동일
  this._ashe.rPending = {
    dir: dir.clone(), remainingFireSec: castTime, remainingRecoverySec: castTime + 0.2,
    fireDone: false, recoveryDone: false,
  };
};

CharacterController.prototype._asheResolveRFire = function(p) {
  const r = this._champData().R;
  this.currentPhase = 'ACTIVE';
  const origin = this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0));
  this._ashe.rTravel = {
    dir: p.dir.clone(), pos: origin.clone(),
    maxDist: lolRangeToWorld(r.range || 20000),
    halfWidth: lolRangeToWorld(r.width || 130) * 0.5,
    speed: lolRangeToWorld(r.missileSpeed || 1500),
    maxSpeed: lolRangeToWorld(r.missileMaxSpeed || r.missileSpeed || 1500),
    speedSteps: (r.missileSpeedBySecond || []).map((v) => lolRangeToWorld(v)), flightSec: 0,
    traveled: 0, vfxAccum: 0,
  };
  // 172차: 수정화살 - 같은 계단식 속도로 같은 길을 난다(맞으면 끈다)
  const t = this._ashe.rTravel;
  t.lol = _asLolPlay(this, 'Ashe_Base_R_mis', 'path', { position: origin.clone(), dir: p.dir.clone(), speed: t.speed, steps: t.speedSteps.length ? t.speedSteps : null, length: t.maxDist, key: 'rMis' });
  if (!t.lol) vfx.spawn('hit', origin.clone(), undefined, { color: 0x9fd7ff });
};

// 매 프레임 R 광선 진행. 첫 적 챔피언에 닿으면 즉시 명중 처리하고 스스로를
// 정리한다(이즈리얼 R처럼 계속 날아가며 여러 명을 관통하지 않는다).
CharacterController.prototype._asheTickRTravel = function(dt) {
  const travel = this._ashe && this._ashe.rTravel;
  if (!travel) return;
  // PC 위키: 비행 시간에 따라 1500 / 1700 / 1900 / 2100(초 단위 계단). 예전엔 초당 600 연속 가속(추정)이었다.
  travel.flightSec += dt;
  if (travel.speedSteps.length) travel.speed = travel.speedSteps[Math.min(travel.speedSteps.length - 1, Math.floor(travel.flightSec))];
  const remaining = Math.max(0, travel.maxDist - travel.traveled);
  const step = Math.min(remaining, Math.max(0, travel.speed * dt));
  const segFrom = travel.pos.clone(); // 94차: 연속 판정(이번 프레임 구간)
  travel.pos.addScaledVector(travel.dir, step);
  travel.traveled += step;

  travel.vfxAccum = (travel.vfxAccum || 0) + dt;
  if (!travel.lol && travel.vfxAccum >= 0.05) {
    travel.vfxAccum = 0;
    vfx.spawn('hit', travel.pos.clone(), undefined, { color: 0x9fd7ff });
  }

  for (const u of getAllEnemyUnits()) {
    if (!u || u.hp <= 0 || !u.isChampion) continue; // 미니언/포탑/억제기/넥서스는 무시하고 통과(공식 설명 그대로)
    if (isInSweptCircle(u, segFrom, travel.pos, travel.halfWidth)) {
      this._asheResolveRHit(u, travel);
      this._ashe.rTravel = null;
      return;
    }
  }
  if (travel.traveled >= travel.maxDist - 1e-4) {
    debugSkillMiss('Ashe R (마법의 수정화살)', '사거리 끝까지 아무 챔피언도 맞히지 못함');
    this._ashe.rTravel = null;
  }
};

// 주 대상 명중 처리(피해+기절) + 주변 적 스플래시(피해만, 기절 없음) +
// 명중 지점 임시 시야.
CharacterController.prototype._asheResolveRHit = function(primary, travel) {
  const r = this._champData().R;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  const raw = skillVal(r.damageByLevel, lvl) + (r.apRatio || 0) * (this.stats.abilityPower || 0);
  const lolDistance = worldDistanceToLol(travel.traveled);
  const stunSec = this._asheStunDurationForDistance(lolDistance);

  applyDamage(primary, { isUltimate: true, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this });
  applyStatus(primary, { id: 'asheR_stun', type: 'STUN', duration: stunSec, value: 0, source: this });
  _asLolStop(this, 'rMis', true); // 맞는 순간 화살을 바로 지운다(부드럽게 끄면 잠깐 허공에 남아 보였다)
  if (!_asLolPlay(this, 'Ashe_Base_R_tar', 'fixed', { position: _asHitPos(primary) })) vfx.spawn('hit', getWorldPosition(primary)?.clone() || primary.mesh.position.clone(), undefined, { color: 0x9fd7ff }); // 172차
  debugSkillHit('Ashe R (마법의 수정화살 - 주 대상)', primary, { stunSec: stunSec.toFixed(2), lolDistance: lolDistance.toFixed(0) });

  if (typeof visionSystem !== 'undefined' && visionSystem) {
    visionSystem.grantVision(travel.pos, r.visionRadius || 900, r.visionDurationSec || 3.0, this.team, { revealsBrush: true });
  }

  const splashRadius = lolRangeToWorld(r.splashRadius || 400);
  const splashMult = (r.splashDamagePercent != null ? r.splashDamagePercent : 100) / 100;
  for (const u of getAllEnemyUnits()) {
    if (!u || u === primary || u.hp <= 0) continue;
    if (!isInCircle(u, travel.pos, splashRadius)) continue;
    applyDamage(u, { isUltimate: true, rawDamage: raw * splashMult, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this });
    this._asheApplyFrostShot(u, false); // PC 위키: 주변 적에게도 서리 화살
    if (!_asLolPlay(this, 'Ashe_Base_W_tar', 'fixed', { position: _asHitPos(u) })) vfx.spawn('hit', getWorldPosition(u)?.clone() || u.mesh.position.clone(), undefined, { color: 0x9fd7ff });
    debugSkillHit('Ashe R (마법의 수정화살 - 주변 피해)', u);
  }
};

/* ---------------------------------------------------------------
   매 프레임 훅
   --------------------------------------------------------------- */

CharacterController.prototype._asheUpdate = function(dt) {
  if (this.championId !== 'ashe' || !this._ashe) return;
  const now = performance.now();

  if (this._ashe.focusStacks > 0 && now >= this._ashe.focusExpiresAt) {
    this._ashe.focusStacks = 0;
  }
  // E 충전: 하나씩 재충전, 최대 2회.
  if (this._ashe.eRechargeEndAt && now >= this._ashe.eRechargeEndAt) {
    const e = this._champData().E;
    this._ashe.eCharges = Math.min(e.maxCharges || 2, (this._ashe.eCharges || 0) + 1);
    this._ashe.eRechargeEndAt = this._ashe.eCharges < (e.maxCharges || 2)
      ? now + abilityHasteCooldown(this, skillVal(e.rechargeTime, Math.max(1, this.skillLevels.E || 1))) * 1000 : 0;
  }
  if (this._ashe.qActiveUntil && now >= this._ashe.qActiveUntil) {
    this._ashe.qActiveUntil = 0;
    this._ashe.flurryPending = false;
  }

  if (this._ashe.wPending) {
    const p = this._ashe.wPending;
    if (!p.fireDone) {
      p.remainingFireSec -= dt;
      if (p.remainingFireSec <= 0) {
        p.fireDone = true;
        if (this.currentActionKey === 'asheW') this._asheResolveWImpact(p);
      }
    }
    if (!p.recoveryDone) {
      p.remainingRecoverySec -= dt;
      if (p.remainingRecoverySec <= 0) {
        p.recoveryDone = true;
        if (this.currentActionKey === 'asheW') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
      }
    }
    if (p.fireDone && p.recoveryDone) this._ashe.wPending = null;
  }

  if (this._ashe.ePending) {
    const p = this._ashe.ePending;
    if (!p.arriveDone) {
      p.remainingArriveSec -= dt;
      // 경로 시야(PC 위키): 매가 100 유닛 날 때마다 그 위치에 0.5초 시야.
      const e = this._champData().E;
      const flown = p.flightSec > 0 ? Math.min(1, 1 - Math.max(0, p.remainingArriveSec) / p.flightSec) * p.totalDist : p.totalDist;
      const flownLol = worldDistanceToLol(flown);
      while (p.nextPathLol <= flownLol && typeof visionSystem !== 'undefined' && visionSystem) {
        const at = p.origin.clone().addScaledVector(p.dir, lolRangeToWorld(p.nextPathLol));
        visionSystem.grantVision(at, e.visionRadius || 1000, e.pathVisionSec || 0.5, this.team, { revealsBrush: true });
        p.nextPathLol += e.pathVisionStepLol || 100;
      }
      if (p.remainingArriveSec <= 0) {
        p.arriveDone = true;
        // 버그 수정: 예전엔 도착 시점에 애쉬가 아직 E 시전 중일 때만 도착 시야를 줬다. 행동 잠금(약 0.4초)이
        // 비행 시간(최대 약 2.9초)보다 짧아 먼 곳에 보내면 도착 시야가 아예 안 생겼다. 매는 애쉬 행동과 무관하게 난다.
        this._asheResolveEArrival(p);
      }
    }
    if (!p.recoveryDone) {
      p.remainingRecoverySec -= dt;
      if (p.remainingRecoverySec <= 0) {
        p.recoveryDone = true;
        if (this.currentActionKey === 'asheE') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
      }
    }
    if (p.arriveDone && p.recoveryDone) this._ashe.ePending = null;
  }

  if (this._ashe.rPending) {
    const p = this._ashe.rPending;
    if (!p.fireDone) {
      p.remainingFireSec -= dt;
      if (p.remainingFireSec <= 0) {
        p.fireDone = true;
        if (this.currentActionKey === 'asheR') this._asheResolveRFire(p);
      }
    }
    if (!p.recoveryDone) {
      p.remainingRecoverySec -= dt;
      if (p.remainingRecoverySec <= 0) {
        p.recoveryDone = true;
        if (this.currentActionKey === 'asheR') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
      }
    }
    if (p.fireDone && p.recoveryDone) this._ashe.rPending = null;
  }

  this._asheTickRTravel(dt);
  // 172차: 원작 형식 이펙트 - 집중 4중첩이면 활 빛, 둔화 서리 안개 정리, 애니메이션 이벤트
  if (_asLolOn()) {
    const ready = (this._ashe.focusStacks || 0) >= (this._champData().Q.maxStacks || 4) && this.hp > 0;
    if (ready && !this._asheQReadyOn) { this._asheQReadyOn = true; _asLolPlay(this, 'Ashe_Base_Q_ready', 'bone', { bone: 'BUFFBONE_GLB_WEAPON_1', key: 'qReady' }); }
    else if (!ready && this._asheQReadyOn) { this._asheQReadyOn = false; _asLolStop(this, 'qReady'); }
    if (!this._ashe.qActiveUntil) _asLolStop(this, 'qBow'); // 사망 등으로 일찍 끝나면
  }
  this._asheTickFreezeFx();
  if (typeof asheLolVfxTick === 'function') asheLolVfxTick(this);
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 애쉬 Q(궁사의 집중) 다발 공격: 최대 집중을 소모해 Q를 사용한 뒤
// 나가는 "첫" 기본 공격은 평범한 단일 대상 공격이 아니라, 6발의
// 화살로 갈라져 여러 대상에게 나뉘어 명중하는 다발 공격이다. 이
// 스윙은 다중 대상이라 아래의 단일 대상 평타 경로(공용 attackResult/투사체)와
// _onBasicAttackHit()을 전혀 거치지 않고 완전히 분리된 전용 함수
// (_asheFireFlurry)로 처리한다(공용 _beginAttackSwing의 replaceAttackRelease 칸).
// 버그 수정: 예전엔 Q 후 "첫 평타 1번"만 다발 공격이었다 - 원작은 Q 지속시간(6초) 동안의 모든
// 평타가 다발 공격(첫 다발만 화살 1발 추가).
// true를 돌려주면 공용 단일 대상 평타 대신 이 다발 공격으로 처리했다는 뜻.
CharacterController.prototype._asheReplaceAttackRelease = function(target, originPos, dirToTarget, willCrit) {
    if (!(this._ashe && performance.now() < (this._ashe.qActiveUntil || 0))) return false;
    const isFirst = !!this._ashe.flurryPending;
    this._ashe.flurryPending = false;
    if (!(typeof asheLolVfxActive === 'function' && asheLolVfxActive())) vfx.spawn('basicAttack', originPos, dirToTarget); // 172차: 원작 형식 이펙트면 Q 다발 화살이 대신한다
    this._asheFireFlurry(target, originPos, dirToTarget, willCrit, isFirst);
    return true;
};

// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.ashe = {
  // 패시브(서리 화살): 기본 공격마다 대상을 둔화시킨다(치명타면 더 강한 둔화로 대체). Q 다발 공격(_asheFireFlurry)은
  // 다중 대상이라 이 단일 대상 적중 처리를 거치지 않고 자체적으로 처리한다.
  onHit(c, target, ctx) { c._asheOnBasicAttackHit(target, ctx.isCritical); },
  replaceAttackRelease(c, target, originPos, dir, willCrit) { return c._asheReplaceAttackRelease(target, originPos, dir, willCrit); },
  // 서리 화살: 치명타는 추가 피해 없음(둔화만 강화), 대신 모든 평타가 치명타 확률 비례 추가 피해.
  adjustAttackResult(c, result) {
    result.rawDamage = c.stats.attackDamage * c._asheBasicAttackDamageMultiplier();
    result.isCritical = false;
    result.critMultiplier = 1;
  },
  attackProjectileFx(c, proj, crit) { if (typeof c._asheBasicAttackFx === 'function') c._asheBasicAttackFx(proj, crit); }, // 172차
};

// 196차: 캐릭터 본체(character_controller.js) 안의 애쉬 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.ashe = {
  update(c, dt) { c._asheUpdate(dt); },
  // 197차: 사망 처리(controller_lifecycle.js)에서 옮겨 왔다. 집중 스택/궁사의 집중 버프가 부활 직후까지 남아 공짜로 강화 다발
  // 공격이 나가면 안 되고, 진행 중이던 W/E/R 판정 지연이나 R의 전 맵 관통 광선도 죽는 순간 정리한다.
  onDeath(c) {
    if (typeof c._asheLolStopAll === 'function') c._asheLolStopAll(); // 172차
    if (c._ashe) {
      c._ashe.focusStacks = 0; c._ashe.focusExpiresAt = 0;
      c._ashe.qActiveUntil = 0; c._ashe.flurryPending = false;
      c._ashe.wPending = null; c._ashe.ePending = null; c._ashe.rPending = null; c._ashe.rTravel = null;
      clearStatus(c, 'asheRangersFocus');
    }
  },
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 평타는 Attack1/Attack2 2종뿐이다(실제 애쉬.glb 24클립 확인). 대기는 Idle1(Idle2~5는 감정 표현 변형으로 추정), 이동은 Run으로 고정한다.
CHAMPION_ACTION_DATA_HOOKS.ashe = {
  attackClips(resolver) { const v = actionDbClips('ashe', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) { pinDbIdleMove(data, 'ashe', resolver); },
};
