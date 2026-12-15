// 164차: 원작 형식 이펙트(mordekaiser_lol_vfx.js) - 읽혔으면 true, 못 읽었으면 예전 단순 이펙트를 그린다
function _mordeLolPlay(c, name, at, opts) { return typeof mordeLolPlay === 'function' && mordeLolPlay(c, name, at, opts); }
function _mordeLolOn() { return typeof mordeLolVfxActive === 'function' && mordeLolVfxActive(); }
function _mordeLolStop(c, key, hard) { if (typeof mordeLolStop === 'function') mordeLolStop(c, key, hard); }
// 사망·챔피언 교체: 오래 가는 이펙트(패시브 오라·W 보호막·R 세계 빛)를 끈다
CharacterController.prototype._mordeLolStopAll = function() {
  for (const k of ['pAura', 'wShield', 'rAuraSelf', 'rAuraVictim']) _mordeLolStop(this, k, true); // 수명이 끝없는 입자가 있어 바로 지운다
};

// Extracted from CharacterController: _mordeOnDealtHit
// 패시브(암흑 탄생) 중첩 + W(불멸) 잠재 보호막 저장. dealt는 실제로 입힌 피해(방어 적용 후).
// PC 위키: 중첩은 "적 챔피언/대형 몬스터를 평타·기본 스킬로 맞힐 때마다" 1, 4초 지속(적중 시 갱신), 최대 3.
// 3중첩이면 오라 활성(중첩이 유지되는 동안). 버그 수정: 예전엔 미니언까지 중첩이 쌓였고 중첩이 만료되지 않아
// 한 번 3이 되면 이후 적중마다 오라가 켜졌다. 잠재 보호막은 "방어 적용 후 입힌 피해의 45%(챔피언 아닌 대상은
// 25% 효율)" - 예전엔 방어 적용 전 피해로 저장했고, 미니언에게도 챔피언 비율이 들어갔다.
CharacterController.prototype._mordeOnDealtHit = function(target, dealt, opts = {}) {
    const cd = this._champData();
    if (!cd || this.championId !== 'mordekaiser' || !target) return;
    const p = cd.passive;
    const now = performance.now();
    if (!opts.fromUltimate && (target.isChampion || target.isEpicMonster || target.isLargeMonster)) {
      if (now >= (this._morde.stacksExpireAt || 0)) this._morde.hitStacks = 0;
      this._morde.hitStacks = Math.min(p.hitsForAura, (this._morde.hitStacks || 0) + 1);
      this._morde.stacksExpireAt = now + (p.stackDuration || 4) * 1000;
      if (this._morde.hitStacks >= p.hitsForAura) {
        // 164차: 오라가 새로 켜질 때 원작 오라(Passive_buf_AOE - 반투명 초록 돔·쇳조각)
        if (!(now < (this._morde.auraExpiresAt || 0)) && _mordeLolPlay(this, 'Mordekaiser_Base_Passive_buf_AOE', 'model', { key: 'pAura' })) { /* 3번째 적중 섬광(Passive_Hit_Streak)은 원작 텍스처가 사각형으로 보여 쓰지 않는다 */ }
        this._morde.auraExpiresAt = this._morde.stacksExpireAt;
        this._morde.auraCenter = target;
      }
    }
    const w = cd.W;
    const bankPercent = target.isChampion ? w.dealtDamageBankPercent : w.dealtDamageBankPercent * (w.nonChampionBankPercent / 100);
    const cap = this.maxHp * (w.maxShieldMaxHpPercent / 100);
    this._morde.dealtBank = Math.min(cap, (this._morde.dealtBank || 0) + Math.max(0, dealt || 0) * (bankPercent / 100));
};

// Extracted from CharacterController: _mordePassiveAuraTick
CharacterController.prototype._mordePassiveAuraTick = function(dt) { 
    const cd = this._champData();
    if (!cd || this.championId !== 'mordekaiser') return;
    const p = cd.passive;
    if (performance.now() >= this._morde.auraExpiresAt) {
      // 164차: 오라가 꺼지면 원작 끝 이펙트(Passive_Buff_End - 돔이 줄어들며 사라짐)
      // 오라 입자는 수명이 끝없는(-1) 것이라 바로 지운다(hard)
      if (typeof mordeLolHasKey === 'function' && mordeLolHasKey(this, 'pAura')) { _mordeLolStop(this, 'pAura', true); _mordeLolPlay(this, 'Mordekaiser_Base_Passive_Buff_End', 'unit'); }
      return;
    }
    this._morde._auraAccum = (this._morde._auraAccum || 0) + dt;
    const tick = p.auraTickSec || 1;
    // 대상 최대 체력 1%→5%(레벨 비례, 선형 보간 - 곡선 미공개).
    const lvT = Math.min(1, Math.max(0, (this.champLevel - 1) / 17));
    const hpPct = p.auraTargetMaxHpPercentAtLevel1 + (p.auraTargetMaxHpPercentAtLevel18 - p.auraTargetMaxHpPercentAtLevel1) * lvT;
    while (this._morde._auraAccum >= tick) {
      this._morde._auraAccum -= tick;
      const hits = findEnemiesInRadius(this.root.position, p.auraRange);
      for (const h of hits) {
        const dmgPerSec = p.auraDamagePerSec + p.auraApRatio * this.stats.abilityPower + (h.unit.maxHp || 0) * (hpPct / 100);
        applyDamage(h.unit, { rawDamage: dmgPerSec * tick, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, magicPenPercent: this.magicPenPercent, source: this });
      }
    }
    // % 이동 속도 증가는 서로 더해진다(공용 규칙) - 예전 Math.max는 다른 버프와 겹치면 오라가 무시됐다.
    this.stats.percentMoveSpeedBonus += valueByBreakpoints(p.auraMoveSpeedByLevel, this.champLevel) / 100;
  
};

// 164차: Q 이펙트 자리(LoL 단위) - 공식 Q1 영상에서 철퇴 머리가 땅에 닿는 곳(모데카이저 앞 약 430). 예고 판의 가운데는 사거리의 반.
const MORDE_LOL_Q_IMPACT_DIST = 430;
CharacterController.prototype._mordeQTelegraph = function(dir) {
  const q = this._champData().Q;
  _mordeLolPlay(this, 'Mordekaiser_Base_Q_IndicatorTrap', 'fixed', { position: this.root.position.clone().addScaledVector(dir, lolRangeToWorld(Math.min(q.range, MORDE_LOL_Q_IMPACT_DIST))), dir }); // 215차: 공식처럼 철퇴가 떨어질 자리(앞 430)를 가운데로
  _mordeLolPlay(this, 'Mordekaiser_Base_Q_Charge_Body', 'unit', {}); // 167차: 내려찍기 직전 몸을 감싸는 큰 초록 구(공식 Q1 영상)
  // 208차: 철퇴가 머리 위에서 땅으로 내려오는 동안 철퇴를 따라 초록 자국(공식 Q1 영상 0.70~0.83초). 클립을 판정 시각에 맞춰 틀므로
  //   내려오기 시작(클립 0.70초)은 판정 0.5초 × 0.70/0.80 ≈ 0.44초
  const t = (typeof SKILL_TIMING_DATABASE !== 'undefined' && SKILL_TIMING_DATABASE.mordekaiser && SKILL_TIMING_DATABASE.mordekaiser.Q && SKILL_TIMING_DATABASE.mordekaiser.Q.eventTime) || 0.5;
  this._champTimeout(() => {
    if (!/^q(Left|Right|Forward|Back)$/.test(this.currentActionKey || '')) return; // 기절 등으로 끊겼으면 내지 않는다
    _mordeLolPlay(this, 'Mordekaiser_Base_Q_Swing', 'bone', { bone: 'Buffbone_Glb_Mace_Loc', stopAfter: 0.1 });
  }, t * (0.7 / CHAMPION_ACTION_DATA_HOOKS.mordekaiser.qClipImpactSec) * 1000 - 20);
};

// Extracted from CharacterController: _mordeQOnCast
CharacterController.prototype._mordeQOnCast = function(origin, dir) { 
    const cd = this._champData(); if (!cd) return;
    const q = cd.Q;
    const lvl = Math.max(1, this.skillLevels.Q || 1);
    // 전방 판정(사거리 625) - 220차: 원작 RectangleWidth 160(반폭) → 폭 320 직사각형(widthStart = widthEnd).
    const wStart = q.widthStart ?? (q.width || 150), wEnd = q.widthEnd ?? (q.width || 150);
    const qRange = lolRangeToWorld(q.range);
    const hits = findEnemiesInLine(origin, dir, q.range, Math.max(wStart, wEnd)).filter((unit) => {
      const p = getWorldPosition(unit);
      const dx = p.x - origin.x, dz = p.z - origin.z;
      const along = dx * dir.x + dz * dir.z;
      const lateral = Math.abs(dx * -dir.z + dz * dir.x);
      const t = Math.max(0, Math.min(1, along / Math.max(qRange, 1e-6)));
      return lateral <= lolRangeToWorld(wStart + (wEnd - wStart) * t) * 0.5 + getCollisionRadius(unit);
    }).map((unit) => ({ unit }));
    // 164차: 내려찍기(손으로 쓴 Q_Impact - 별 모양 청록 섬광·바닥 금). 대상이 하나면 더 큰 Q_Impact_Mega(원작 단일 대상 강화)
    const impactAt = origin.clone().addScaledVector(dir, Math.min(qRange, lolRangeToWorld(MORDE_LOL_Q_IMPACT_DIST)));
    _mordeLolPlay(this, hits.length === 1 ? 'Mordekaiser_Base_Q_Impact_Mega' : 'Mordekaiser_Base_Q_Impact', 'fixed', { position: impactAt, dir });
    if (!hits.length) { debugSkillMiss('Mordekaiser Q', 'no target in impact area'); return; }
    const isSingle = hits.length === 1;
    for (const h of hits) _mordeLolPlay(this, isSingle ? 'Mordekaiser_Base_Q_Hit_Empowered' : 'Mordekaiser_Base_Q_Hit', 'unit', { unit: h.unit });
    // 챔피언 레벨(스킬 레벨과 별개) 보너스 고정 피해 - 10레벨부터 매
    // 레벨 +5, 18레벨에 45로 최대. base와 함께 더해서 단일 대상 배율에도
    // 같이 곱해지도록 한다(요청에서 준 "최대 마법피해"의 +67.5=45×1.5와
    // 정확히 일치하려면 반드시 배율 적용 전에 더해야 한다).
    const lb = q.levelBonusDamage;
    const levelBonus = (lb && this.champLevel >= lb.startLevel)
      ? Math.min(lb.maxLevel - lb.startLevel + 1, this.champLevel - lb.startLevel + 1) * lb.perLevel
      : 0;
    for (const h of hits) {
      let dmg = skillVal(q.damageByLevel, lvl) + q.bonusAdRatio * this._getBonusAD() + q.apRatio * this.stats.abilityPower + levelBonus;
      if (isSingle) dmg *= 1 + skillVal(q.singleTargetBonusPercentByLevel, lvl) / 100;
      const dealtQ = applyDamage(h.unit, { rawDamage: dmg, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, magicPenPercent: this.magicPenPercent, source: this }) || 0;
      this._mordeOnDealtHit(h.unit, dealtQ);
    }
    debugSkillHit('Mordekaiser Q', hits[0].unit, { count: hits.length, levelBonus });
  
};

// Extracted from CharacterController: _mordeCastW
CharacterController.prototype._mordeCastW = function(free) { 
    if (isSilenced(this)) return;
    if (isCrowdControlled(this)) return;
    const cd = this._champData(); const w = cd.W;
    const now = performance.now();
    if (now < (this._morde.wShieldActiveUntil || 0)) {
      // PC 위키(Template:Data_Mordekaiser/Indestructible): 첫 시전 0.5초 뒤부터 재시전 가능(예전엔 즉시 재시전 가능했다).
      if (now < (this._morde.wRecastReadyAt || 0)) return;
      // 재시전(2타): 남은 보호막을 즉시 회복으로 전환.
      this._mordeWOnRecast();
      this._morde.wShieldActiveUntil = 0;
      if (!_mordeLolOn()) vfx.spawn('w', this.root.position.clone()); // 164차: 원작 이펙트는 _mordeWOnRecast
      // 요청: 모데카이저 W는 모션 없이 효과만 발동한다 - 캐릭터 애니메이션을
      // 재생하지 않는다(이펙트/게임로직은 그대로 유지).
      debugSkillHit('Mordekaiser W (재시전 - 회복)', this);
      return;
    }
    if (!this._payCost('W', free)) return;
    this._mordeWOnCast();
    this._morde.wShieldActiveUntil = now + w.shieldDecayDuration * 1000;
    this._morde.wRecastReadyAt = now + (w.recastMinDelaySec ?? 0.5) * 1000;
    if (!_mordeLolOn()) vfx.spawn('w', this.root.position.clone()); // 164차: 원작 이펙트는 _mordeWOnCast
    // 요청: 모데카이저 W는 모션 없이 효과만 발동한다 - 캐릭터 애니메이션을
    // 재생하지 않는다(보호막 전환 등 게임로직은 그대로 유지).
    debugSkillHit('Mordekaiser W (보호막 전환)', this);
  
};

// Extracted from CharacterController: _mordeWOnCast
CharacterController.prototype._mordeWOnCast = function() { 
    const cd = this._champData(); if (!cd) return;
    const w = cd.W;
    const banked = this._morde.dealtBank || 0;
    const shieldAmt = THREE.MathUtils.clamp(banked, this.maxHp * (w.minShieldMaxHpPercent / 100), this.maxHp * (w.maxShieldMaxHpPercent / 100)) * getShieldReceivedMultiplier(this);
    // 보호막 인스턴스: 4초에 걸쳐 0까지 선형 감소, 다른 보호막과 합산, W 몫은 인스턴스가 정확히 추적.
    // (예전엔 감소 틱이 this.shield를 덮어써 피해로 깎인 보호막이 되살아나고 다른 보호막을 지웠다.)
    addShield(this, 'mordeW', shieldAmt, w.shieldDecayDuration, { decay: true });
    this._morde.dealtBank = 0;
    this._morde.shieldStartAmount = shieldAmt;
    // 164차: 원작 W_Shields(몸을 덮는 초록 빛·가슴 섬광·투구 불꽃) - 보호막이 줄어드는 시간 동안
    _mordeLolPlay(this, 'Mordekaiser_Base_W_Shields', 'model', { key: 'wShield', stopAfter: w.shieldDecayDuration, bone: 'C_Buffbone_Glb_Chest_Loc' });
  
};

// Extracted from CharacterController: _mordeWOnRecast
CharacterController.prototype._mordeWOnRecast = function() { 
    const cd = this._champData(); if (!cd) return;
    const w = cd.W;
    const lvl = Math.max(1, this.skillLevels.W || 1);
    const wPortion = removeShield(this, 'mordeW'); // W 보호막 남은 몫만 회복으로 전환(제거)
    // 164차: 원작 W_Shield_Consume(몸에서 터지는 초록 빛·빛살·치유 물결)
    _mordeLolStop(this, 'wShield', false);
    _mordeLolPlay(this, 'Mordekaiser_Base_W_Shield_Consume', 'model', { bone: 'C_Buffbone_Glb_Chest_Loc' });
    const heal = wPortion * (skillVal(w.recastHealPercentByLevel, lvl) / 100);
    // 공용 회복 배율(정령의형상 증폭 + 그리버스 감소) - 보호막을 체력으로
    // "전환"하는 것도 결과적으로는 체력 회복이라 적용 대상이다(보호막
    // 자체의 생성/소멸은 영향받지 않는다 - 전환된 "이후"의 체력 회복량만 달라진다).
    this.hp = Math.min(this.maxHp, this.hp + heal * getHealReceivedMultiplier(this));
    updateBars(this);
  
};

// Extracted from CharacterController: _mordeEOnCast
// 죽음의 손아귀 판정: 지정 지점(사거리 700 이내)에서 모데카이저 쪽으로 길이 800·폭 200 직사각형.
CharacterController.prototype._mordeEAreaHits = function(origin, dir, dist) {
    const e = this._champData().E;
    const lenWorld = lolRangeToWorld(e.areaLength || 800);
    const half = lolRangeToWorld(e.areaWidth || 200) * 0.5;
    const out = [];
    for (const u of getAllEnemyUnits()) { // 94차: 범위 판정은 시야와 무관(원작)
      const p = getWorldPosition(u); if (!p) continue;
      const r = getCollisionRadius(u);
      const v = new THREE.Vector3(p.x - origin.x, 0, p.z - origin.z);
      const along = v.dot(dir);
      // 81차: PC 위키 사거리 "700 / 900" - 지정 사거리 700, 손아귀 끝은 지정 지점보다 200 더 나가 최대 900까지 닿는다.
      const far = dist + lolRangeToWorld(e.areaFarExtra || 0);
      if (along > far + r || along < far - lenWorld - r) continue;
      const lateral = Math.sqrt(Math.max(0, v.lengthSq() - along * along));
      if (lateral <= half + r) out.push(u);
    }
    return out;
};

CharacterController.prototype._mordeEOnCast = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const e = cd.E;
    const lvl = Math.max(1, this.skillLevels.E || 1);
    if (!target || target.hp <= 0) { debugSkillMiss('Mordekaiser E', 'no target in range'); return; }
    const from = target.mesh.position.clone();
    const dir = new THREE.Vector3().subVectors(this.root.position, from); dir.y = 0;
    const gap = dir.length();
    // PC 위키: 250 유닛 끌어당김(모데카이저를 지나치지 않게 충돌 반경까지만). 예전엔 거리의 60%(120~250)로 근사했다.
    const pullDist = gap > 0.05 ? Math.min(lolRangeToWorld(e.pullDistance || 250), Math.max(0, gap - this.collisionRadius - getCollisionRadius(target))) : 0;
    if (gap > 0.05) dir.normalize();
    const to = from.clone().addScaledVector(dir, pullDist);
    target._pullState = { from, to, duration: 0.25, elapsed: 0 }; // 208차: 공식 E1 영상에서 끌려오는 데 약 0.25초(0.85~1.1초) - 예전 0.4
    const dmg = skillVal(e.damageByLevel, lvl) + e.apRatio * this.stats.abilityPower;
    const dealt = applyDamage(target, { rawDamage: dmg, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, magicPenPercent: this.magicPenPercent, source: this }) || 0;
    this._mordeOnDealtHit(target, dealt);
    debugSkillHit('Mordekaiser E', target);
};

// Extracted from CharacterController: _mordeROnHit
// 죽음의 세계(PC 위키 Realm of Death, V26.15 기준):
// - 대상 적 챔피언과 함께 7초 동안 죽음의 세계로 들어간다. 둘 다 제자리에 남고, 일반 맵 위에 반경 1200
//   경기장이 생긴다(경계 통과 불가). 바깥 유닛과는 서로 보거나 상호작용할 수 없고 위치만 보인다.
// - 대상의 현재 능력치 10%를 훔친다: 체력(최대 체력), 공격력, 주문력, 공격 속도, 방어력, 마법 저항.
//   모데카이저는 최대 체력을 얻을 때 현재 체력 비율을 유지한다. 대상 체력이 훔칠 양보다 적으면 1이 된다.
//   크기는 모데카이저 자신 크기의 +10%, 대상 자신 크기의 -10%로 약 0.25초 동안 바뀐다.
// - 둘 중 하나가 죽으면 일찍 끝난다. 대상이 안에서 죽으면 훔친 능력치를 대상이 부활할 때까지 유지한다.
CharacterController.prototype._mordeROnHit = function(target) { 
    const cd = this._champData(); if (!cd) return;
    const r = cd.R;
    // 재진입 방지(이미 죽음의 세계 안이면 새로 만들지 않는다 - 훔친 능력치가 두 번 쌓이지 않게).
    if (this._morde.isInDeathRealm) return;
    // 이전 R로 대상이 죽어 아직 들고 있던 능력치가 있으면 새 R 전에 정리한다(같은 능력치가 겹치지 않게).
    if (this._morde.rKept) this._mordeReleaseSteal('recast');
    const pct = (r.statStealPercent || 10) / 100;
    const tStats = target.stats || null; // 챔피언 컨트롤러면 stats, 허수아비면 자기 필드
    const read = (statKey, fieldKey) => (tStats && typeof tStats[statKey] === 'number') ? tStats[statKey] : (typeof target[fieldKey] === 'number' ? target[fieldKey] : 0);
    const targetAs = tStats ? getFinalAttackSpeed(tStats) : (target.attackSpeed || 0);
    const steal = {
      armor: read('armor', 'armor') * pct,
      mr: read('magicResist', 'magicResist') * pct,
      maxHp: (target.maxHp || 0) * pct,
      ad: read('attackDamage', 'attackDamage') * pct,
      ap: read('abilityPower', 'abilityPower') * pct,
      asFlat: targetAs * pct,
    };
    // 모데카이저가 얻는 공격 속도는 "고정 공속"이라 추가 공속 비율로 바꿔 넣는다(총 공속 = 기본 + 계수 × 추가).
    const myRatio = this.stats.attackSpeedRatio || this.stats.baseAttackSpeed || 0.625;
    steal.asBonus = steal.asFlat / myRatio;
    // 대상에게서 뺀다(허수아비는 자기 필드를 직접 깎는다 - 챔피언 대상이면 그쪽 bonus 필드).
    this._mordeApplyStealToTarget(target, steal, -1);
    const prevTargetHp = target.hp;
    target.maxHp = Math.max(1, (target.maxHp || 0) - steal.maxHp);
    target.hp = Math.max(1, Math.min(target.maxHp, (prevTargetHp || 0) - steal.maxHp));
    // 모데카이저에게 더한다(현재 체력 비율 유지).
    this._mordeApplyStealToSelf(steal, +1);
    this._morde.isInDeathRealm = true;
    this._morde.rTarget = target;
    this._morde.rEndsAt = performance.now() + r.duration * 1000;
    this._morde.rSteal = steal;
    this._morde.rStolenArmor = steal.armor; // 예전 필드 이름 호환(디버그 표시 등)
    this._morde.rStolenMr = steal.mr;
    // ---- 죽음의 세계(제자리 경기장) ----
    const realmId = `deathRealm_${++_mordeRealmCounter}`;
    const realm = createDeathRealm(realmId, this, target, r.range, r.realmRadius);
    this._morde.realmId = realmId;
    this.realmId = realmId;
    target.realmId = realmId;
    showDeathRealmBoundary(realm.center, realm.radius);
    // 164차: 시전(R_Cast) → 혼령 탄(R_Wraith, 대상까지) → 적중 섬광(R_Wraith_Impact) → 두 챔피언을 비추는 청록 빛(세계가 끝날 때까지)
    if (_mordeLolPlay(this, 'Mordekaiser_Base_R_Cast', 'unit')) {
      const from = this.root.position.clone(), to = getWorldPosition(target) || from;
      const travel = Math.max(0.08, Math.min(0.35, from.distanceTo(to) / lolRangeToWorld(MORDE_LOL_R_WRAITH_SPEED)));
      _mordeLolPlay(this, 'Mordekaiser_Base_R_Wraith', 'path', { position: from, toUnit: target, speed: lolRangeToWorld(MORDE_LOL_R_WRAITH_SPEED), stopAfter: travel });
      this._champTimeout(() => { if (this._morde.rTarget === target) _mordeLolPlay(this, 'Mordekaiser_Base_R_Wraith_Impact', 'unit', { unit: target }); }, travel * 1000);
      _mordeLolPlay(this, 'Mordekaiser_Base_R_Morde_Aura_Self', 'unit', { key: 'rAuraSelf' });
      _mordeLolPlay(this, 'Mordekaiser_Base_R_Victim_Aura_Enemy', 'unit', { unit: target, key: 'rAuraVictim' });
    }
    activateDeathRealmAtmosphere();
    this._mordeGhostOutsiders();
    const szPct = (r.sizeStealPercent != null ? r.sizeStealPercent : 10) / 100; // PC 위키: 자기 크기 +10%, 대상 자기 크기 -10%
    this._mordeStartSizeAnim(target, 1 + szPct, 1 - szPct);
    console.log('[MORDE R] Death Realm 진입', { target: unitLabel(target), durationSec: r.duration, realmId, steal });
};

const MORDE_LOL_R_WRAITH_SPEED = 2500; // 164차: 혼령 탄 속도(LoL 단위/초) - 공식 R1 영상에서 약 0.1초에 대상에 닿는다 [추정]

// 대상 쪽 능력치 증감(sign=-1 훔침, +1 돌려줌). 최대 체력은 호출부가 따로 다룬다.
CharacterController.prototype._mordeApplyStealToTarget = function(target, steal, sign) {
    if (!target || !steal) return;
    if (target.stats && typeof target.recomputeStats === 'function') {
      // 챔피언 대상(이 데모에선 플레이어가 아닌 챔피언 컨트롤러가 없어 대비용)
      target.bonusArmor = (target.bonusArmor || 0) + sign * steal.armor;
      target.bonusMr = (target.bonusMr || 0) + sign * steal.mr;
      target.bonusAD = (target.bonusAD || 0) + sign * steal.ad;
      target.bonusAP = (target.bonusAP || 0) + sign * steal.ap;
      target.recomputeStats();
      return;
    }
    if (typeof target.armor === 'number') target.armor += sign * steal.armor;
    if (typeof target.magicResist === 'number') target.magicResist += sign * steal.mr;
    if (typeof target.attackDamage === 'number') target.attackDamage += sign * steal.ad;
    if (typeof target.abilityPower === 'number') target.abilityPower += sign * steal.ap;
    if (typeof target.attackSpeed === 'number') target.attackSpeed = Math.max(0.01, target.attackSpeed + sign * steal.asFlat);
};

// 모데카이저 쪽 능력치 증감. 최대 체력이 바뀌어도 현재 체력 비율을 유지한다(PC 위키).
CharacterController.prototype._mordeApplyStealToSelf = function(steal, sign) {
    if (!steal) return;
    const hpPct = this.maxHp > 0 ? this.hp / this.maxHp : 1;
    this.bonusArmor = Math.max(0, (this.bonusArmor || 0) + sign * steal.armor);
    this.bonusMr = Math.max(0, (this.bonusMr || 0) + sign * steal.mr);
    this.bonusAD = Math.max(0, (this.bonusAD || 0) + sign * steal.ad);
    this.bonusAP = Math.max(0, (this.bonusAP || 0) + sign * steal.ap);
    this.bonusMaxHp = Math.max(0, (this.bonusMaxHp || 0) + sign * steal.maxHp);
    this._morde.rStolenAsBonus = Math.max(0, (this._morde.rStolenAsBonus || 0) + sign * steal.asBonus);
    this.recomputeStats();
    this.hp = Math.max(this.hp > 0 ? 1 : 0, Math.min(this.maxHp, hpPct * this.maxHp));
    updateBars(this);
};

// 바깥 유닛(적 미니언·포탑·다른 허수아비·아군)을 반투명 혼령으로 그린다. 새로 생긴 유닛도 매 프레임 확인한다.
CharacterController.prototype._mordeGhostOutsiders = function() {
    const target = this._morde.rTarget;
    for (const u of getAllEnemyUnits(true)) if (u !== target && !u.isStructure) ghostUnitForDeathRealm(u); // 구조물은 모든 세계에 존재 - 혼령으로 그리지 않는다
    if (typeof getAllyChampions === 'function') for (const a of getAllyChampions()) ghostUnitForDeathRealm(a);
};

// 크기 변화(약 0.25초에 걸쳐). 모데카이저는 root.scale, 허수아비는 mesh.scale.
CharacterController.prototype._mordeStartSizeAnim = function(target, selfTo, targetTo) {
    const cur = this._morde.rSize || { self: (this._sizeMods && this._sizeMods.mordeR) || 1, target: 1, targetRef: null };
    // 83차(PC 위키): 대상은 빼앗길 때 0.25초에 걸쳐 작아지지만, 효과가 끝나면 "즉시" 원래 크기로 돌아온다.
    let targetFrom = cur.targetRef === target ? cur.target : 1;
    if (targetTo === 1) targetFrom = 1;
    this._morde.rSize = { selfFrom: cur.self, selfTo, targetFrom, targetTo, targetRef: target, start: performance.now(), self: cur.self, target: targetFrom };
    if (targetTo === 1) { const tr = target && (target.mesh || target.root); if (tr && tr.scale) tr.scale.setScalar(1); } // 즉시 복귀
};
CharacterController.prototype._mordeTickSizeAnim = function() {
    const sz = this._morde.rSize;
    if (!sz) return;
    const k = Math.min(1, (performance.now() - sz.start) / 250);
    sz.self = sz.selfFrom + (sz.selfTo - sz.selfFrom) * k;
    sz.target = sz.targetFrom + (sz.targetTo - sz.targetFrom) * k;
    setUnitSizeMod(this, 'mordeR', sz.self); // 83차: 공용 크기 효과(강철심장 등과 더해짐)
    const tr = sz.targetRef && (sz.targetRef.mesh || sz.targetRef.root);
    if (tr && tr.scale) tr.scale.setScalar(sz.target);
    if (k >= 1 && sz.selfTo === 1 && sz.targetTo === 1) this._morde.rSize = null;
};

// 들고 있던(대상 사망으로 유지 중이던) 능력치를 내려놓는다.
CharacterController.prototype._mordeReleaseSteal = function(reason) {
    const kept = this._morde.rKept;
    if (!kept) return;
    this._mordeApplyStealToSelf(kept.steal, -1);
    this._morde.rKept = null;
    this._mordeStartSizeAnim(null, 1, 1); // 83차: 들고 있던 능력치를 내려놓을 때 0.25초에 걸쳐 원래 크기로
    console.log('[MORDE R] 유지하던 능력치 반환', { reason });
};

// Extracted from CharacterController: _mordeEndDeathRealm
// 지속시간 만료/대상 사망/모데카이저 사망/챔피언 교체 중 어느 경로로 들어오든 이 함수 하나가 정리한다.
// 둘 다 그 자리에서 일반 세계로 돌아온다(원작 - 들어가기 전 위치로 되돌리지 않는다).
CharacterController.prototype._mordeEndDeathRealm = function(reason) { 
    if (!this._morde.isInDeathRealm) return;
    const target = this._morde.rTarget;
    const steal = this._morde.rSteal;
    const targetDied = !!(target && target.hp <= 0 && reason === 'target-death');
    if (targetDied) {
      // 대상이 안에서 죽음: 훔친 능력치를 대상이 부활할 때까지 유지(PC 위키).
      this._morde.rKept = { target, steal };
    } else {
      this._mordeApplyStealToSelf(steal, -1);
      if (target) {
        this._mordeApplyStealToTarget(target, steal, +1);
        // 최대 체력을 돌려준다. 현재 체력은 그대로 둔다(돌려줄 때 현재 체력도 회복하는지는 미확인).
        if (steal) target.maxHp = (target.maxHp || 0) + steal.maxHp;
      }
    }
    console.log('[MORDE R] Death Realm 종료', { reason });
    const realmId = this._morde.realmId;
    this.realmId = 'main';
    if (target) target.realmId = 'main';
    removeDeathRealm(realmId);
    hideDeathRealmBoundary();
    // 164차: 세계 빛을 끄고, 살아 있는 쪽은 하늘로 솟는 청록 빛줄기로 돌아온다(원작 R_Morde_Exit·R_Victim_Exit)
    _mordeLolStop(this, 'rAuraSelf', true); _mordeLolStop(this, 'rAuraVictim', true); // 빛 입자 수명이 60초라 바로 지운다(나오는 빛줄기가 덮는다)
    if (this.hp > 0) _mordeLolPlay(this, 'Mordekaiser_Base_R_Morde_Exit', 'unit');
    if (target && target.hp > 0 && !target.destroyed) _mordeLolPlay(this, 'Mordekaiser_Base_R_Victim_Exit', 'unit', { unit: target });
    deactivateDeathRealmAtmosphere();
    clearDeathRealmGhosts();
    // 83차(PC 위키): 모데카이저는 효과가 끝나면 0.25초에 걸쳐 작아진다 - 대상이 안에서 죽어 능력치를 들고 있으면
    // 그동안 커진 채로 있다(_mordeReleaseSteal에서 작아짐). 대상은 즉시 원래 크기.
    this._mordeStartSizeAnim(target, targetDied ? (this._morde.rSize ? this._morde.rSize.selfTo : 1) : 1, 1);
    this._morde.isInDeathRealm = false;
    this._morde.rTarget = null;
    this._morde.rEndsAt = 0;
    this._morde.rSteal = null;
    this._morde.rStolenArmor = 0;
    this._morde.rStolenMr = 0;
    this._morde.realmId = null;
};

// Extracted from CharacterController: _mordeUpdateR
// 매 프레임: 크기 변화, 대상 사망/지속시간 만료 감지, 경계 유지(돌진·끌어당김도 경계에서 멈춤), 혼령 표시 갱신,
// 대상 사망으로 유지 중인 능력치는 대상이 부활(체력 > 0)하거나 치워지면 반환.
CharacterController.prototype._mordeUpdateR = function() { 
    this._mordeTickSizeAnim();
    if (this._morde.rKept) {
      const t = this._morde.rKept.target;
      if (!t || t.destroyed || t.hp > 0) this._mordeReleaseSteal(t && t.hp > 0 ? 'target-respawn' : 'target-removed');
    }
    if (!this._morde.isInDeathRealm) return;
    const target = this._morde.rTarget;
    if (!target || target.hp <= 0 || target.destroyed) { this._mordeEndDeathRealm('target-death'); return; }
    if (performance.now() >= this._morde.rEndsAt) { this._mordeEndDeathRealm('duration-expired'); return; }
    const realm = getDeathRealm(this._morde.realmId);
    if (realm) {
      clampToDeathRealm(this.root.position, realm, this.pathingRadius ?? this.collisionRadius ?? 0);
      const tp = target.mesh ? target.mesh.position : (target.root && target.root.position);
      if (tp) clampToDeathRealm(tp, realm, getCollisionRadius(target));
      if (target._pullState && target._pullState.to) clampToDeathRealm(target._pullState.to, realm, getCollisionRadius(target));
      if (this._dashState && this._dashState.to) clampToDeathRealm(this._dashState.to, realm, this.pathingRadius ?? this.collisionRadius ?? 0);
    }
    this._mordeGhostOutsiders();
};


// ---------------- 193차: 공용 시전 파일(controller_casting.js)에서 옮겨 온 코드 ----------------
// Q(말살) 판정: 전방 직사각형. 공용 방향 Q가 부른다.
CharacterController.prototype._mordeQOnFire = function(dir, mouseWorldPoint) {
    // 모데카이저 Q(말살)는 스킬샷이 아니라 "지정한 지점"에 내리찍는
    // 지역 판정(Point-target Area)이다 - 직선이 아니라 사거리 안에서
    // 마우스가 가리킨 지점(범위를 넘으면 사거리로 clamp)을 중심으로
    // 반경 판정을 한다.
    // PC 위키: 지점 원형이 아니라 전방 직사각형(사거리 625, 폭 90~150) 판정.
    // 94차(원작 25.12 "커서 쪽으로"): 시전 중 점멸 등으로 자리가 바뀌었으면 새 자리에서 처음 조준한 지점 쪽으로 내리친다.
    let qDir = dir.clone();
    if (mouseWorldPoint) { const nd = new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0); if (nd.lengthSq() > 1e-4) qDir = nd.normalize(); }
    this._mordeQOnCast(this.root.position.clone(), qDir);
};

// E(죽음의 손아귀): 예고·원작 형식 이펙트, 0.5초 뒤 직사각형 안 모든 적을 끌어온다. 공용 콤보형 E가 부른다.
CharacterController.prototype._mordeEOnFire = function(ctx) {
    const facing = ctx.facing, mouseWorldPoint = ctx.mouseWorldPoint;
      // 모데카이저 E(죽음의 손아귀)는 "투사체가 아닌 장판형" 스킬이라
      // 다리우스 E와 달리 직선이 아니라 지정 지점 중심의 범위 판정이다.
      // PC 위키: 시전 사거리 700, 지정 지점에서 모데카이저 쪽으로 길이 800·폭 200 직사각형에 맞은
      // 모든 적을 250 끌어당긴다. 버그 수정: 예전엔 지점 반경 150 원 안의 "첫 대상 하나"만 끌어왔다.
      const cd = this._champData();
      const dir = facing || new THREE.Vector3(0, 0, 1);
      const worldRange = lolRangeToWorld(cd.E.range);
      const rawDist = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0).length() : worldRange;
      const dist = Math.min(rawDist, worldRange);
      // PC 위키: 시전 0.25초가 끝나면 행동 가능, 판정(피해·끌어오기)은 그 0.5초 뒤(모데카이저가 죽어도 발동).
      // 예전엔 판정 시점(0.5초)까지 행동을 잠갔고, 판정 위치도 그 시점의 현재 위치였다.
      // 0.5초는 위키 서술 관례대로 시전 종료 기준으로 해석(시작 기준이면 총 0.5초 - 미확인).
      const origin = ctx.origin;
      // 손아귀 예고: 판정 직사각형(지정 지점에서 모데카이저 쪽으로 길이 800·폭 200)을 판정까지 표시한다.
      // PC 위키: 손아귀는 적 시야 안으로 300 이상 들어와야 적에게 보인다(visibility insetLol 300).
      // 164차: 원작 형식 이펙트 - 손 빛(E_HandGlow)·발밑(E_Cast_Ground)·구덩이(E_aoe, 판정 직사각형 가운데), 판정 때 끝 폭발(E_aoe_Splash)과
      //   모데카이저 쪽으로 날아오는 혼(E_Spirit). 나오면 예전 직사각형 예고는 그리지 않는다.
      const lolE = typeof _mordeLolPlay === 'function' && _mordeLolPlay(this, 'Mordekaiser_Base_E_HandGlow', 'bone', { bone: 'L_Buffbone_Glb_Hand_Loc' });
      if (lolE) {
        const lenW = lolRangeToWorld(cd.E.areaLength || 800), far = dist + lolRangeToWorld(cd.E.areaFarExtra || 0);
        const back = dir.clone().negate(), farPt = origin.clone().addScaledVector(dir, far);
        _mordeLolPlay(this, 'Mordekaiser_Base_E_Cast_Ground', 'fixed', { position: origin, dir });
        // 208차: 손에서 먼 끝으로 초록 구슬이 날아가고 그 뒤로 구덩이가 펼쳐진다(공식 E1 영상 0.15~0.35초)
        _mordeLolPlay(this, 'Mordekaiser_Base_E_Cast_Orb', 'path', { position: origin, to: farPt, speed: Math.max(far, 1e-3) / 0.18, stopAfter: 0.18 });
        _mordeLolPlay(this, 'Mordekaiser_Base_E_aoe', 'fixed', { position: origin.clone().addScaledVector(dir, far - lenW * 0.5 - lolRangeToWorld(440)), dir: back }); // 218차: 원점 = 구덩이의 모데카이저 쪽 끝(길이 880 캡슐)
        this._champTimeout(() => {
          _mordeLolPlay(this, 'Mordekaiser_Base_E_aoe_Splash', 'fixed', { position: farPt, dir: back });
          _mordeLolPlay(this, 'Mordekaiser_Base_E_Spirit', 'path', { position: farPt, to: origin.clone().addScaledVector(dir, far - lenW), speed: lolRangeToWorld(3200), stopAfter: 0.3 });
        }, (cd.E.effectDelaySec ?? 0.5) * 1000);
      }
      if (!lolE && typeof skillTelegraphs !== 'undefined') {
        const lenW = lolRangeToWorld(cd.E.areaLength || 800);
        const start = origin.clone().addScaledVector(dir, dist - lenW);
        skillTelegraphs.spawn({ shape: 'rect', center: start, dir: dir.clone(), length: cd.E.areaLength || 800, width: cd.E.areaWidth || 200, duration: cd.E.effectDelaySec ?? 0.5, color: 0x5dff7a, team: this.team, owner: this, visibility: { insetLol: 300 }, opacity: 0.55, pulse: true });
      }
      this._champTimeout(() => {
        const hits = this._mordeEAreaHits(origin, dir, dist);
        if (hits.length) hits.forEach((u) => this._mordeEOnCast(u));
        else debugSkillMiss('Mordekaiser E', 'no target in impact area');
      }, (cd.E.effectDelaySec ?? 0.5) * 1000);
};

// R(죽음의 세계) 판정: 적 챔피언에게만.
CharacterController.prototype._mordeROnFire = function(lockedRTarget) {
    // 버그 수정(명세 2/3절 "R 유효 대상은 적 챔피언만 - 미니언/
    // 몬스터 등에는 발동되지 않아야 한다"): 이 데모의 유일한 상시
    // 테스트 대상인 허수아비는 이미 isChampion:true로 생성되지만
    // (세트 R과 동일한 이유), 나중에 미니언/몬스터 유닛이 추가될
    // 경우를 대비해 여기서도 명시적으로 재검증한다 - currentTarget
    // 판정만 믿지 않고 실제 유닛 속성을 확인한다는 이 시스템의
    // 기존 원칙(논타겟 Hit Detection)과 일치한다.
    if (lockedRTarget.isChampion) { this._mordeROnHit(lockedRTarget); debugSkillHit('Mordekaiser R', lockedRTarget); }
    else debugSkillMiss('Mordekaiser R', 'target is not a champion');
};

// 공용 Q·E·R 흐름 안의 모데카이저 동작(controller_casting.js CHAMPION_SKILL_HOOKS 설명 참고). W는 _mordeCastW로 따로 간다.
CHAMPION_SKILL_HOOKS.mordekaiser = {
  ownVfx: () => typeof mordeLolVfxActive === 'function' && mordeLolVfxActive(), // 164차: 원작 형식 이펙트가 준비됐으면 공용 이펙트를 내지 않는다
  qCastStart(c, dir) { if (typeof c._mordeQTelegraph === 'function') c._mordeQTelegraph(dir); }, // 164차: 철퇴가 떨어질 자리 예고(원작 Q_IndicatorTrap)
  qOnFire(c, dir, mouseWorldPoint) { c._mordeQOnFire(dir, mouseWorldPoint); return true; },
  eOnFire(c, ctx) { c._mordeEOnFire(ctx); },
  // 명세 27절: 이미 죽음의 세계에 들어가 있는 동안 R 재입력으로 새 R을 만들지 않는다(비용도 내지 않는다). 모션 테스트(free)는 예외.
  rBlocked(c, free) {
    if (!free && c._morde.isInDeathRealm) { debugSkillMiss('R', '이미 죽음의 세계 상태 (재시전 불가)'); return true; }
    return false;
  },
  rOnHit(c, target) { c._mordeROnFire(target); },
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.mordekaiser = {
  onHit(c, target) {
    const cd = c._champData();
    // 패시브: 기본 공격에 주문력 40% 추가 마법 피해(이 데모는 AP 아이템이 없어 0으로 기여).
    const bonus = cd.passive.apRatio * c.stats.abilityPower;
    const aaDealt = target._lastDamageTakenAmount != null ? target._lastDamageTakenAmount : c.stats.attackDamage;
    let bonusDealt = 0;
    if (bonus > 0 && !target.isTurret) bonusDealt = applyDamage(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, magicPenPercent: c.magicPenPercent, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: c }) || 0; // 91차: 평타 추가 피해로 분류
    c._mordeOnDealtHit(target, aaDealt + bonusDealt); // 실제 입힌 피해 기준
    if (typeof _mordeLolPlay === 'function') { c._mordeLolBaN = (c._mordeLolBaN || 0) + 1; _mordeLolPlay(c, c._mordeLolBaN % 2 ? 'Mordekaiser_Base_BA_tar_L2R' : 'Mordekaiser_Base_BA_tar_R2L', 'unit', { unit: target }); } // 164차: 평타 적중
  },
};

// 196차: 캐릭터 본체(character_controller.js) 안의 모데카이저 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.mordekaiser = {
  bonusAttackSpeedPercent(c) { return c._morde ? (c._morde.rStolenAsBonus || 0) : 0; }, // R로 훔친 공격 속도
  update(c, dt) {
    // E 기본 지속 효과(마법 관통): E를 찍은 순간부터 적용된다 - 매 프레임 지금 E 레벨로 다시 계산한다.
    const cd = c._champData();
    const eLvl = c.skillLevels && c.skillLevels.E;
    c.magicPenPercent = (cd && eLvl >= 1) ? skillVal(cd.E.magicPenPercentByLevel, eLvl) / 100 : 0;
    c._mordePassiveAuraTick(dt);
    c._mordeUpdateR(); // R(죽음의 세계) 지속시간 만료·대상 사망 감지
    if (typeof mordeLolVfxTick === 'function') mordeLolVfxTick(c); // 164차: 원작 이펙트 읽기·애니메이션 이벤트(평타 휘두름·철퇴 빛·발자국)
  },
  // 197차: 사망·피격 처리(controller_lifecycle.js)에서 옮겨 왔다.
  onTakeDamage(c, actualHpLoss) { // W: 받은 피해 축적(실제 HP 피해 기준)
    const cd = c._champData();
    // 216차: 받은 피해로 쌓을 때도 최대치(최대 체력의 maxShieldMaxHpPercent%)를 넘지 않게 - 예전엔 여기만 상한이 없어 게이지가 넘쳤다
    const cap = c.maxHp * ((cd.W.maxShieldMaxHpPercent || 30) / 100);
    c._morde.dealtBank = Math.min(cap, (c._morde.dealtBank || 0) + actualHpLoss * (cd.W.takenDamageBankPercent / 100));
  },
  onDeath(c) {
    // 버그 수정(명세 16절 "모데카이저 사망 시 R 즉시 종료"): 지속시간 tick(_mordeUpdateR)은 다음 프레임에야 도는데, 사망 시에는
    // 기다리지 않고 즉시 정리한다(스탯 훔치기 원상복구 포함) - "죽었는데 아직 상대 스탯을 들고 있는" 프레임이 없도록.
    if (c._morde && c._morde.isInDeathRealm) c._mordeEndDeathRealm('self-death');
    if (typeof c._mordeLolStopAll === 'function') c._mordeLolStopAll(); // 164차
  },
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// Q는 방향별 본체 모션이 없다. GLB의 Spell1_Torun_* 계열은 Q 본체가 아니라 Q 종료 후 이동 전환(exit) 클립이라 항상 Spell1을 쓴다.
// 208차: Spell1 클립은 철퇴가 땅에 닿는 순간이 0.80초(브라우저에서 철퇴 뼈 위치를 프레임마다 재서 찾았다 - 앞으로 가장 멀고 가장 낮다)인데
//   판정·내려찍기 이펙트는 시전 0.5초라, 이펙트가 철퇴보다 0.3초 먼저 터졌다. 공식 Q1 영상은 시전 시작(0.267초)에서
//   철퇴가 땅에 닿기(0.80초)까지 0.53초다 - 클립을 빠르게 틀어 철퇴가 판정 순간에 땅에 닿게 한다(약 1.6배).
CHAMPION_ACTION_DATA_HOOKS.mordekaiser = {
  qClipImpactSec: 0.8, // Spell1에서 철퇴가 땅에 닿는 클립 시각
  qDirectionalClips() { return ['Spell1']; },
  adjust(data) {
    // adjust는 공식 시전 시간(SKILL_TIMING_DATABASE)을 덮기 전에 불린다 - 판정 시각은 표에서 직접 읽는다
    const t = typeof SKILL_TIMING_DATABASE !== 'undefined' && SKILL_TIMING_DATABASE.mordekaiser && SKILL_TIMING_DATABASE.mordekaiser.Q;
    const fireAt = t && t.eventTime > 0.05 ? t.eventTime : 0.5;
    for (const k of ['qLeft', 'qRight', 'qForward', 'qBack']) if (data[k]) data[k].timeScale = this.qClipImpactSec / fireAt;
  },
};
