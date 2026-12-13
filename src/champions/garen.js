// Extracted from CharacterController: _garenPassiveTick
CharacterController.prototype._garenPassiveTick = function(dt) { 
    const cd = this._champData();
    if (!cd || this.championId !== 'garen' || this.state === STATE.DEAD) return;
    const p = cd.passive;
    const now = performance.now();
    // 버그 수정(멀티플레이 대비): 지금까지 "피해를 입은 시점"만 확인했다 -
    // 패시브 설명이 명시하는 "적 스킬에 맞지 않으면"(피해가 0이어도 CC 등
    // 적대적 스킬에 맞으면 리셋)은 lastEnemySkillHitAt 필드가 있었음에도
    // 실제로는 아무도 갱신하지 않아 죽은 필드였다. 이제 applyStatus()에서
    // CC 계열 효과가 걸릴 때마다 이 필드를 갱신하므로(위 CC_TYPES 처리부
    // 참고), 두 시점 중 더 최근 것을 기준으로 무피해 타이머를 판정한다.
    const lastInterrupt = Math.max(this.passiveState.lastDamageTakenAt || 0, this.passiveState.lastEnemySkillHitAt || 0);
    const sinceHit = (now - lastInterrupt) / 1000;
    if (sinceHit < p.noDamageWindow) { this.passiveState._nextHealAt = null; return; }
    if (this.hp <= 0 || this.hp >= this.maxHp) return;
    if (!this.passiveState._nextHealAt) this.passiveState._nextHealAt = now + p.tickInterval * 1000;
    if (now >= this.passiveState._nextHealAt) {
      const pct = skillVal(p.healPercentByLevel, this.champLevel) / 100;
      // 공용 회복 배율(정령의형상 증폭 + 그리버스 감소).
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * pct * getHealReceivedMultiplier(this));
      updateBars(this);
      this.passiveState._nextHealAt = now + p.tickInterval * 1000;
    }
  
};

// Extracted from CharacterController: _garenQOnCast
CharacterController.prototype._garenQOnCast = function() { 
    const cd = this._champData(); if (!cd) return;
    const q = cd.Q;
    const lvl = Math.max(1, this.skillLevels.Q || 1);
    const dur = skillVal(q.moveSpeedDurationByLevel, lvl);
    this.statusEffects = this.statusEffects.filter((e) => e.type !== 'SLOW'); // 둔화 제거
    applyStatus(this, { id: 'garenQ_ms', type: 'MS_BUFF', duration: dur, value: q.moveSpeedBonusPercent / 100 });
  
};

// Extracted from CharacterController: _garenQOnHit
CharacterController.prototype._garenQOnHit = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const q = cd.Q;
    const lvl = Math.max(1, this.skillLevels.Q || 1);
    const dmg = skillVal(q.damageByLevel, lvl) + q.adRatio * this.stats.attackDamage;
    // 91차: 강화 평타의 추가 피해 - 평타 피해로 분류(스킬 증폭·운명의 재 제외, 흡혈 적용), 같은 공격의 적중 효과는 두 번 세지 않음.
    applyDamage(target, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
    applyStatus(target, { id: 'garenQ_silence', type: 'SILENCE', duration: q.silenceDuration, value: 1 });
    if (typeof this._garenFxPlay === 'function') { this._garenFxPlay('qHit', getWorldPosition(target).clone()); this._garenFxPlay('qLand'); } // 115차
  
};

// Extracted from CharacterController: _garenWOnCast
CharacterController.prototype._garenWOnCast = function() { 
    const cd = this._champData(); if (!cd) return;
    const w = cd.W;
    const lvl = Math.max(1, this.skillLevels.W || 1);
    applyStatus(this, { id: 'garenW_dr', type: 'DAMAGE_REDUCTION', duration: w.reductionDuration, value: skillVal(w.damageReductionPercentByLevel, lvl) / 100 });
    // 버그 수정(원작 대조): 보호막 계수는 "추가 체력"의 18%다. 예전엔 최대
    // 체력 전체(기본 체력 포함)를 곱해 아이템이 없어도 보호막이 크게 부풀었다.
    const shieldAmt = (skillVal(w.shieldBaseByLevel, lvl) + this._garenBonusHp() * (w.shieldBonusHpPercent / 100)) * getShieldReceivedMultiplier(this);
    // 같은 0.75초 동안 강인함 60%(공용 TENACITY 상태 - applyStatus가 CC 지속시간 계산에 반영).
    if (w.tenacityPercent) applyStatus(this, { id: 'garenW_tenacity', type: 'TENACITY', duration: w.tenacityDuration, value: w.tenacityPercent / 100 });
    // 보호막 인스턴스(0.75초): 다른 보호막과 합산, 같은 W 재시전은 교체.
    addShield(this, 'garenW', shieldAmt, w.shieldDuration);
  
};

// 추가 체력 = 현재 최대 체력 - 현재 레벨의 기본 최대 체력(아이템/버프로 늘어난 몫).
CharacterController.prototype._garenBonusHp = function() {
    const base = typeof computeChampionStats === 'function' ? computeChampionStats('garen', this.champLevel) : null;
    return Math.max(0, (this.maxHp || 0) - (base ? base.maxHp : (this.maxHp || 0)));
};

// W(용기) 패시브: 가렌이 유닛을 처치할 때마다 방어력/마법 저항력이 영구히 오른다.
// 예전엔 R(데마시아의 정의)로 처치했을 때만 불렸다 - 원작은 평타/Q/E/R 무엇으로든
// 미니언/몬스터/챔피언을 처치하면 쌓인다. 이제 공용 처치 지점(applyDamage의 처형
// 판정, killMinion)에서 호출한다.
CharacterController.prototype._garenOnTakedown = function() { 
    const cd = this._champData(); if (!cd || this.championId !== 'garen') return;
    const w = cd.W;
    // 상한(30)은 "용기 스택"에만 건다 - bonusArmor/bonusMr는 다른 효과(모데카이저 R
    // 훔친 스탯 등)와 공유하는 필드라, 거기에 바로 min(30)을 걸면 다른 출처 몫까지 잘린다.
    const prev = this._garenCourageStacks || 0;
    const next = Math.min(w.onTakedownCap, prev + w.onTakedownArmor);
    const gain = next - prev;
    if (gain <= 0) return;
    this._garenCourageStacks = next;
    this.bonusArmor = (this.bonusArmor || 0) + gain;
    this.bonusMr = (this.bonusMr || 0) + gain * (w.onTakedownMr / w.onTakedownArmor);
    this.recomputeStats();
  
};

// Extracted from CharacterController: _garenROnHit
CharacterController.prototype._garenROnHit = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const r = cd.R;
    const lvl = Math.max(1, this.skillLevels.R || 1);
    const base = skillVal(r.baseDamageByLevel, lvl);
    const missingPct = skillVal(r.missingHpPercentByLevel, lvl) / 100;
    const missingHp = Math.max(0, (target.maxHp || 0) - (target.hp || 0));
    const dmg = base + missingHp * missingPct;
    if (typeof this._garenFxPlay === 'function') this._garenFxPlay('rImpact', getWorldPosition(target).clone()); // 115차: 하늘에서 꽂히는 금빛 검
    // W 패시브 처치 스택은 applyDamage()의 공용 처치 판정에서 쌓인다(여기서 따로 부르면 이중 적립).
    applyDamage(target, { isUltimate: true, rawDamage: dmg, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1 });
  
};

// E(심판) 회전 중 R(데마시아의 정의): 회전 상태(eChannel)는 그대로 두고, 시전 시간(0.435초) 뒤
// 고정 대상에게 피해를 준다. 사거리/대상/비용 검사는 일반 R과 같다.
CharacterController.prototype._garenCastRDuringE = function() {
    const cd = this._champData(); if (!cd) return;
    const target = this.currentTarget;
    if (!target || target.hp <= 0) { debugSkillMiss('R', 'no currentTarget selected'); return; }
    if (isSilenced(this)) return;
    if (!isInRange(this, target, cd.R.range)) { debugSkillMiss('R', `out of range (R range ${cd.R.range})`); return; }
    if (!this._payCost('R', false)) return;
    const timing = (typeof SKILL_TIMING_DATABASE !== 'undefined' && SKILL_TIMING_DATABASE.garen && SKILL_TIMING_DATABASE.garen.R) || null;
    const delay = (timing && timing.eventTime) || cd.R.castTime || 0.435;
    if (typeof this._garenFxPlay === 'function') this._garenFxPlay('rCast'); // 115차
    const t = this._champTimeout(() => {
      if (this.championId !== 'garen' || !target || target.hp <= 0) return;
      this._garenROnHit(target);
      debugSkillHit('Garen R (회전 중)', target);
    }, delay * 1000);
    void t; // 회전이 끝나거나 다른 행동을 해도 이미 시전한 R은 취소되지 않는다
};

// 191차: W(용기) 시전 - 예전엔 공용 _castW 안의 가렌 분기였다(controller_casting.js CHAMPION_SLOT_CASTS.W에서 부른다).
// 독립 Timed Buff: E 회전·평타·이동 등 무엇을 하고 있든 행동 상태와 재생 중인 클립을 바꾸지 않고 효과만 즉시 적용한다.
// W 자체 애니메이션은 없으므로 runAction()을 부르지 않는다.
CharacterController.prototype._garenCastW = function(free = false) {
    if (isSilenced(this)) return;
    if (!this._payCost('W', free)) return;
    this._garenWOnCast();
    if (typeof this._garenFxPlay === 'function') this._garenFxPlay('wCast'); else vfx.spawn('w', this.root.position.clone()); // 115차: 원작 금빛 빛기둥·발밑 빛
};

// 191차: E(심판) 회전 타격 한 번 - 예전엔 공용 updateEChannel 안의 가렌 분기였다.
CharacterController.prototype._garenETick = function(eData) {
    // 버그 수정(논타겟 스킬 Hit Detection, 원래 있던 TODO): 매 틱마다
    // this.currentTarget 하나만 보지 않고, 실제로 지금 이 순간
    // this.root.position을 중심으로 한 반경(E.range) 안에 있는 모든
    // 적을 다시 찾아서(findEnemiesInRadius) 각각에게 DamageSystem을
    // 부른다 - "가장 가까운 적"만 25% 추가 피해를 받는다.
    const hits = findEnemiesInRadius(this.root.position, eData.range);
    if (hits.length) {
      let nearest = hits[0];
      for (const h of hits) if (h.distance < nearest.distance) nearest = h;
      const lvl = Math.max(1, this.skillLevels.E || 1);
      for (const h of hits) {
        let dmg = skillVal(eData.perHitDamageByLevel, lvl) + skillVal(eData.adRatioByLevel, lvl) * this.stats.attackDamage;
        if (h.unit === nearest.unit) dmg *= 1 + eData.nearestBonusPercent / 100;
        // PC 위키: 미니언·몬스터에게는 75% 피해(예전엔 챔피언과 같은 피해).
        if (!h.unit.isChampion) dmg *= (eData.nonChampionDamagePercent ?? 75) / 100;
        const willCrit = Math.random() < this.stats.critChance;
        // 치명타(PC 위키): 회전당 피해 130%, 무한의 대검 등 추가 치명타 피해는 30% 효율로만
        // 반영. 예전엔 무한의 대검 보너스가 100% 그대로 더해졌다.
        if (willCrit) dmg *= eData.critMultiplier + 0.3 * (this.itemBonusCritDamagePercent || 0);
        applyDamage(h.unit, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, isAbility: true });
        if (typeof this._garenFxPlay === 'function') this._garenFxPlay('eHit', getWorldPosition(h.unit).clone()); // 115차
        // 버그 수정(원작 대조): 예전엔 전체 회전 횟수(_eHitsDone)가 6을 넘으면
        // 그 뒤로 범위에 "처음 들어온" 적에게까지 즉시 방어력 감소가 걸렸고,
        // 미니언에도 걸렸다. 원작은 "적 챔피언이 6번 맞으면" 25% 감소(6초),
        // 7번째 적중과 그 뒤 6타마다 지속시간 갱신이다.
        if (!this._eHitsPerTarget) this._eHitsPerTarget = new Map();
        const n = (this._eHitsPerTarget.get(h.unit) || 0) + 1;
        this._eHitsPerTarget.set(h.unit, n);
        const need = eData.armorShredHitsNeeded;
        const shredNow = n === need || (n > need && (n - need - 1) % need === 0);
        if (h.unit.isChampion && shredNow) {
          applyStatus(h.unit, { id: 'garenE_shred', type: 'ARMOR_SHRED', duration: eData.armorShredDuration, value: eData.armorShredPercent / 100 });
          if (typeof this._garenFxPlay === 'function') this._garenFxPlay('eShred', h.unit); // 115차: 방패 깨짐 표식
        }
      }
      debugSkillHit('Garen E tick', nearest.unit, { hitCount: hits.length, tick: this._eHitsDone });
    } else {
      debugSkillMiss('Garen E tick', 'no target in range');
    }
};

// 191차: 공용 Q/E/R 흐름 안의 가렌 동작(controller_casting.js CHAMPION_SKILL_HOOKS 설명 참고).
CHAMPION_SKILL_HOOKS.garen = {
  // Q(결단): 이동 속도·둔화 제거, 원작 이펙트. 강화 평타 유효 시간은 원작 4.5초(CHAMPION_DATA.garen.Q.enhancedWindow).
  empowerQCast(c) {
    c._garenQOnCast();
    if (typeof c._garenFxPlay === 'function') { c._garenFxPlay('qCast'); c._garenFxPlay('qSword'); } // 115차: 원작 이펙트
  },
  empowerQUsesDataWindow: true,
  // 평타 도중 Q를 누르면 평타가 먼저 끊겨(스킬이 평타보다 우선) 상태가 ATTACK인 채로 멈춰 강화 평타가 나가지 않았다 - 대상이 살아 있으면 바로 재교전.
  empowerQResumeIfIdle: true,
  // E(심판) 회전 시작: 회전 고리 이펙트, 원작대로 회전 중에는 유닛을 통과해 이동(유령화).
  eChannelStart(c) {
    if (typeof c._garenFxPlay === 'function') c._garenFxPlay('eSpin'); // 115차: 회전 고리
    applyStatus(c, { id: 'garenE_ghost', type: 'GHOST', duration: c._eChannelDuration, value: 1 });
  },
  eChannelTick(c, eData) { c._garenETick(eData); },
  eChannelEnd(c) { if (typeof clearStatus === 'function') clearStatus(c, 'garenE_ghost'); }, // 193차: 예전엔 공용 _endEChannel 안에 있었다
  // R(데마시아의 정의): PC 위키(Template:Data Garen/Demacian Justice) - 시전 시작 시 대상을 1초 동안 드러낸다(True Sight).
  rCastStart(c, target) {
    if (target && typeof visionSystem !== 'undefined' && visionSystem.revealUnit) visionSystem.revealUnit(target, 1, c.team);
    if (typeof c._garenFxPlay === 'function') c._garenFxPlay('rCast'); // 115차: 손 금빛 섬광
  },
  ownVfx: (c, slot) => slot === 'R', // 115차: 하늘에서 꽂히는 검은 _garenROnHit의 원작 이펙트
  rOnHit(c, target) { c._garenROnHit(target); debugSkillHit('Garen R', target); },
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.garen = {
  // Q(결정타) 강화 평타: 적중 효과, 소모는 실제 적중 때. 구조물에도 추가 피해(PC 위키).
  onHit(c, target, ctx) { if (ctx.overrideId === 'Q') { c._garenQOnHit(target); c._consumeAttackOverrideOnConfirmedHit('Q'); } },
  deferOverrideConsume: ['Q'],
  structureOverrideBonus(c, overrideId, cd) {
    if (overrideId !== 'Q') return null;
    const q = cd.Q, lvl = Math.max(1, c.skillLevels.Q || 1);
    return skillVal(q.damageByLevel, lvl) + q.adRatio * c.stats.attackDamage;
  },
};

// 196차: 캐릭터 본체(character_controller.js) 안의 가렌 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.garen = {
  update(c, dt) { c._garenPassiveTick(dt); if (typeof garenLolVfxUpdate === 'function') garenLolVfxUpdate(c); }, // 197차: R 원작 이펙트 데이터 미리 읽기
};
