// 241차: 원작 형식 이펙트(yasuo_lol_vfx.js) - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _yasuoLol = (c, name, at, opts) => typeof yasuoLolPlay === 'function' && yasuoLolPlay(c, name, at, opts);
// Extracted from CharacterController: _yasuoLevelValue
CharacterController.prototype._yasuoLevelValue = function(arr, lvl) {  return arr[Math.max(1, Math.min(arr.length, lvl)) - 1];
};

// 강철 폭풍 쿨다운/시전 시간 공용 감소율. 추가 공격 속도(레벨 성장분 포함)
// 1%당 쿨다운 0.6%(최대 66.67%) / 시전 시간 0.41667%(최대 50%) 감소 - 요네와 동일한
// 관계식(요네.bin YoneQ 수치). 버그 수정: 예전 식 (최종공속 - 0.697) / 0.011은
// 100으로 나누는 것을 빠뜨려 추가 공속 2%만 있어도 곧바로 상한(66%)에 붙었다.
CharacterController.prototype._yasuoQReduction = function(perBonusAs, max) {
    const bonusAsPercent = this._totalBonusAttackSpeed() * 100;
    return Math.min(max, Math.max(0, bonusAsPercent * perBonusAs / 100));
};

CharacterController.prototype._yasuoQCooldown = function() {
    const q = this._champData().Q;
    const lvl = Math.max(1, Math.min(5, Number(this.skillLevels.Q) || 1));
    return this._yasuoLevelValue(q.cooldown, lvl) * (1 - this._yasuoQReduction(q.cdReductionPerBonusAs, q.cdReductionMax));
};

CharacterController.prototype._yasuoQCastTime = function() {
    const q = this._champData().Q;
    const lvl = Math.max(1, Math.min(5, Number(this.skillLevels.Q) || 1));
    return this._yasuoLevelValue(q.castTime, lvl) * (1 - this._yasuoQReduction(q.castReductionPerBonusAs, q.castReductionMax));
};

// 치명타 배율(무한의 대검 포함) - 91차: 원작처럼 (기본 175% + 대검) × 치명타 피해 보정(0.95). 예전엔 보정이 없고
// Q가 대검 보너스를 보정 뒤에 더했다(평타 경로 calculateDamage와 다른 값). 치명타 확률 2배/초과분 추가 공격력은
// recomputeStats()의 공용 처리(applyIntentPassive)가 맡는다.
CharacterController.prototype._yasuoCritMultiplier = function() { const mod = this.stats.critDamageModifier || 1; return ((this.stats.critMultiplier || 1.75) / mod + (this.itemBonusCritDamagePercent || 0)) * mod; };

// PC 위키(V13.15): 보호막 125~600은 "레벨 성장 공식"(능력치와 같은 곡선)을 쓴다 - 예전엔 레벨당 같은 양씩 선형 증가였다(양끝 값은 같음).
CharacterController.prototype._yasuoShieldAmount = function() {  const p = this._champData().passive; return growStat(p.shieldBase, p.shieldPerLevel, this.champLevel || 1);
};

// 결의: 이동한 거리(LoL 단위)만큼 기류를 얻는다. 버그 수정: 예전엔 "월드 거리"에
// LoL 단위 기준값(59.5)을 그대로 적용해, 실제로는 수만 유닛을 걸어야 기류가 찼다.
CharacterController.prototype._yasuoGainFlowFromMovement = function(dt) {
    if (!this._yasuo || this.state === STATE.DEAD) return;
    if (!this._yasuo.lastMovePosition) this._yasuo.lastMovePosition = this.root.position.clone();
    const dWorld = this.root.position.distanceTo(this._yasuo.lastMovePosition); this._yasuo.lastMovePosition.copy(this.root.position);
    if (dWorld <= 0 || this._yasuo.flow >= 100) return;
    const p = this._champData().passive;
    const unitsPerStack = valueByBreakpoints(p.flowUnitsPerStack, this.champLevel || 1);
    this._yasuo.flow = Math.min(p.flowMax || 100, this._yasuo.flow + worldDistanceToLol(dWorld) / unitsPerStack);
};

// Extracted from CharacterController: _yasuoQStackTick
CharacterController.prototype._yasuoQStackTick = function() {
    if (this._yasuo.qStacks > 0 && performance.now() > this._yasuo.qStackExpiresAt) { this._yasuo.qStacks = 0; this._yasuo.qStackExpiresAt = 0; }

};

// Extracted from CharacterController: _yasuoEStackTick
CharacterController.prototype._yasuoEStackTick = function() {
    if (this._yasuo.eStacks > 0 && performance.now() > this._yasuo.eStacksExpiresAt) { this._yasuo.eStacks = 0; this._yasuo.eStacksExpiresAt = 0; }
    const now = performance.now(); for (const [id, until] of this._yasuo.eTargetCooldowns) if (now >= until) this._yasuo.eTargetCooldowns.delete(id);

};

// Extracted from CharacterController: _yasuoTargetKey
CharacterController.prototype._yasuoTargetKey = function(t) {  return t?.id || t?.uuid || t;
};

// Extracted from CharacterController: _yasuoApplyQHit
CharacterController.prototype._yasuoApplyQHit = function(target, { tornado=false, circle=false } = {}) {
    const q = this._champData().Q;
    const lvl = Math.max(1, Math.min(5, Number(this.skillLevels.Q) || 1));
    const base = this._yasuoLevelValue(q.damageByLevel, lvl);
    // 버그 수정: (1) 치명타가 항상 터지도록 crit=true로 고정돼 있었고, (2) 이미 치명타
    // 배율을 곱해 둔 계수(critTotalAdRatio)에 isCritical로 배율을 "한 번 더" 곱해 Q 피해가
    // 약 1.8배 부풀었다. 이제 치명타 확률대로 굴리고, 치명타면 AD 계수 부분에만 치명타
    // 배율(+무한의 대검)을 곱한다(기본 피해는 치명타 영향 없음). 같은 Q 한 번에 맞은
    // 대상들은 한 번 굴린 결과(_yasuoQCritRoll)를 공유한다.
    const crit = this._yasuoQCritRoll != null ? this._yasuoQCritRoll : (Math.random() < (this.stats.critChance || 0));
    const critMult = this._yasuoCritMultiplier();
    const raw = base + this.stats.attackDamage * q.totalAdRatio * (crit ? critMult : 1);
    const first = !this._yasuoQHitConsumed;
    // R 이후 15초 "치명타 공격"의 추가 방어력 무시는 치명타가 실제로 터졌을 때만.
    applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isAbility: true, bonusArmorIgnorePercent: (crit && this._yasuo.rArmorBuffUntil > performance.now() ? this._champData().R.armorIgnoreBonusPercent : 0), source: this });
    if (first) this._yasuoQHitConsumed = true;
    // 적중 시 효과(PC 위키): 일반 Q/회오리는 "처음 맞은 대상"에게, E 중 Q(원형)는 맞은 모두에게
    // 아이템 적중 시 효과·공격 시 효과를 적용한다(주문검 발동은 제외). 예전엔 전혀 적용되지 않았다.
    if ((first || circle) && typeof itemOnBasicAttackHit === 'function' && target.hp > 0) itemOnBasicAttackHit(this, target, crit, { fromAbility: true });
    if (tornado) applyStatus(target, { id:'yasuoQKnockup', type:'KNOCKUP', duration:q.knockupDuration, value:1 });
    _yasuoLol(this, tornado ? 'Yasuo_Base_Q_wind_hit_tar' : 'Yasuo_Base_Q_hit_tar', 'unit', { unit: target });
    return raw;

};

// Extracted from CharacterController: _yasuoFindQTargets
// Q1/Q2 직선(사거리 450, 폭 80) / EQ 원형 판정. 버그 수정: 예전엔 인자 자리에
// this를 넣어 옵션이 통째로 무시되고(직선이 아니라 원형 판정) 반환값도 {unit} 객체
// 배열이라 호출부와 형식이 달랐다. 또 실제 Q는 "부채꼴"이 아니라 일정 폭의 직선이다.
CharacterController.prototype._yasuoFindQTargets = function(dir, range, radius = null) {
    const alive = (u) => u && u.hp > 0;
    if (radius != null) return findEnemiesInRadius(this.root.position, radius).map(h => h.unit).filter(alive);
    const q = this._champData().Q;
    // 가까운 순으로 정렬 - "처음 맞은 대상"(적중 시 효과 적용 대상)을 정확히 고르기 위해.
    const o = this.root.position;
    return findEnemiesInLine(o, dir, range, q.width || 80).filter(alive)
      .sort((a, b) => o.distanceToSquared(getWorldPosition(a)) - o.distanceToSquared(getWorldPosition(b)));
};

// Extracted from CharacterController: _yasuoStartQ3Tornado
CharacterController.prototype._yasuoStartQ3Tornado = function(dir) {
    const q = this._champData().Q;
    const forward = dir.clone().setY(0);
    if (forward.lengthSq() < 1e-8) forward.set(0, 0, 1); else forward.normalize();
    const origin = this.root.position.clone();
    this._yasuo.qTornadoTravel = {
      dir: forward,
      pos: origin.clone(),
      maxDist: lolRangeToWorld(q.tornadoRange),
      halfWidth: lolRangeToWorld(q.tornadoWidth != null ? q.tornadoWidth : 180) * 0.5, // 예전엔 "폭" 값을 반폭으로 써서 판정이 2배 넓었다
      speed: lolRangeToWorld(q.tornadoSpeed != null ? q.tornadoSpeed : 1000),
      traveled: 0,
      hitSet: new Set(),
      critRoll: Math.random() < (this.stats.critChance || 0),
    };
    // 회오리를 날리는 순간 중첩을 소모한다 - 예전엔 회오리가 끝까지 날아간 "뒤"에야
    // 0으로 돌려서, 비행 중(약 1초)에 Q를 다시 쓰면 회오리가 또 나갔다.
    this._yasuo.qStacks = 0;
    if (typeof window !== 'undefined' && window.yasuoSetQStacks) window.yasuoSetQStacks(0);
    // 241차: 원작 회오리(Q_wind_mis)가 판정과 같은 속도(1200)·거리(1100)로 날아간다
    if (!_yasuoLol(this, 'Yasuo_Base_Q_wind_mis', 'path', { position: origin, dir: forward, length: this._yasuo.qTornadoTravel.maxDist, speed: this._yasuo.qTornadoTravel.speed }))
      vfx.spawn('q', origin.clone().addScaledVector(forward, 1.2), forward, { tornado: true, size: 1.25 });
};

// Extracted from CharacterController: _yasuoTickQ3Tornado
CharacterController.prototype._yasuoTickQ3Tornado = function(dt) {
    const travel = this._yasuo && this._yasuo.qTornadoTravel;
    if (!travel) return;
    const remaining = Math.max(0, travel.maxDist - travel.traveled);
    const step = Math.min(remaining, Math.max(0, travel.speed * dt));
    const segFrom = travel.pos.clone(); // 94차: 연속 판정(이번 프레임 구간)
    travel.pos.addScaledVector(travel.dir, step);
    travel.traveled += step;

    for (const u of getAllEnemyUnits()) {
      if (!u || u.hp <= 0 || travel.hitSet.has(u)) continue;
      if (isInSweptCircle(u, segFrom, travel.pos, travel.halfWidth)) {
        travel.hitSet.add(u);
        this._yasuoQCritRoll = travel.critRoll;
        this._yasuoApplyQHit(u, { tornado: true, circle: false });
        this._yasuoQCritRoll = null;
      }
    }

    if (travel.traveled >= travel.maxDist - 1e-4) this._yasuoFinishQ3Tornado();

};

// Extracted from CharacterController: _yasuoFinishQ3Tornado
CharacterController.prototype._yasuoFinishQ3Tornado = function() {
    if (!this._yasuo || !this._yasuo.qTornadoTravel) return;
    this._yasuo.qTornadoTravel = null;
    this._yasuo.qStacks = 0;
    if (window.yasuoSetQStacks) window.yasuoSetQStacks(0);

};

// Extracted from CharacterController: _yasuoClearPostQMoveEntry
CharacterController.prototype._yasuoClearPostQMoveEntry = function() {
    if (this._transientMoveClipNames && this._transientMoveClipNames.has('Run1_IN_Raw')) {
      this._endTransientMoveClip('Run1_IN_Raw');
    }
    if (this._yasuo) this._yasuo.qMoveEntryPending = false;

};

// Extracted from CharacterController: _yasuoCastQ
CharacterController.prototype._yasuoCastQ = function(mouseWorldPoint, free=false) {
    if (isSilenced(this) || isCrowdControlled(this)) return;
    // 버그 수정: 예전엔 여기서 skillLevels.Q를 강제로 1 이상으로 덮어써, 스킬 포인트를
    // 찍지 않은 Q도 _payCost()의 "아직 배우지 않음" 검사를 통과했다.
    if (this.currentActionKey === 'yasuoQ' && this.currentPhase == null) {
      this.currentActionKey = null;
    }
    if (!this._payCost('Q', free)) return;
    this._yasuoClearPostQMoveEntry();
    this._yasuoQStackTick();
    const q = this._champData().Q;
    const dir = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0) : new THREE.Vector3(0,0,1).applyQuaternion(this.root.quaternion);
    if (dir.lengthSq() < 1e-6) dir.set(0,0,1); dir.normalize(); this.faceDirectionInstant(dir); const __aim = this._captureAim(mouseWorldPoint); // 96차: 시전 시간 중 점멸하면 새 위치 → 원래 조준점
    const stackBefore = this._yasuo.qStacks;
    const inEDash = this.currentActionKey === 'yasuoE' && this.currentPhase === 'ACTIVE';
    // E 돌진 중 Q(EQ): E의 돌진/피해 타이머를 취소하지 않고 Q만 겹쳐 재생한다.
    // 기존 runAction()은 새 액션 시작 시 이전 타이머를 전부 지워 E가 끝나지 않는
    // 문제가 있었기 때문에, E 중 Q는 별도 one-shot 경로로 처리한다.
    if (inEDash) {
      // E 돌진 중 Q(EQ): 원작은 시전 시간 없이, 돌진이 "끝나는 순간" 야스오 주변
      // 원형 범위를 친다(3중첩이면 그 원 안 전원 공중에 뜸). 버그 수정: 예전엔 별도
      // 타이머로 시전 시간 뒤에 판정했고, 3중첩 EQ의 반경으로 회오리 사거리(1150)를
      // 써서 주변 1150 안의 모든 적을 띄웠다.
      this._yasuoQHitConsumed = false;
      this.playFirstAvailable(['Spell1_Dash'], { loop: THREE.LoopOnce, fade: 0.03, clampWhenFinished: true });
      this._yasuo.eqPending = { tornado: stackBefore >= 2, stackBefore, dir: dir.clone() };
      _yasuoLol(this, 'Yasuo_Base_EQ_SwordGlow', 'unit', { height: 100, stopAfter: 0.4 });
      if (!free) this.cooldowns.Q = abilityHasteCooldown(this, this._yasuoQCooldown());
      return;
    }
    const tornado = stackBefore >= 2;
    const anim = inEDash ? 'Spell1_Dash' : (tornado ? 'Spell1C' : stackBefore === 1 ? 'Spell1B' : 'Spell1A');
    const castTime = this._yasuoQCastTime();
    this._yasuo.qMoveEntryPending = true;
    this.currentActionKey='yasuoQ'; this.currentPhase='STARTUP'; this.setState(STATE.Q_CAST);
    this.runAction('yasuoQ', STATE.Q_CAST, { faceDir: dir, startupOverride: castTime, recoveryOverride: 0.08, dataOverride:{ clips:[anim], startup:castTime, recovery:0.08, cancelToMove:false, cancelToSpell:false, cancelable:false, dmg:0 }, onFire:()=>{ __aim.apply(dir);
      this._yasuoQHitConsumed = false;
      if (tornado) {
        // Q3(회오리바람)는 시전 순간 전체 사거리를 한 번에 검사하지 않는다.
        // 야스오가 바라보는 방향으로 실제 투사체처럼 이동하며, 진행 경로에
        // 있는 적만 맞는다(뒤쪽/사거리 밖/각도 밖 적은 맞지 않음).
        this._yasuoStartQ3Tornado(dir);
        return;
      }
      _yasuoLol(this, stackBefore === 1 ? 'Yasuo_Base_Q_windstrike_02' : 'Yasuo_Base_Q_WindStrike', 'fixed', { position: this.root.position.clone(), dir }); // 241차: 원작 찌르기(1타·2타)
      const unique = this._yasuoFindQTargets(dir, q.range);
      this._yasuoQCritRoll = Math.random() < (this.stats.critChance || 0);
      for (const t of unique) this._yasuoApplyQHit(t, { tornado:false, circle:false });
      this._yasuoQCritRoll = null;
      if (unique.length) { this._yasuo.qStacks = Math.min(2, stackBefore + 1); if (window.yasuoSetQStacks) window.yasuoSetQStacks(this._yasuo.qStacks); this._yasuo.qStackExpiresAt = performance.now() + q.stackDuration*1000; }
    },});
    const cd = this._yasuoQCooldown(); if (!free) this.cooldowns.Q = abilityHasteCooldown(this, cd);

};

// Extracted from CharacterController: _yasuoCastW
CharacterController.prototype._yasuoCastW = function(mouseWorldPoint, free=false) {
    if (isSilenced(this) || isCrowdControlled(this)) return;
    if (!this._payCost('W', free)) return;
    this._yasuoClearPostQMoveEntry();
    const w=this._champData().W, lvl=this.skillLevels.W||1, width=this._yasuoLevelValue(w.width,lvl);
    const dir = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint,this.root.position).setY(0) : new THREE.Vector3(0,0,1).applyQuaternion(this.root.quaternion); if(dir.lengthSq()<1e-6)dir.set(0,0,1);dir.normalize();
    // 버그 수정: Spell2_0/90/-90/180/-180은 "야스오가 보는 방향 기준" 시전 방향별 모션이다
    // (몸을 돌리지 않고 옆/뒤로 장막을 펼침). 예전엔 먼저 몸을 시전 방향으로 돌려 놓고
    // 월드 좌표 각도로 클립을 골라서, 화면상 방향에 따라 엉뚱한 옆/뒤 모션이 나왔다.
    const local = dir.clone().applyQuaternion(this.root.quaternion.clone().invert());
    const angle = Math.atan2(local.x, local.z) * 180 / Math.PI; // 0=정면, +90=오른쪽
    let anim; if(angle>=135||angle<=-135) anim=angle>=0?'Spell2_180':'Spell2_-180'; else if(angle>45) anim='Spell2_90'; else if(angle<-45) anim='Spell2_-90'; else anim='Spell2_0';
    if (!this.findAnimation(anim)) anim = 'Spell2_BASE';
    const clip=this.findAnimation(anim); const dur=clip?clip.duration:0.35;
    this.currentActionKey='yasuoW'; this.currentPhase='ACTIVE'; this.setState(STATE.W_CAST);
    // PC 위키: 시전 시간 0.013초, 시전 중 이동 가능. 예전엔 min(0.25, 클립 길이) 뒤에 장막을 세우고 클립 전체(약 0.7초) 동안
    // 이동·스킬을 막았다. 장막은 액션 취소와 무관한 타이머로 0.013초 뒤에 세우고, 모션은 이동·스킬로 언제든 끊기게 한다.
    const castSec = w.castTimeSec ?? 0.013;
    this._champTimeout(()=>{ if (this.hp > 0) this._yasuoCreateWindwall(dir,width); }, castSec*1000);
    this.runAction('yasuoW',STATE.W_CAST,{startupOverride:castSec,recoveryOverride:Math.max(0.05,dur-castSec),dataOverride:{clips:[anim],startup:castSec,recovery:Math.max(0.05,dur-castSec),cancelToMove:true,cancelToSpell:true,cancelable:true,dmg:0},onFire:()=>{}});
    const aramW = typeof getAramBalance === 'function' && getAramBalance(this)?.abilityCooldown?.W; // 91차: 칼바람 W 27~19초
    if(!free) this.cooldowns.W=abilityHasteCooldown(this, this._yasuoLevelValue(aramW || w.cooldown,lvl));

};

// 80차: 바람 장막의 현재 전방 거리(world). 0.6초 동안 0→350, 이후 남은 지속 시간 동안 +50(PC 위키).
// 예전엔 폭×0.75 지점(240~450, 레벨 따라 달라짐)까지 0.18초 만에 가서 멈췄다.
function yasuoWindwallOffsetWorld(wall) {
  const w = CHAMPION_DATA.yasuo.W;
  const t = (performance.now() - wall.createdAt) / 1000, travelSec = w.wallTravelSec || 0.6, dur = w.duration || 4;
  const lol = t <= travelSec ? (w.wallTravel || 350) * (t / travelSec)
    : (w.wallTravel || 350) + (w.wallDrift || 0) * Math.min(1, (t - travelSec) / Math.max(dur - travelSec, 1e-6));
  return lolRangeToWorld(lol);
}

// Extracted from CharacterController: _yasuoCreateWindwall
CharacterController.prototype._yasuoCreateWindwall = function(dir,width) {
    // 바람 장막은 시전한 자리에 고정된다 - 예전엔 판정 기준점이 매 프레임 야스오의
    // 현재 위치라 야스오를 따라다녔다(projectile_system.js가 origin을 읽음).
    const w = this._champData().W;
    this._yasuo.windwall={dir:dir.clone(),origin:this.root.position.clone(),width:lolRangeToWorld(width),expiresAt:performance.now()+(w.duration||4)*1000,createdAt:performance.now()};
    // 241차: 원작 바람 장막(레벨별 W_windwall1~5, 적 화면은 w_windwall_enemy_01~05 - yasuo_lol_vfx.js가 보는 사람 기준으로 고른다)
    const wl = Math.max(1, Math.min(5, Number(this.skillLevels.W) || 1));
    _yasuoLol(this, 'Yasuo_Base_W_windwall_activate', 'unit');
    _yasuoLol(this, '#wall' + wl, 'wall', { position: this.root.position.clone(), dir: dir.clone(), duration: w.duration || 4 });

};

// 질풍검 피해: 돌진이 대상에 닿는 순간 적용(원작 - 관통하며 접촉 시 피해). 예전엔 돌진(475)이 끝난 뒤에 넣었다.
CharacterController.prototype._yasuoApplyEDashDamage = function() {
    if (!this._yasuo || this._yasuo.eDashDamageApplied) return;
    this._yasuo.eDashDamageApplied = true;
    const target = this._yasuo.eDashTarget;
    const key = this._yasuo.eDashTargetKey;
    const e = this._champData().E;
    const lvl = Math.max(1, Math.min(5, Number(this.skillLevels.E) || 1));
    const stacks = Math.max(0, Math.min(4, this._yasuo.eDashStacksAtStart || 0));
    const mult = 1 + stacks * 0.25;
    const min = this._yasuoLevelValue(e.damageMin, lvl);
    const baseAd = computeChampionStats('yasuo', this.champLevel).attackDamage; // 레벨 기본 AD(원작 성장 공식)
    const bonusAd = Math.max(0, this.stats.attackDamage - baseAd);
    const raw = (min + e.bonusAdRatioMin * bonusAd + e.apRatioMin * this.stats.abilityPower) * mult;

    if (target && target.hp > 0) {
      // E(질풍검)는 치명타 스킬이 아니다 - crit/critMult 변수를 참조하지
      // 않고(ReferenceError 방지) 항상 비치명타로 고정 적용한다.
      applyDamage(target, {
        rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL,
        isCritical: false, critMultiplier: 1, source: this
      });
      _yasuoLol(this, 'Yasuo_Base_E_dash_hit', 'unit', { unit: target });
    }

    if (key != null) {
      this._yasuo.eTargetCooldowns.set(
        key,
        performance.now() + this._yasuoLevelValue(e.targetCooldown, lvl) * 1000
      );
    }
    this._yasuo.eStacks = Math.min(4, stacks + 1);

    this._yasuo.eStacksExpiresAt = performance.now() + e.stackDuration * 1000;
};

// Extracted from CharacterController: _yasuoFinishEDash
// 94차: 야스오 E 돌진 중 점멸(원작 "비블레이드" E-Q-점멸) - 돌진을 점멸 지점에서 끝내고, 예약된 회오리 Q(EQ)도 그 자리에서 나간다.
// 예전엔 다음 프레임에 돌진 경로로 되돌려져 점멸이 버려지고 EQ도 원래 도착 지점에서 나갔다. summoner_spells.js가 점멸 뒤 부른다.
CharacterController.prototype._yasuoOnFlash = function(from, to) {
  if (!this._yasuo || !this._yasuo.eDashStart || this.currentActionKey !== 'yasuoE') return;
  this._yasuo.eDashEnd = to.clone();
  this._yasuoFinishEDash();
};
CharacterController.prototype._yasuoFinishEDash = function() {
    if (!this._yasuo || !this._yasuo.eDashStart || this.currentActionKey !== 'yasuoE') return;

    this.root.position.copy(this._yasuo.eDashEnd);
    if (this._yasuo.eqPending) { const eq = this._yasuo.eqPending; this._yasuo.eqPending = null; this._yasuoResolveEQ(eq); }

    this._yasuoApplyEDashDamage(); // 대상에 닿을 때 이미 들어갔으면 아무것도 하지 않음(대상 이탈 등 대비 마지막 보장)

    this._yasuo.eDashStart = null;
    this._yasuo.eDashEnd = null;
    this._yasuo.eDashElapsed = 0;
    this._yasuo.eDashDuration = 0;
    this._yasuo.eDashTarget = null;
    this._yasuo.eDashTargetKey = null;
    this._yasuo.eDashDamageApplied = false;
    this._yasuo.eDashStacksAtStart = 0;

    if (this.currentActionKey === 'yasuoE') {
      this.currentActionKey = null;
      this.currentPhase = null;
      this.phaseCancelable = false;

      // 요청 7/8: E 종료 후 상태 복귀는 다른 모든 스킬 종료 지점과 동일하게
      // _resumeAfterAction()(대기 이동 pendingMove > 살아있는 타겟 재교전 >
      // 로코모션) 하나로 통일한다. E 시전 시작 시 this.targetPos를 이미
      // 비웠기 때문에(아래 _yasuoCastE 참고), 여기서 남아있는 stale
      // targetPos 때문에 의도치 않게 MOVE로 들어가는 일이 없다. E 도중에
      // 새로 이동 명령을 내렸다면 moveTo()가 이미 pendingMove에 저장해뒀고,
      // 그 경우에만 _resumeAfterAction()이 정상적으로 MOVE로 복귀시킨다.
      this._resumeAfterAction();
    }

};

// Extracted from CharacterController: _yasuoCastE
CharacterController.prototype._yasuoCastE = function(mouseWorldPoint, free=false) {
    if (isSilenced(this) || isCrowdControlled(this)) return;
    if (!this.currentTarget || this.currentTarget.hp<=0) return;

    const target = this.currentTarget;
    const e = this._champData().E;
    const lvl = this.skillLevels.E || 1;
    const key = this._yasuoTargetKey(target);
    const now = performance.now();

    // 원작 규칙: 같은 대상에게는 10/9/8/7/6초 동안 다시 쓸 수 없다. 27차: 예전엔 아무 안내 없이 무시돼 "클릭해도 안 나가는"
    // 것처럼 보였다 - 남은 시간을 알려 준다(대상 머리 위에도 표시 - status_indicator_system.js).
    const lockLeft = ((this._yasuo.eTargetCooldowns.get(key) || 0) - now) / 1000;
    if (lockLeft > 0) { if (typeof showSkillToast === 'function') showSkillToast(`E - 같은 대상은 ${lockLeft.toFixed(1)}초 뒤 다시 사용 가능`); return; }
    if (!isInRange(this, target, e.range)) return;
    if (!this._payCost('E', free)) return;

    const targetPos = getWorldPosition(target).clone();
    const dir = new THREE.Vector3().subVectors(targetPos, this.root.position).setY(0);
    if (dir.lengthSq() < 1e-8) return;
    dir.normalize();
    this.faceDirectionInstant(dir);

    const stacks = this._yasuo.eStacks;
    const mult = 1 + Math.min(4, stacks) * 0.25;
    const start = this.root.position.clone();
    // 버그 수정(원작 대조): 질풍검은 대상을 "관통해" 고정 거리(475)만큼 돌진한다.
    // 예전엔 대상 바로 앞에서 멈췄다. 돌진 속도는 750 + 이동 속도의 60%(LoL 단위).
    const dashLol = e.dashDistance || 475;
    const end = start.clone().addScaledVector(dir, lolRangeToWorld(dashLol));
    const map = (typeof window !== 'undefined' && window.HOWLING_ABYSS_MAP) || null;
    if (map && typeof map.clampPosition === 'function') map.clampPosition(end);
    end.y = start.y;
    const msWorld = typeof getFinalMoveSpeed === 'function' ? getFinalMoveSpeed(this.stats) : 0;
    const moveSpeedLol = msWorld > 0 ? worldDistanceToLol(msWorld) : CHAMPION_DATA.yasuo.stats.moveSpeed;
    const dashSec = dashLol / ((e.dashSpeedBase || 750) + (e.dashSpeedMsRatio || 0.6) * moveSpeedLol);

    // E is a continuous dash. Keep this state independent from the generic action
    // timer so Q/animation changes cannot freeze the physical movement.
    this._clearActionTimers();
    this._yasuoClearPostQMoveEntry();
    // 요청 8: E 시전 시점에 남아있던 예전 이동 명령(targetPos)을 명확히
    // 정리한다. E 돌진 중에는 updateMovement()가 아예 실행되지 않으므로
    // (state가 MOVE가 아님) 이 값이 저절로 소모되지 않고 그대로 남아있다가
    // E가 끝난 뒤 "새 이동 명령을 낸 적이 없는데" 갑자기 MOVE로 들어가는
    // 원인이 됐다. E 도중에 실제로 새 이동 명령을 내리면 moveTo()가
    // ACTIVE phase 분기에서 pendingMove에 저장하므로(별도 처리 불필요),
    // 여기서 targetPos를 비워도 정당한 새 이동 명령은 그대로 보존된다.
    this.targetPos = null;
    this.isChasing = false;
    this.currentActionKey = 'yasuoE';
    this.currentPhase = 'ACTIVE';
    this.phaseCancelable = false;
    this.setState(STATE.E_CAST);

    this._yasuo.eDashStart = start.clone();
    this._yasuo.eDashEnd = end.clone();
    this._yasuo.eDashElapsed = 0;
    this._yasuo.eDashDuration = Math.max(0.12, dashSec);
    this._yasuo.eDashTarget = target;
    this._yasuo.eDashTargetKey = key;
    this._yasuo.eDashDamageApplied = false;
    this._yasuo.eDashStacksAtStart = stacks;

    this.playFirstAvailable(['Spell3'], {
      loop: THREE.LoopOnce, fade: 0.03, clampWhenFinished: true
    });
    // 241차: 원작 돌진(잔상·바람)과 대상 표식 고리(같은 대상 재사용 대기 10~6초 동안, 레벨별 E_timer1~5)
    _yasuoLol(this, 'Yasuo_Base_E_Dash', 'unit', { stopAfter: this._yasuo.eDashDuration });
    // 243차: 원작 Yasuo_Base_Q3_Indicator_Ring(배율 38 = 반지름 약 215 - EQ 원형 범위). 돌진 중 Q를 쓸 수 있으면 조종하는 사람에게만 보인다.
    if (typeof controller !== 'undefined' && controller === this && typeof yasuoLolFx === 'function' && this.skillLevels && this.skillLevels.Q > 0 && !((this.cooldowns && this.cooldowns.Q) > this._yasuo.eDashDuration))
      yasuoLolFx(this, 'Yasuo_Base_Q3_Indicator_Ring', 'unit', { stopAfter: this._yasuo.eDashDuration });
    _yasuoLol(this, 'Yasuo_base_E_timer' + Math.max(1, Math.min(5, Number(lvl) || 1)), 'unit', { unit: target, stopAfter: this._yasuoLevelValue(e.targetCooldown, lvl) });

    // Independent completion timer: only finishes the dash state after the actual
    // dash duration. Q can overlay its animation without canceling this timer.
    const finishTimer = this._champTimeout(() => { this._yasuoFinishEDash(); }, (this._yasuo.eDashDuration + 0.08) * 1000);
    this._actionTimers.push(finishTimer);

    if (!free) this.cooldowns.E = abilityHasteCooldown(this, this._yasuoLevelValue(e.cooldown, lvl));

};

// Extracted from CharacterController: _yasuoCastR
CharacterController.prototype._yasuoCastR = function(free=false) {
    if (isSilenced(this) || isCrowdControlled(this)) return;

    const r = this._champData().R;
    const clip = this.findAnimation('Spell4');
    const dur = clip ? clip.duration : 1.2;
    const lvl = this.skillLevels.R || 1;
    const anchor = this._yasuoFindRTarget();
    if (!anchor) {
      if (window.yasuoSetRReady) window.yasuoSetRReady(false, null);
      return;
    }
    if (!this._payCost('R', free)) return;
    this._yasuoClearPostQMoveEntry();
    // E 돌진 중 R: 돌진을 먼저 마무리(피해/중첩 처리)한 뒤 R로 넘어간다 - 그러지 않으면 돌진 종료
    // 타이머가 R로 이동한 야스오를 돌진 끝 지점으로 다시 끌어당긴다.
    if (this.currentActionKey === 'yasuoE' && this._yasuo.eDashStart) this._yasuoFinishEDash();

    // Yasuo's R pulls in every airborne(KNOCKUP) enemy around him - not just the
    // anchor - and strikes them together. Stunned/rooted/suppressed-but-not-airborne
    // enemies are NOT valid R targets (요청 3).
    const targets = this._yasuoFindRTargets(anchor);
    if (!targets.length) return;

    const anchorPos = getWorldPosition(anchor).clone();
    const dir = new THREE.Vector3().subVectors(anchorPos, this.root.position).setY(0);
    if (dir.lengthSq() < 1e-8) dir.set(0,0,1);
    dir.normalize();
    this.faceDirectionInstant(dir);

    // Move Yasuo to the anchor first, then arrange every airborne target in
    // front of him. They remain individual units; only their positions are
    // repositioned for the R strike.
    const rStartPos = this.root.position.clone(); // 242차: R_dash 투사체 출발점(순간 이동 전 자리)
    const yasuoPos = anchorPos.clone();
    yasuoPos.y = this.root.position.y; // 27차: 대상의 공중 높이를 복사하지 않는다(예전엔 야스오도 그 높이에 떠 있었다)
    this.root.position.copy(yasuoPos);

    const front = dir.clone();
    const side = new THREE.Vector3(-front.z, 0, front.x);
    const center = yasuoPos.clone().addScaledVector(front, 0.85);

    targets.forEach((target, i) => {
      const row = Math.floor(i / 3);
      const col = (i % 3) - 1;
      const p = center.clone()
        .addScaledVector(front, row * 0.55)
        .addScaledVector(side, col * 0.65);

      // Hold every selected airborne target in the air for the whole R animation.
      p.y = getWorldPosition(target).y;
      // 버그 수정(요청 - "적이 한곳으로 안 모아짐"): 이 프로젝트의 더미/유닛
      // 오브젝트는 실제 표시 위치가 target.root가 아니라 target.mesh(Group)에
      // 있다(createDummyEnemy 참고 - root 필드 자체가 없음). 기존 코드는
      // target.root/target.position만 확인해서 둘 다 존재하지 않는 더미
      // 대상에게는 좌표 이동이 조용히 아무 효과도 내지 못했다. 이 파일의
      // 공용 getWorldPosition()과 동일한 우선순위(root 우선, 없으면 mesh)로
      // 맞춘다.
      if (target.root && target.root.position) target.root.position.copy(p);
      else if (target.mesh && target.mesh.position) target.mesh.position.copy(p);
      else if (target.position) target.position.copy(p);

      applyStatus(target, {
        id: 'yasuoRKnockup',
        type: 'KNOCKUP',
        // PC 위키: 주변 공중에 뜬 적 챔피언을 1초 동안 띄운다(예전엔 모션 길이+0.25초).
        duration: r.knockupDuration || 1,
        value: 1
      });
      // 버그 수정(요청 - "궁 맞는 적은 바닥으로 떨어지지 않고 야스오와 같은
      // 높이에 떠 있다가 끝날 때 쾅 떨어져야 함"): applyStatus()가 방금
      // 만든 기본 포물선(오르락내리락) 대신, R 전용으로 hold 플래그를 켜서
      // R 애니메이션이 끝날 때까지 높이를 고정한다(tickStatusEffects 참고).
      // 새 CC/높이 수치를 지어내지 않고 기존 airborneHeight 기본값을
      // 그대로 유지한 채 "고정 유지 여부"만 다르게 한다.
      if (target._yasuoAirborne) target._yasuoAirborne.hold = true;
    });

    // 241차: 원작 R - 순간 이동 잔상, 칼 빛(몸 덧칠), 대상마다 타격·착지
    // 242차: 원작 yasuo.bin - YasuoR_TeleportVFX_Mis·YasuoRKnockUpComboVFX의 mMissileEffectKey가 Yasuo_R_dash다.
    // 즉 R_dash는 몸에 붙는 것이 아니라 순간 이동 전 자리에서 대상마다 날아가는 투사체(FixedSpeedMovement 2000, 높이 100).
    for (const t of targets) {
      const tp = getWorldPosition(t); if (!tp) continue;
      const d = new THREE.Vector3(tp.x - rStartPos.x, 0, tp.z - rStartPos.z), len = d.length();
      if (len < 1e-4) continue;
      _yasuoLol(this, 'Yasuo_Base_R_dash', 'path', { position: rStartPos, dir: d.normalize(), length: len, speed: lolRangeToWorld(2000), height: 100 });
    }
    _yasuoLol(this, 'Yasuo_Base_R_SwordGlow', 'model', { stopAfter: dur });
    this.currentActionKey='yasuoR';
    this.currentPhase='ACTIVE';
    this.setState(STATE.R_CAST);

    this.runAction('yasuoR',STATE.R_CAST,{
      faceDir:dir,
      startupOverride:dur*0.1,
      recoveryOverride:dur*0.9,
      dataOverride:{
        clips:['Spell4'],
        startup:dur*0.1,
        recovery:dur*0.9,
        cancelToMove:false,
        cancelToSpell:false,
        cancelable:false,
        dmg:0
      },
      onFire:()=>{
        // 버그 수정: 계수는 "추가" 공격력 150%다(예전엔 총 공격력에 곱함).
        const raw=this._yasuoLevelValue(r.damageByLevel,lvl)+r.bonusAdRatio*this._getBonusAD();

        // Every airborne target in range receives the R strike.
        targets.forEach(target=>{
          if (!target || target.hp<=0) return;
          // 버그 수정(요청 19): R 자체 피해에는 방어력 무시를 적용하지 않는다.
          // 추가 방어력 60% 무시는 R "사용 완료 후" 15초 동안 치명타
          // 공격(Q/평타 - _yasuoApplyQHit / 평타 onFire)에만 적용되며,
          // rArmorBuffUntil은 이 onFire 콜백 아래에서 지금부터 15초로
          // 설정된다. R 명중 판정 시점엔 아직 그 버프가 시작되지 않았고,
          // R 스스로도 그 버프 대상이 아니므로 여기서는 항상 0이다.
          applyDamage(target, { isUltimate: true,
            rawDamage:raw,
            damageType:DAMAGE_TYPE.PHYSICAL,
            isCritical:false,
            critMultiplier:1,
            bonusArmorIgnorePercent:0,
            source:this
          });
        });

        this._yasuo.flow=100;
        this._yasuo.qStacks=0;
        if(window.yasuoSetQStacks) window.yasuoSetQStacks(0);
        this._yasuo.qStackExpiresAt=0;
        this._yasuo.rArmorBuffUntil=performance.now()+r.buffDuration*1000;
        this._yasuo.rTarget=anchor;

        if (_yasuoLol(this, 'Yasuo_base_R_slash_cas', 'fixed', { position: this.root.position.clone(), dir })) {
          targets.forEach((t) => { if (t && t.hp > 0) _yasuoLol(this, 'Yasuo_Base_R_impact_tar', 'unit', { unit: t }); });
          this._champTimeout(() => targets.forEach((t) => { const tp = t && getWorldPosition(t); if (tp) _yasuoLol(this, 'Yasuo_Base_R_land_tar', 'fixed', { position: tp.clone().setY(this.root.position.y), dir }); }), Math.max(0.1, dur * 0.9) * 1000);
        } else vfx.spawn('r', center.clone());
      }
    });

    if(!free) this.cooldowns.R=abilityHasteCooldown(this, this._yasuoLevelValue(r.cooldown,lvl));

};

// R 활성 조건/기준 대상: 사거리(1400) 안의 "공중에 뜬 적 챔피언". 버그 수정: 예전엔
// 미니언 등 모든 유닛을 받았다(원작 R은 챔피언 전용).
CharacterController.prototype._yasuoRCandidates = function() {
    const range = this._champData().R.range;
    return (findEnemiesInRadius(this.root.position, range) || []).map(h => h.unit)
      .filter(t => t && t.hp > 0 && t.isChampion && hasStatus(t, 'KNOCKUP'));
};
CharacterController.prototype._yasuoFindRTarget = function() {
    const eligible = this._yasuoRCandidates();
    if (this.currentTarget && this.currentTarget.hp > 0 && eligible.includes(this.currentTarget)) return this.currentTarget;
    eligible.sort((a,b) =>
      this.root.position.distanceToSquared(getWorldPosition(a)) -
      this.root.position.distanceToSquared(getWorldPosition(b))
    );
    return eligible[0] || null;
};

// 함께 맞는 대상: 기준 대상 주변 targetRadius(400) 안의 공중에 뜬 적 챔피언.
// 버그 수정: 예전엔 "야스오 주변 1400 안"의 공중에 뜬 모든 유닛을 끌어모았다.
CharacterController.prototype._yasuoFindRTargets = function(anchor) {
    const r = this._champData().R;
    const eligible = this._yasuoRCandidates();
    if (!anchor) return eligible;
    const center = getWorldPosition(anchor);
    const radius = lolRangeToWorld(r.targetRadius || 400);
    return eligible.filter(t => t === anchor || isInCircle(t, center, radius));
};

// Extracted from CharacterController: _yasuoTick
CharacterController.prototype._yasuoTick = function(dt) {
    // 버그 수정(요네 등 CHAMPION_DATA에 없는/다른 챔피언일 때 매 프레임 크래시):
    // 이 함수는 원래 챔피언과 무관하게 항상 호출되고 있었는데(this._yasuo는
    // 생성자에서 모든 챔피언에 공통으로 만들어지므로 위의 !this._yasuo 가드가
    // 사실상 항상 통과해버림), 내부에서 this._champData().passive를 그대로
    // 참조하는 부분들이 있어 "현재 챔피언이 야스오가 아니거나 CHAMPION_DATA에
    // 없는 챔피언"일 때 _champData()가 null을 반환하며 매 프레임
    // TypeError를 던졌다(요청 로그: Cannot read properties of undefined
    // (reading 'passive') - requestAnimationFrame 루프에서 매 프레임 발생해
    // 극심한 렉으로 이어짐). 이제 명시적으로 championId==='yasuo'일 때만
    // 본문을 실행한다.
    if (this.championId !== 'yasuo' || !this._yasuo) return;
    if (typeof yasuoLolVfxUpdate === 'function') yasuoLolVfxUpdate(this); // 241차: 원작 형식 이펙트(애니메이션 이벤트·Q3 준비·기류)
    // E 질풍검 돌진: Spell3 재생과 동시에 실제 월드 좌표를 연속 보간한다.
    if (this._yasuo.eDashStart && this._yasuo.eDashEnd && this._yasuo.eDashDuration > 0) {
      this._yasuo.eDashElapsed = Math.min(
        this._yasuo.eDashDuration,
        this._yasuo.eDashElapsed + Math.max(0, dt)
      );
      // 241차: 원작 돌진은 등속(속도 750 + 이동 속도 60%)이다. 예전 smoothstep은 처음·끝이 느리고 가운데가 빨랐다.
      const t = this._yasuo.eDashElapsed / this._yasuo.eDashDuration;
      this.root.position.lerpVectors(this._yasuo.eDashStart, this._yasuo.eDashEnd, t);
      // 대상 위치를 지나는 순간(돌진 방향 투영 거리 기준) 피해를 준다.
      const tg = this._yasuo.eDashTarget;
      if (!this._yasuo.eDashDamageApplied && tg && tg.hp > 0) {
        const tp = getWorldPosition(tg);
        if (tp) {
          const dir = new THREE.Vector3().subVectors(this._yasuo.eDashEnd, this._yasuo.eDashStart).setY(0);
          const len = dir.length();
          if (len > 1e-6) {
            dir.multiplyScalar(1 / len);
            const along = new THREE.Vector3(tp.x - this._yasuo.eDashStart.x, 0, tp.z - this._yasuo.eDashStart.z).dot(dir);
            const covered = new THREE.Vector3(this.root.position.x - this._yasuo.eDashStart.x, 0, this.root.position.z - this._yasuo.eDashStart.z).dot(dir);
            if (covered >= along - getCollisionRadius(tg)) this._yasuoApplyEDashDamage();
          }
        }
      }
      if (this._yasuo.eDashElapsed >= this._yasuo.eDashDuration) {
        this._yasuoFinishEDash();
      }
    }
    this._yasuoTickQ3Tornado(dt);
    this._yasuoQStackTick(); this._yasuoEStackTick(); this._yasuoGainFlowFromMovement(dt);
    if(this._yasuo.windwall && performance.now()>=this._yasuo.windwall.expiresAt)this._yasuo.windwall=null;
    // 결의 보호막(1초) 만료는 보호막 인스턴스 모델(tickShields)이 처리한다.

};

// Extracted from CharacterController: _yasuoOnTakeDamage
// 결의: 기류가 가득 찬 상태에서 "챔피언/몬스터"에게 피해를 받으면 1초 보호막.
// 버그 수정: 예전엔 출처를 가리지 않았고(포탑/미니언 포함) 보호막이 사라지지 않았다.
CharacterController.prototype._yasuoOnTakeDamage = function(source) {
    if (this._yasuo.flow < 100) return;
    if (!source || !(source.isChampion || source.isMonster || source.championId)) return; // 31차: 출처를 모르는 피해(예전 미니언 공격 등)로는 발동하지 않는다
    const amt = this._yasuoShieldAmount() * getShieldReceivedMultiplier(this);
    addShield(this, 'yasuoPassive', amt, this._champData().passive.shieldDurationSec || 1);
    _yasuoLol(this, 'Yasuo_Base_Passive_Burst', 'unit');
    this._yasuo.flow = 0;
    updateBars(this);
};

// EQ 판정(돌진 종료 시점): 야스오 주변 원형(circleRadius). 3중첩이면 원 안 전원 공중에 뜸.
CharacterController.prototype._yasuoResolveEQ = function(eq) {
    const q = this._champData().Q;
    const unique = this._yasuoFindQTargets(eq.dir, q.range, q.circleRadius);
    // 27차: EQ 원형 베기 범위를 잠깐 보여 준다(예전엔 표시가 없어 EQ가 됐는지 알기 어려웠다).
    const lolEq = _yasuoLol(this, eq.tornado ? 'Yasuo_Base_EQ3_cas' : 'Yasuo_Base_EQ_cas', 'fixed', { position: this.root.position.clone(), dir: eq.dir }); // 241차: 원작 원형 베기(EQ3는 회오리)
    if (!lolEq && typeof vfx.groundShockwave === 'function') vfx.groundShockwave(this.root.position, lolRangeToWorld(q.circleRadius), eq.tornado ? 0xc8f2ff : 0x8fe3ff, 0.35);
    this._yasuoQHitConsumed = false;
    this._yasuoQCritRoll = Math.random() < (this.stats.critChance || 0);
    for (const t of unique) this._yasuoApplyQHit(t, { tornado: eq.tornado, circle: true });
    this._yasuoQCritRoll = null;
    if (unique.length) {
      this._yasuo.qStacks = eq.tornado ? 0 : Math.min(2, eq.stackBefore + 1);
      this._yasuo.qStackExpiresAt = performance.now() + q.stackDuration * 1000;
    } else if (eq.tornado) this._yasuo.qStacks = 0;
    if (typeof window !== 'undefined' && window.yasuoSetQStacks) window.yasuoSetQStacks(this._yasuo.qStacks);
    if (eq.tornado && !lolEq) vfx.spawn('q', this.root.position.clone(), eq.dir, { tornado: true, size: 1.25 });
};

// Extracted from CharacterController: _yasuoPlayPostQMoveEntry
CharacterController.prototype._yasuoPlayPostQMoveEntry = function() {
    if (this.championId !== 'yasuo' || !this._yasuo?.qMoveEntryPending) return false;
    if (!this.targetPos) return false;
    const clip = this.findAnimation('Run1_IN_Raw');
    if (!clip) { this._yasuo.qMoveEntryPending = false; return false; }
    this._yasuo.qMoveEntryPending = false;
    this._beginTransientMoveClip('Run1_IN_Raw');
    this.crossFadeTo(['Run1_IN_Raw'], { loop: THREE.LoopOnce, fade: 0.08, clampWhenFinished: true });
    const t = this._champTimeout(() => {
      this._endTransientMoveClip('Run1_IN_Raw');
      if (this.state === STATE.MOVE && this.targetPos) this.playFirstAvailable(['Run1_Raw'], { loop: THREE.LoopRepeat, fade: 0.08 });
    }, Math.max(0, clip.duration - 0.02) * 1000);
    this._actionTimers.push(t);
    return true;

};


// 27차: 이 대상에게 지금 질풍검을 쓸 수 있는가(같은 대상 재사용 대기) - 다가가서 시전·조준 표시에서 쓴다.
CharacterController.prototype._yasuoETargetLockLeft = function(target) {
  if (!this._yasuo || !target) return 0;
  return Math.max(0, ((this._yasuo.eTargetCooldowns.get(this._yasuoTargetKey(target)) || 0) - performance.now()) / 1000);
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.yasuo = {
  // R 이후 15초: "치명타" 공격만 추가 방어력 일부 무시(예전엔 치명타가 아니어도 적용).
  adjustAttackResult(c, result, willCrit) {
    if (willCrit && c._yasuo.rArmorBuffUntil > performance.now()) result.bonusArmorIgnorePercent = c._champData().R.armorIgnoreBonusPercent;
  },
  // 241차: 원작 평타 적중(치명타는 BA_Crit_hit)
  // 242차: 원작 yasuo.bin - YasuoBasicAttack/2/3/4의 mHitEffectKey가 BA_hit_tar_01~04, YasuoCritAttack/2/3/4가 BA_Crit_hit_01~04다.
  // 즉 적중 이펙트 번호는 실제로 휘두른 평타 동작(Attack1~4) 번호를 따른다(치명타도 같은 순서 - CRIT_PRESERVES_SEQUENCE).
  onAttackSwingStart(c, { key }) { const m = /^attack([1-4])$/.exec(key || ''); c._yasuoLolBaN = m ? +m[1] : 1; },
  onHit(c, target, ctx) {
    const n = c._yasuoLolBaN || 1;
    _yasuoLol(c, ctx && ctx.isCritical ? 'Yasuo_Base_BA_Crit_hit_0' + n : 'Yasuo_base_BA_hit_tar_0' + n, 'unit', { unit: target });
  },
};

// 196차: 캐릭터 본체(character_controller.js) 안의 야스오 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.yasuo = {
  setupAfterStats(c) {
    c._yasuo.lastMovePosition = c.root.position.clone(); c.mp = 0;
    c._applyPassiveCritDamage();
  },
  setupFinal(c) { c.mp = 0; }, // 기력(이동 누적 보호막)은 0에서 시작
  adjustCrit(c) { c._applyIntentCrit(); },
  // 기본 이동은 항상 Run1_Raw. Q 직후의 Run1_IN_Raw는 _yasuoPlayPostQMoveEntry()가 한 번 재생하는 동안만 임시 클립으로
  // 등록되므로 일반 이동 로직이 IN 모션을 반복하지 않는다.
  moveClips(c) {
    return (c._locoHaste && typeof c._hasteMoveClipName === 'function' && c._hasteMoveClipName()) ? [c._hasteMoveClipName(), 'Run1_Raw'] : ['Run1_Raw'];
  },
  update(c, dt) { c._yasuoTick(dt); },
  // 197차: 사망·피격·귀환 처리(controller_lifecycle.js)에서 옮겨 왔다.
  recallInterruptIdleClips() { return ['Idle1_Raw']; }, // 귀환 중 맞아서 대기로 돌아갈 때
  // 버그 수정(치명적 - 평타 시 멈춤, 예전): 이 호출은 원래 _onBasicAttackHit()(자신이 적을 때렸을 때)에 없는 actualHpLoss를
  // 참조하는 채로 잘못 들어가 있어, 평타를 맞힐 때마다 ReferenceError로 야스오가 그 자리에서 멈췄다. 패시브(낭인의 길 -
  // 기류 최대치에서 피격 시 보호막)는 "피해를 입었을 때"라 실제로 피해를 받는 지점(takeDamage)에서 부른다.
  onTakeDamage(c, actualHpLoss, source) { if (actualHpLoss > 0) c._yasuoOnTakeDamage(source); },
  // 행동이 끝나 이동·대기로 돌아갈 때: Q 직후 이동이면 Run1_IN_Raw를 한 번, 아니면 Run1_Raw / Idle1_Raw(없으면 공용 동작).
  playLocomotion(c, moving) {
    if (moving) {
      if (c._yasuoPlayPostQMoveEntry()) return true;
      if (!c.findAnimation('Run1_Raw')) return false;
      c.playFirstAvailable(['Run1_Raw'], { loop: THREE.LoopRepeat, fade: 0.12 });
      return true;
    }
    if (!c.findAnimation('Idle1_Raw')) return false;
    c.playFirstAvailable(['Idle1_Raw'], { loop: THREE.LoopRepeat, fade: 0.2 });
    return true;
  },
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
CHAMPION_ACTION_DATA_HOOKS.yasuo = {
  attackClips(resolver) { return ['Attack1', 'Attack2', 'Attack3', 'Attack4'].filter((n) => resolver.clipByName(n)); },
  // 정지 모션은 사용자가 지정한 Idle1_Raw(요청 9: Idle1_IN_Raw는 절대 일반 Idle로 쓰지 않는다).
  adjust(data, resolver) { if (resolver.clipByName('Idle1_Raw')) data.idle = { clips: ['Idle1_Raw'] }; },
};
