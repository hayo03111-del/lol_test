// Extracted from CharacterController: _dariusApplyBleed
CharacterController.prototype._dariusApplyBleed = function(target) { 
    const cd = this._champData();
    if (!cd || this.championId !== 'darius' || !target || target.hp <= 0) return;
    const p = cd.passive;
    const lvl = this.champLevel;
    const now = performance.now();
    const rec = this._dariusLiveStacks(target) > 0 ? this._darius.stacksOnTarget.get(target) : { stacks: 0 };
    // 녹서스의 힘 지속 중에는 출혈이 "즉시 최대 중첩"으로 걸린다(원작 패시브 설명).
    const mighty = (this._darius.empoweredUntil || 0) > now;
    rec.stacks = mighty ? p.maxStacks : Math.min(p.maxStacks, rec.stacks + 1);
    // 중첩은 출혈 지속시간(5초)이 끝나면 함께 사라진다 - 예전엔 Map에 영원히 남아
    // 10초 뒤 다시 때려도 이전 중첩에서 이어 쌓였고(곧바로 녹서스의 힘), R도
    // 이미 끝난 출혈 중첩만큼 추가 피해를 줬다.
    rec.expiresAt = now + p.dotDuration * 1000;
    this._darius.stacksOnTarget.set(target, rec);
    if (typeof this._dariusEnsureBleedMark === 'function') this._dariusEnsureBleedMark(target); // 114차: 원작 중첩 표시(핏방울·5중첩 문장)
    const oneStack = p.oneStackBase + p.oneStackGrowth * (lvl - 1) + p.oneStackBonusAdRatio * this._getBonusAD();
    const maxStackTotal = p.maxStackBase + p.maxStackGrowth * (lvl - 1) + p.maxStackBonusAdRatio * this._getBonusAD();
    const t = (rec.stacks - 1) / (p.maxStacks - 1 || 1);
    const perStackTotal = oneStack + (maxStackTotal - oneStack) * t;
    const monsterMult = target.isMonster ? p.monsterMultiplier : 1;
    applyStatus(target, {
      id: 'dariusBleed', type: 'DOT', duration: p.dotDuration, tickInterval: p.dotTickInterval,
      totalDamage: perStackTotal * monsterMult, damageType: DAMAGE_TYPE.PHYSICAL,
    });
    if (rec.stacks >= p.maxStacks && !mighty) this._dariusEmpower();
  
};

// 대상에게 "지금 살아 있는" 출혈 중첩 수(만료됐으면 0으로 정리).
CharacterController.prototype._dariusLiveStacks = function(target) {
    const rec = this._darius && this._darius.stacksOnTarget.get(target);
    if (!rec) return 0;
    if (rec.expiresAt && rec.expiresAt <= performance.now()) { this._darius.stacksOnTarget.delete(target); return 0; }
    return rec.stacks || 0;
};

// 패시브 성격의 매 프레임 갱신: E(포획) 패시브 방어구 관통은 E를 한 번이라도
// "시전해야" 켜지는 게 아니라 E를 배운 순간부터 항상 적용된다. 예전엔 E 시전
// 시점에만 armorPenPercent를 넣어서 E를 쓰기 전까지 관통이 0이었다.
CharacterController.prototype._dariusPassiveTick = function() {
    if (this.championId !== 'darius') return;
    const cd = this._champData(); if (!cd) return;
    const lvl = this.skillLevels ? (this.skillLevels.E || 0) : 0;
    this.armorPenPercent = lvl >= 1 ? skillVal(cd.E.armorPenPercentByLevel, lvl) / 100 : 0;
};

// Extracted from CharacterController: _dariusEmpower
CharacterController.prototype._dariusEmpower = function() { 
    const cd = this._champData(); const p = cd.passive;
    const amt = skillVal(p.empoweredAdByLevel, this.champLevel);
    this.bonusAD = amt; this.recomputeStats();
    this._darius.empoweredUntil = performance.now() + p.empoweredDuration * 1000;
    if (typeof this._dariusFxPlay === 'function' && !(this._dariusMightFx && getTexFx() && getTexFx().list.some((f) => f.obj === this._dariusMightFx))) this._dariusMightFx = this._dariusFxPlay('might'); // 114차: 녹서스의 힘
    clearTimeout(this._dariusEmpowerTimer);
    // 버그 수정(전체 시스템 감사 - "챔피언 교체 후 이전 챔피언의 setTimeout
    // 콜백이 새 챔피언 상태를 잘못 건드림"): 이 타이머는 championId나
    // actionKey 확인 없이 무조건 this.bonusAD를 0으로 만들었다. applyChampionData()가
    // 이 타이머 자체를 정리하지 않으므로, 다리우스 W 강화 상태에서 다른
    // 챔피언으로 바꾸면 몇 초 뒤 이 콜백이 그대로 실행돼 그 새 챔피언이
    // 자기 자신의 메커니즘으로 정당하게 얻은 bonusAD까지 0으로 지워버릴
    // 수 있었다(예: 다리우스->레넥톤 교체 후 레넥톤 강화 상태 도중).
    // championId를 확인해 다리우스가 아니면 아무것도 하지 않도록 최소
    // 범위로 수정.
    this._dariusEmpowerTimer = this._champTimeout(() => {
      if (this.championId !== 'darius') return;
      this.bonusAD = 0; this._darius.empoweredUntil = 0; this.recomputeStats();
    }, p.empoweredDuration * 1000);
  
};

// Extracted from CharacterController: _dariusQOnHit
CharacterController.prototype._dariusQOnHit = function(target, distanceWorld = null) {
    const cd = this._champData(); if (!cd || !target || target.hp <= 0) return;
    const q = cd.Q;
    const lvl = Math.max(1, this.skillLevels.Q || 1);
    const isBlade = distanceWorld == null || distanceWorld > lolRangeToWorld(q.handleRange);
    const dmg = isBlade
      ? skillVal(q.bladeDamageByLevel, lvl) + skillVal(q.bladeAdRatioByLevel, lvl) * this.stats.attackDamage
      : skillVal(q.handleDamageByLevel, lvl) + skillVal(q.handleAdRatioByLevel, lvl) * this.stats.attackDamage;
    applyDamage(target, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isAbility: true });
    // PC 위키(Template:Data Darius/Decimate): 자루(안쪽)에 맞은 적은 출혈 중첩을 얻지 않는다.
    // 예전엔 자루 적중에도 출혈을 걸었다.
    if (isBlade) this._dariusApplyBleed(target);
    // 회복 대상 수 집계: 도끼날(외곽)에 맞은 "챔피언/대형 몬스터"만 센다. 실제
    // 회복은 한 번의 Q가 끝난 뒤 _dariusQHeal()이 한 번에 처리한다.
    return !!(isBlade && (target.isChampion || target.isLargeMonster));
};

// Q 회복(원작): 도끼날에 맞은 적 챔피언/대형 몬스터 1명당 "잃은 체력"의 17%,
// 최대 51%(3명분)를 Q 한 번에 한 번만 회복한다. 예전엔 맞은 대상마다(미니언
// 포함) 따로 회복해 미니언 무리에 쓰면 체력이 가득 찼고, 상한 51%도 잃은
// 체력이 아니라 최대 체력 기준으로 잘못 걸려 있었다.
CharacterController.prototype._dariusQHeal = function(qualifyingHits) {
    const cd = this._champData(); if (!cd || qualifyingHits <= 0) return;
    const q = cd.Q;
    const pct = Math.min(q.healCapPercent, q.healPercentOfLostHp * qualifyingHits) / 100;
    const missingHp = Math.max(0, this.maxHp - this.hp);
    // 공용 회복 배율(정령의형상 증폭 + 그리버스 감소).
    this.hp = Math.min(this.maxHp, this.hp + missingHp * pct * getHealReceivedMultiplier(this));
    updateBars(this);
};

// Extracted from CharacterController: _dariusWOnHit
CharacterController.prototype._dariusWOnHit = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const w = cd.W;
    const lvl = Math.max(1, this.skillLevels.W || 1);
    const dmg = this.stats.attackDamage * skillVal(w.bonusAdRatioByLevel, lvl);
    // 처치 판정은 방어력 적용 "후" 실제 피해 기준(예전엔 적용 전 원본 피해라 처치가 아닌데도 환급됐다).
    const hpBefore = target.hp, floored = isFlooredTrainingDummy(target);
    const dealtW = applyDamage(target, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: true }) || 0;
    // 평타 부분에서 이미 처치됐어도(hpBefore<=0) 강화 평타로 처치한 것이다.
    const willKill = !floored && (hpBefore <= 0 || hpBefore <= dealtW);
    applyStatus(target, { id: 'dariusW_slow', type: 'SLOW', duration: w.slowDuration, value: w.slowPercent / 100 });
    if (typeof this._dariusFxPlay === 'function' && target) this._dariusFxPlay('wHit', getWorldPosition(target).clone(), undefined, target); // 114차
    if (willKill) {
      const cost = this._skillCostFor('W') || { mana: w.mana };
      this.mp = Math.min(this.maxMp, this.mp + cost.mana * (w.killManaRefundPercent / 100));
      this.cooldowns.W = Math.max(0, this.cooldowns.W * (1 - w.killCdrPercent / 100));
      updateBars(this);
    }
  
};

// Extracted from CharacterController: _dariusEOnCast
CharacterController.prototype._dariusEOnCast = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const e = cd.E;
    // 방어구 관통(패시브)은 _dariusPassiveTick()이 E 레벨 기준으로 항상 유지한다.
    if (target && target.hp > 0) {
      if (typeof this._dariusFxPlay === 'function') this._dariusFxPlay('ePull', getWorldPosition(target).clone(), this.root.position.clone(), target); // 114차: 끌려오는 적 섬광·핏방울
      // 버그 수정: 지금까지 슬로우/경직만 걸고 실제로는 대상을 전혀 끌어오지
      // 않았다 - "포획"은 도끼를 걸어 실제로 자신 쪽으로 당겨오는 스킬이다
      // (문서: "적을(넉백)끌어당기고"). Mordekaiser E와 동일한 방식으로 실제
      // 좌표를 옮긴다.
      const from = target.mesh.position.clone();
      const dir = new THREE.Vector3().subVectors(this.root.position, from); dir.y = 0;
      const gap = dir.length();
      if (gap > 0.05) {
        // 45차: 원작처럼 다리우스 바로 앞(두 유닛이 맞닿는 거리)까지 끌어온다. 예전엔 "거리의 60%, 120~300" 근사치라
        // 535 끝에서 맞은 대상이 다리우스에게서 235 넘게 떨어진 채 멈췄고, 맞닿는 거리도 자기 반경 x2로 계산했다.
        const pullDist = Math.max(0, gap - (getCollisionRadius(this) + getCollisionRadius(target)));
        dir.normalize();
        const to = from.clone().addScaledVector(dir, pullDist);
        target._pullState = { from, to, duration: 0.3, elapsed: 0 };
        debugSkillHit('Darius E (끌어당김)', target, { pullDistWorld: pullDist.toFixed(2) });
      }
      applyStatus(target, { id: 'dariusE_slow', type: 'SLOW', duration: e.slowDuration, value: e.slowPercent / 100 });
      // 공식 툴팁(Data Dragon 16.20.1): "Pulling, and Knocking Up and Slowing" - 끌려오는 동안의 공중에 뜸은
      // 공용 강제 이동(tickPullEffects)이 건다. 예전 주석은 "에어본은 발생하지 않는다"였다(틀림).
    }
  
};

// Extracted from CharacterController: _dariusROnHit
CharacterController.prototype._dariusROnHit = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const r = cd.R;
    const lvl = Math.max(1, this.skillLevels.R || 1);
    const stacks = this._dariusLiveStacks(target);
    const min = skillVal(r.minDamageByLevel, lvl) + r.minAdRatio * this._getBonusAD();
    const dmg = min * (1 + (r.perStackBonusPercent / 100) * stacks);
    // 처치 판정: 실제로 들어간 피해 기준 + 2% 바닥에 멈춘 허수아비 반복 타격은 처치 아님(무한 재시전 방지).
    const hpBefore = target.hp, floored = isFlooredTrainingDummy(target);
    if (typeof this._dariusFxPlay === 'function') this._dariusFxPlay('rImpact', getWorldPosition(target).clone(), undefined, target); // 114차: 내려찍는 곳 검붉은 폭발·피
    const dealtR = applyDamage(target, { isUltimate: true, rawDamage: dmg, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, isAbility: true }) || 0;
    const killed = hpBefore > 0 && hpBefore <= dealtR && !floored;
    // PC 위키(Hemorrhage): 단두대는 피해를 준 뒤 출혈 중첩을 1 건다(예전엔 누락). 피해 계산에는 시전 전 중첩만 쓴다.
    if (!killed && target.hp > 0) this._dariusApplyBleed(target);
    // 버그 수정(요청 5-⑥ "재사용 가능 상태 UI 반영"): _rRecastReadyUntil은
    // _castR()의 마나/쿨다운 게이트를 우회시켜 실제로는 즉시 재사용이
    // 가능했지만, this.cooldowns.R 자체는 처치 전에 걸어둔 원래 쿨다운
    // 값 그대로 남아있어서 updateSkillUI()가 매 프레임 그 값만 읽고 R
    // 아이콘을 계속 쿨다운 중인 것처럼(회색/타이머 표시) 그렸다 - 기능은
    // 되는데 화면은 "아직 못 씀"으로 보이는 불일치였다. 기존 cooldown
    // 시스템을 그대로 재사용해서(새 UI 상태를 안 만들고) 처치 순간 여기서
    // 바로 0으로 되돌리면, 다음 updateCooldowns() 틱에서 자동으로 "ready"
    // 표시로 바뀐다.
    if (killed) {
      this._rRecastReadyUntil = performance.now() + r.recastWindow * 1000; this.cooldowns.R = 0;
      // PC 위키(Hemorrhage): 녹서스의 단두대로 챔피언을 처치해도 녹서스의 힘이 발동한다(예전엔 누락).
      if (target.isChampion) this._dariusEmpower();
    }
  
};

// R 도약: 대상과의 거리에서 두 유닛의 충돌 반경만큼 앞에서 멈춘다.
CharacterController.prototype._dariusStartRLeap = function(target) {
    const from = this.root.position.clone();
    const tp = target.mesh.position;
    const dir = new THREE.Vector3(tp.x - from.x, 0, tp.z - from.z);
    const dist = dir.length();
    if (dist < 1e-4) return;
    dir.normalize();
    const stopGap = (this.collisionRadius || 0) + (typeof getCollisionRadius === 'function' ? getCollisionRadius(target) : 0);
    const travel = Math.max(0, dist - stopGap);
    if (travel <= 0.01) return;
    const timing = (typeof SKILL_TIMING_DATABASE !== 'undefined' && SKILL_TIMING_DATABASE.darius && SKILL_TIMING_DATABASE.darius.R) || null;
    const duration = timing && timing.eventTime > 0 ? timing.eventTime : 0.3667;
    this._dashState = { from, to: from.clone().addScaledVector(dir, travel), duration, elapsed: 0, faceDir: dir.clone() };
};

// ---------------- 193차: 공용 시전 파일(controller_casting.js)에서 옮겨 온 코드 ----------------
// W(마비의 일격): 다음 평타 강화만 예약한다. 예전엔 공용 _castW 안의 다리우스 분기였다.
CharacterController.prototype._dariusCastW = function(free = false) {
      if (isSilenced(this)) return;
      if (!this._payCost('W', free)) return;
    // 다리우스 W는 애니메이션 없이 '다음 1회 평타 강화'만 예약한다.
    // 진행 중인 기본 공격이 있다면 스킬 우선순위에 따라 즉시 중단하고,
    // 다음 평타의 일반 공격 모션은 그대로 재생하면서 적중 시 W 효과만 적용한다.
      // 버그 수정(요청: "다리우스 Q E R 시전 중에 W 시전 가능"): 예전엔
      // 여기서 무조건 _clearActionTimers()/currentActionKey=null을 해서,
      // Q 체인(qChain)이나 E/R 캐스트가 진행 중이었어도 W를 누르는 순간
      // 그것들까지 함께 끊겨버렸다. 이제 "지금 진행 중인 게 기본 공격일
      // 때만" 취소한다(스킬 우선순위 원칙 - 스킬은 평타를 끊지만 다른
      // 스킬끼리는 서로 안 끊는다) - Q/E/R은 그대로 계속 진행되고, W는
      // 애니메이션/행동 상태를 전혀 점유하지 않으므로 그 위에 얹히듯
      // 즉시 적용된다.
      const isBasicAttack = this.currentActionKey && (this.currentActionKey.startsWith('attack') || this.currentActionKey === 'crit');
      if (isBasicAttack) {
        this._clearActionTimers();
        this.currentActionKey = null;
        this.currentPhase = null;
        this.phaseCancelable = false;
        this.setState(this.targetPos ? STATE.MOVE : STATE.IDLE);
      } else if (!this.currentActionKey) {
        // 버그 수정(회귀): 위에서 "기본 공격일 때만" 상태를 정리하도록
        // 바꾸면서, 아무 것도 진행 중이 아닌 평범한 상태(대기 중 W만 누른
        // 경우)에서도 setState()가 아예 호출되지 않게 돼버렸다 - 그
        // 결과로 this.state가 최신 상태로 갱신되지 않아 이어지는 좌클릭
        // 공격 입력이 selectTarget()의 "IDLE/MOVE일 때만 교전"조건에
        // 안 걸려 평타가 안 나가는 것처럼 보였다("W 이후 기본공격 안
        // 나감"의 원인). currentActionKey가 진짜 다른 스킬(qChain/e1/r
        // 등)을 갖고 있을 때만 상태를 그대로 두고, 그 외(아무 것도 진행
        // 중이 아닐 때)에는 항상 안전하게 IDLE/MOVE로 맞춰준다.
        this.setState(this.targetPos ? STATE.MOVE : STATE.IDLE);
      }
      // 버그 수정(핵심 - "다리우스 W 모션이 누락됨"): championAbilityDatabase에
      // 이미 W.attackOverrideAnimationNames: ['Spell2']가 등록돼 있었는데,
      // 지금까지 이 시전 코드는 그걸 전혀 쓰지 않고 _dariusWArmed라는 별도
      // 플래그만 세팅했다 - 그 플래그는 _beginAttackSwing에서 피해에만
      // overrideId='W'를 태깅할 뿐, 실제 재생되는 애니메이션은 그냥 평소의
      // attack1/2/3이었다(DB에 등록된 Spell2 클립이 한 번도 선택되지
      // 않음). 세트 Q/모데카이저 W가 쓰는 것과 동일한 기존 시스템
      // (_activateAttackOverrideFromDb)을 그대로 재사용하면 다음 평타가
      // 정확히 Spell2 애니메이션으로 나간다 - 새 애니메이션 시스템을 만들지
      // 않는다.
      // 원작: "4초 안의 다음 기본 공격" 강화(예전 6.0초는 임시 상한값이었다).
      this._activateAttackOverrideFromDb('W', this._champData().W.empowerWindow || 4.0);
      if (typeof this._dariusFxPlay === 'function') this._dariusFxPlay('wArmed'); else vfx.spawn('w', this.root.position.clone()); // 114차: 도끼날 붉은 빛
      // 버그 수정(실제 다리우스.glb로 확인): 평타를 끊은 뒤 아무도 다시 교전을
      // 시작하지 않아, 대상이 선택된 채 IDLE로 멈춰 강화 평타가 나가지 않았다.
      // W는 평타 초기화 스킬이라 곧바로 다시 대상을 공격한다.
      if ((isBasicAttack || !this.currentActionKey) && this.currentTarget && this.currentTarget.hp > 0) this._resumeAfterAction();
};

// Q(학살) 판정: 자기 중심 원 안의 모든 적(도끼날/자루 구분), 적중한 챔피언 수만큼 회복. 공용 Q 연속 동작(castChain)이 부른다.
CharacterController.prototype._dariusQChainImpact = function() {
    const cd = this._champData();
    const hits = findEnemiesInRadius(this.root.position, cd.Q.range);
    let healHits = 0;
    if (hits.length) hits.forEach((h) => {
      if (this._dariusQOnHit(h.unit, h.distance)) healHits++;
      if (typeof this._dariusFxPlay === 'function') this._dariusFxPlay('hit', getWorldPosition(h.unit).clone(), h.distance > lolRangeToWorld(cd.Q.handleRange), h.unit); // 114차: 날/자루 적중 이펙트
      debugSkillHit('Darius Q', h.unit, { distance: Math.round(h.distance), zone: h.distance > lolRangeToWorld(cd.Q.handleRange) ? 'BLADE' : 'HANDLE' });
    });
    else debugSkillMiss('Darius Q', 'no target in range');
    this._dariusQHeal(healHits);
    if (healHits > 0 && typeof this._dariusFxPlay === 'function') this._dariusFxPlay('heal'); // 114차: 초록 회복
};

// E(포획) 판정: 전방 부채꼴 안의 모든 적을 끌어온다. 공용 콤보형 E가 부른다.
CharacterController.prototype._dariusEOnFire = function(facing) {
    // 버그 수정(논타겟 스킬 Hit Detection): 다리우스 E(포획)는 직선
    // 스킬샷이라 "지금 currentTarget이 잠겨있는가"가 아니라 실제
    // 조준 방향(마우스 방향, 없으면 현재 정면)에 실제로 걸리는 첫 대상을
    // findFirstInLine()으로 찾아서 그 결과만 넘긴다.
    // 버그 수정(원작 대조): 포획은 직선 단일 스킬샷이 아니라 "전방 부채꼴 안의
    // 모든 적"을 끌어오는 스킬이다. 예전엔 findFirstInLine()으로 첫 대상 하나만 잡았다.
    const cd = this._champData();
    const dir = facing || (this.moveDir.lengthSq() > 0 ? this.moveDir.clone().normalize() : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion));
    const hits = findEnemiesInRadius(this.root.position, cd.E.range, { forward: dir, maxAngleDeg: cd.E.coneAngleDeg / 2 });
    if (hits.length) hits.forEach((h) => { this._dariusEOnCast(h.unit); debugSkillHit('Darius E', h.unit); });
    else debugSkillMiss('Darius E', 'no target in cone');
};

// R(녹서스의 단두대) 비용: 처치 후 20초 무료 재시전 창(쿨다운 무시, 마나는 스킬 레벨대로 그대로 소모).
// 창이 열려 있지 않으면 undefined(공용 비용), 마나가 모자라면 false(시전 안 함).
CharacterController.prototype._dariusRRecastCost = function(free) {
    if (!(this._rRecastReadyUntil && performance.now() < this._rRecastReadyUntil)) return undefined;
    const info = this._skillCostFor('R');
    if (!free && this.mp < (info ? info.mana : 0)) return false;
    if (!free) { this.mp -= (info ? info.mana : 0); updateBars(this); }
    this._rRecastReadyUntil = 0;
    return true;
};

// 공용 Q·E·R 흐름 안의 다리우스 동작(controller_casting.js CHAMPION_SKILL_HOOKS 설명 참고).
CHAMPION_SKILL_HOOKS.darius = {
  ownVfx: (c, slot) => slot === 'E' || slot === 'R', // 114차: E는 끌려오는 적마다, R은 _dariusROnHit에서 원작 이펙트
  qeLocked: (c) => performance.now() < (c._dariusRQeLockUntil || 0), // PC 위키(Noxian Guillotine): R 시전 시간이 끝난 뒤 0.25초 동안 Q/E 사용 불가
  qChainWindup(c) { // 114차: 원작 텍스처 고리(위키 영상 대조)
    if (typeof c._dariusFxPlay !== 'function') return false;
    c._dariusFxPlay('qWindup'); return true;
  },
  qChainSwing(c) { // 114차
    if (typeof c._dariusFxPlay !== 'function') return false;
    c._dariusFxPlay('qSwing'); return true;
  },
  qChainImpact(c) { c._dariusQChainImpact(); },
  eOnFire(c, ctx) { c._dariusEOnFire(ctx.facing); },
  rRecastCost(c, free) { return c._dariusRRecastCost(free); },
  // R은 원작에서 대상에게 "도약"해 내리찍는다 - 판정 시점까지 대상 바로 앞으로 공용 돌진 트윈(_dashState)으로 이동한다.
  rCastStart(c, target) { if (target && target.mesh) c._dariusStartRLeap(target); },
  rOnHit(c, target) { c._dariusROnHit(target); debugSkillHit('Darius R', target); c._dariusRQeLockUntil = performance.now() + 250; },
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.darius = {
  // 패시브 출혈, W(마비의 일격) 강화 평타: 적중 효과, 소모는 실제 적중 때. 구조물에도 추가 피해(PC 위키).
  onHit(c, target, ctx) {
    c._dariusApplyBleed(target);
    if (ctx.overrideId === 'W') { c._dariusWOnHit(target); c._consumeAttackOverrideOnConfirmedHit('W'); }
  },
  deferOverrideConsume: ['W'],
  structureOverrideBonus(c, overrideId, cd) {
    if (overrideId !== 'W') return null;
    return c.stats.attackDamage * skillVal(cd.W.bonusAdRatioByLevel, Math.max(1, c.skillLevels.W || 1));
  },
};

// 196차: 캐릭터 본체(character_controller.js) 안의 다리우스 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.darius = {
  // E(포획) 기본 지속 효과: 방어구 관통 - 챔피언 설정 때 한 번 맞춘다(스킬 레벨이 바뀌면 darius.js가 다시 맞춘다)
  setupBeforeStats(c) {
    const eData = CHAMPION_DATA.darius.E;
    c.armorPenPercent = skillVal(eData.armorPenPercentByLevel, c.skillLevels.E || 1) / 100;
  },
  // Q 연속 동작(qChain) 시퀀스가 끝났는데 행동 키만 남은 경우
  clearStaleActionKey(c) {
    if (c.currentActionKey === 'qChain' && !c.sequencePlayer.isPlaying) {
      c.currentActionKey = null;
      c.currentPhase = null;
      c.phaseCancelable = false;
      c._resumeAfterAction();
    }
  },
  update(c) { c._dariusPassiveTick(); if (typeof dariusLolVfxUpdate === 'function') dariusLolVfxUpdate(c); }, // 197차: 원작 형식 이펙트 데이터 미리 읽기·W 끝 확인
};
