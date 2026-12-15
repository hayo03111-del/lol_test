/* ============================================================
   바루스(Varus) 전투 로직
   ------------------------------------------------------------
   다른 챔피언들(이즈리얼/아리 등)과 동일한 패턴 - CharacterController.
   prototype 확장으로 챔피언 전용 메서드를 분리하고, character_controller.js
   의 _dispatchCast/castAbility/_onBasicAttackHit/moveTo/_die()/update()
   최상단·해당 지점에서 championId === 'varus'면 이 파일의 커스텀 함수로
   위임한다(공용 Controller 코드를 직접 뒤섞지 않는다는 이 프로젝트의
   원칙 그대로).

   참고: CHAMPION_DATA.varus(champion_data.js)는 사용자가 제공한 실제
   게임 데이터 파일(varus.bin/varus.bin.json)로 검증한 수치다 - 데이터
   해석 방식(배열 인덱싱 규칙 등)은 그 파일 상단 주석 참고. 이 세션은
   네트워크 정책상 실시간 위키 대조가 불가능했다(이즈리얼 최초 버전과
   동일한 제약 - champion_data.js 상단 주석 참고).

   구현 범위상 단순화한 부분(전부 데이터를 지어내지 않고 명시적으로
   근사한 것 - 섹션 3/18 원칙):
   - (28차에 해소) Q 충전 중 조준 방향은 커서를 따라가고, 발사 순간 커서 방향으로 쏜다.
   - E(화살비)가 만드는 "저주받은 땅"은 지속되는 별도 지면 오브젝트가
     아니라, 착탄 시점에 범위 안에 있던 대상에게 슬로우/고통스러운 상처를
     즉시 그 지속시간만큼 건다(이 프로젝트에 모데카이저 죽음의 세계 같은
     전용 지속 지면 시스템이 없는 챔피언들과 동일한 근사 - Chogath/
     Mordekaiser의 지점형 스킬과 같은 수준).
   - "고통스러운 상처"(GRIEVOUS - 자가 회복/재생 약화)는 상태이상으로는
     정확히 걸리지만, 이 프로젝트에 챔피언 간 회복량을 실제로 깎는 공용
     applyHeal() 진입점이 없어(각 챔피언이 각자 회복 로직을 직접 계산)
     아직 실제로 회복량을 줄이는 곳은 없다(01_status_effect_system.js의
     getGrievousPercent 주석 참고 - 새 회복 파이프라인을 지어내지 않는다).
   - 패시브(살아있는 복수)의 AP 전환분(AStoAPChampion/Minion)은 이 데모에
     주문력 아이템 시스템이 없어(항상 abilityPower=0) 다른 챔피언들과
     동일한 원칙대로 실제 로직을 추가하지 않았다 - AD 전환분만 반영한다.
   ============================================================ */

// 227차: 원작 형식 이펙트(varus_lol_vfx.js) - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _vrLolPlay = (c, name, at, opts) => typeof varusLolPlay === 'function' && varusLolPlay(c, name, at, opts);
const _vrLolOn = () => typeof varusLolVfxActive === 'function' && varusLolVfxActive();
const _vrLolStop = (c, key, hard) => { if (typeof varusLolStop === 'function') varusLolStop(c, key, hard); };
const _vrHitPos = (t) => (getWorldPosition(t) || (t.mesh || t.root).position).clone();
const _vrHit = (c, name, t, color) => { if (!_vrLolPlay(c, name, 'fixed', { position: _vrHitPos(t) })) vfx.spawn('hit', _vrHitPos(t), undefined, { color }); };
// 투사체를 원작 형식 화살로 그린다: 기본 화살을 숨기고 기본 적중 섬광을 끈다(스킬이 자기 적중 이펙트를 낸다)
function _vrLolProjectile(c, proj, name, dir) {
  if (!proj || !_vrLolPlay(c, name, 'proj', { proj, dir })) return false;
  if (proj.mesh && proj.mesh.parent) proj.mesh.parent.remove(proj.mesh);
  proj.quietHit = true;
  return true;
}
// 227차: 패시브 원작 이펙트 - 몸을 붉은 재질로(Varus_Base_Passive, 유닛 처치는 Passive_Minion), 활 뼈마다 붉은 빛(P_bow_glow_red-*).
// 원작은 빛을 어느 뼈에 붙이는지 공개하지 않아 활 가운데(WEAPON_1)에 큰 빛, 활 양 날 뼈(CSTM_WEAPON_*)에 중간·작은 빛을 고르게 둔다.
const VARUS_P_GLOWS = [['red-big', 'BUFFBONE_GLB_WEAPON_1'], ['red-med', 'BUFFBONE_CSTM_WEAPON_1'], ['red-med', 'BUFFBONE_CSTM_WEAPON_4'], ['red-med', 'BUFFBONE_CSTM_WEAPON_7'], ['red-med', 'BUFFBONE_CSTM_WEAPON_10'],
  ['red-small', 'BUFFBONE_CSTM_WEAPON_2'], ['red-small', 'BUFFBONE_CSTM_WEAPON_5'], ['red-small', 'BUFFBONE_CSTM_WEAPON_8'], ['red-small', 'BUFFBONE_CSTM_WEAPON_11']];
CharacterController.prototype._varusPassiveFx = function(sec, takedown) {
  if (!_vrLolPlay(this, takedown ? 'Varus_Base_Passive' : 'Varus_Base_Passive_Minion', 'model', { key: 'pBody' })) return;
  VARUS_P_GLOWS.forEach(([g, bone], i) => _vrLolPlay(this, 'Varus_Base_P_bow_glow_' + g, 'bone', { bone, key: 'pG' + i }));
  const until = this._varusPFxUntil = performance.now() + sec * 1000;
  this._champTimeout(() => { // 강화가 끝나면 끈다(그사이 다시 처치해 늘었으면 그대로)
    if (this._varusPFxUntil !== until) return;
    _vrLolStop(this, 'pBody', true); VARUS_P_GLOWS.forEach((g, i) => _vrLolStop(this, 'pG' + i, true));
  }, sec * 1000);
};
// 끌 때까지 남는 이펙트를 모두 끈다(챔피언 교체·사망)
CharacterController.prototype._varusLolStopAll = function() {
  for (const k of ['qCh', 'qCh2', 'qWc', 'wEmp', ...VARUS_P_GLOWS.map((g, i) => 'pG' + i), 'pBody']) _vrLolStop(this, k, true);
  const m = this._varusFx;
  if (m) { for (const key of m.values()) _vrLolStop(this, key.key, true); m.clear(); }
};
// 오한 구슬(대상 둘레 1~3개): 중첩이 바뀌면 바꿔 그리고, 표식이 사라지거나 대상이 죽으면 끈다(대상마다 하나)
CharacterController.prototype._varusBlightFx = function(target, stacks) {
  if (!_vrLolOn() || !target) return;
  const m = this._varusFx || (this._varusFx = new Map());
  const cur = m.get(target);
  if (cur && cur.stacks === stacks) return;
  if (cur) { _vrLolStop(this, cur.key, true); m.delete(target); }
  if (!(stacks > 0)) return;
  const key = 'wc' + (this._varusFxSeq = (this._varusFxSeq || 0) + 1);
  if (_vrLolPlay(this, 'Varus_Base_W_counter_0' + Math.min(3, stacks), 'unit', { unit: target, key })) m.set(target, { key, stacks });
};
CharacterController.prototype._varusTickBlightFx = function() {
  const m = this._varusFx;
  if (!m || !m.size) return;
  for (const [t, v] of m) {
    const rec = getStatus(t, 'varusBlight');
    if (t.hp > 0 && rec && (rec.stacks || 0) > 0) { if (rec.stacks !== v.stacks) this._varusBlightFx(t, rec.stacks); continue; }
    _vrLolStop(this, v.key); m.delete(t);
  }
};

// 오한(Blight) 표식을 갱신한다 - 최대 3중첩, 중첩마다 지속시간(6초) 갱신.
CharacterController.prototype._varusApplyBlight = function(target) {
  if (!target) return;
  const w = this._champData().W;
  const cur = getStatus(target, 'varusBlight');
  const stacks = Math.min(w.maxStacks || 3, (cur && cur.stacks || 0) + 1);
  const rec = applyStatus(target, { id: 'varusBlight', type: 'BLIGHT', duration: w.stackDuration || 6, value: 0, source: this });
  if (rec) rec.stacks = stacks;
  this._varusBlightFx(target, stacks); // 227차
};

// 오한 표식을 터뜨린다. Q/E/R이 명중시키거나 W를 직접 눌렀을 때 호출된다.
// viaQ면 잃은 체력 비례 추가 마법 피해 + 충전량에 비례한 추가 재사용
// 대기시간 감소가 함께 붙는다(bin VarusWMaxChargeHPDamage/
// CDRPerBlightStack + cdrMaxBonusPercentFromCharge). 실제로 터뜨린
// 경우에만 true를 반환한다(표식이 없으면 아무 일도 일어나지 않음).
CharacterController.prototype._varusDetonateBlight = function(target, { viaQ = false, chargeFraction = 0 } = {}) {
  if (!target || target.hp <= 0) return false;
  const rec = getStatus(target, 'varusBlight');
  const stacks = rec ? Math.min(3, rec.stacks || 0) : 0;
  if (stacks <= 0) return false;
  const w = this._champData().W;
  const wLvl = Math.max(1, this.skillLevels.W || 1);
  const targetMaxHp = (target.maxHp != null ? target.maxHp : (target.stats && target.stats.maxHp)) || 0;
  // 중첩당 대상 최대 체력 3~5%(+주문력 100당 1.3%). Q로 터뜨리면 충전량에 따라 최대 50% 증가(PC 위키).
  // 버그 수정: 예전엔 Q로 터뜨릴 때마다 잃은 체력 비례 피해를 더했다 - 그건 W를 "사용"한 뒤의 다음 Q 효과다.
  const perStackPercent = skillVal(w.detonatePercentMaxHpByLevel, wLvl) + (w.detonatePercentPer100Ap != null ? w.detonatePercentPer100Ap : 1.3) * ((this.stats.abilityPower || 0) / 100); // 112차: V26.21 1.4%
  let raw = (perStackPercent / 100) * stacks * targetMaxHp;
  if (viaQ) raw *= 1 + ((w.qConsumeMaxChargeMultiplier || 1.5) - 1) * chargeFraction;
  applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this });
  _vrHit(this, 'Varus_Base_W_Detonate' + stacks, target, 0x8fd6ff); // 227차: 중첩 수만큼 큰 보라 고리·섬광
  debugSkillHit('Varus W (오한 소모)', target, { stacks, viaQ });
  clearStatus(target, 'varusBlight');
  this._varusBlightFx(target, 0);

  let cdrPercent = (w.cdrPerStackPercent || 13) * stacks;
  if (viaQ) cdrPercent *= 1 + ((w.cdrMaxBonusPercentFromCharge || 0) / 100) * chargeFraction;
  cdrPercent = Math.min(100, cdrPercent);
  if (cdrPercent > 0) {
    const cd = this._champData();
    // 28차: 원작은 "기본 스킬"(Q·W·E) 재사용 대기시간을 줄인다 - 예전엔 W가 빠지고 궁극기 R이 들어가 있었다.
    for (const slot of ['Q', 'W', 'E']) {
      if (!(this.cooldowns[slot] > 0)) continue;
      const lvl = Math.max(1, this.skillLevels[slot] || 1);
      const fullCd = cd[slot] && cd[slot].cooldown != null ? skillVal(cd[slot].cooldown, lvl) : 0;
      this.cooldowns[slot] = Math.max(0, this.cooldowns[slot] - fullCd * (cdrPercent / 100));
    }
    updateBars(this);
  }
  return true;
};

// 기본 공격 명중 공통 훅(_onBasicAttackHit) - 패시브(살아있는 복수) 램프
// 갱신 + W(오한의 화살통) 추가 마법 피해/오한 적용. W는 스킬 포인트를
// 투자해야만(bin VarusWOnHitDamage의 랭크0 sentinel=-1) 발동한다.
CharacterController.prototype._varusOnBasicAttackHit = function(target) {
  if (!target) return;
  if ((this.skillLevels.W || 0) >= 1) {
    const w = this._champData().W;
    const wLvl = Math.max(1, this.skillLevels.W);
    // 적중 시 추가 마법 피해: 4~40 + 주문력 25%(PC 위키 V26.12/V26.03).
    const raw = skillVal(w.onHitDamageByLevel, wLvl) + (w.onHitBonusAdRatio || 0) * this._getBonusAD() + (w.onHitApRatio || 0) * (this.stats.abilityPower || 0);
    // 91차: 적중 시 추가 피해 - 평타 피해로 분류(예전엔 스킬 피해로 잡혀 스킬 증폭·스킬 전용 아이템/룬이 걸렸다).
    applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
    if (!_vrLolOn()) vfx.spawn('hit', getWorldPosition(target)?.clone() || target.mesh.position.clone(), undefined, { color: 0x8fd6ff }); // 227차: 원작 형식이면 평타 적중 이펙트가 대신한다
    this._varusApplyBlight(target);
  }
};

// 패시브(살아있는 복수): 유닛 처치 → 공속 10/15/20%, 챔피언 처치 관여 → 30%(지속 5/7/9/11초).
// 챔피언 관여로 얻은 강화 상태는 챔피언 관여로만 갱신된다(유닛 처치가 덮어쓰지 않음).
CharacterController.prototype._varusOnKill = function(target, isChampionTakedown) {
  if (this.championId !== 'varus') return;
  const p = this._champData().passive;
  const lv = this._varus.lv;
  const now = performance.now();
  const durMs = valueByBreakpoints(p.durationByLevel, this.champLevel) * 1000;
  if (isChampionTakedown) {
    lv.takedown = true; lv.asPercent = p.takedownAsPercent; lv.adRatio = p.takedownAdPerBonusAsPercent; lv.until = now + durMs;
  } else if (!(lv.takedown && now < lv.until)) {
    lv.takedown = false; lv.asPercent = valueByBreakpoints(p.killAsByLevel, this.champLevel); lv.adRatio = p.killAdPerBonusAsPercent; lv.until = now + durMs;
  }
  applyStatus(this, { id: 'varusLivingVengeance', type: 'AS_BUFF', duration: (lv.until - now) / 1000, value: lv.asPercent / 100 });
  this._varusPassiveFx((lv.until - now) / 1000, lv.takedown); // 227차
};

// 매 프레임: 강화 중이면 "추가 공격 속도(%)의 11%/33%"만큼 공격력(bonusAD).
CharacterController.prototype._varusLvTick = function(dt) {
  const lv = this._varus.lv;
  const now = performance.now();
  if (!lv.until || now >= lv.until) {
    if (lv.until) { lv.until = 0; lv.takedown = false; lv.asPercent = 0; lv.adRatio = 0; }
    if (this.bonusAD) this.bonusAD = 0;
    if (this.bonusAP) this.bonusAP = 0;
    return;
  }
  const bonusAsPercent = ((this.stats.levelBonusAttackSpeed || 0) + (this.stats.bonusAttackSpeedPercent || 0)) * 100;
  this.bonusAD = Math.max(0, bonusAsPercent) * (lv.adRatio || 0);
  this.bonusAP = this.bonusAD; // 112차: 위키 - 같은 양의 주문력도 얻는다(예전엔 공격력만)
};

// Q(꿰뚫는 화살): 홀드-충전 스킬샷. 이미 충전 중일 때 다시 호출되면(재입력
// = 원작의 릴리즈) _varusReleaseQ()로 위임한다 - 실제 진입 분기는
// castAbility()에 있다(character_controller.js, currentActionKey===
// 'varusQCharge' 검사). 여기는 "새로 충전을 시작하는" 경로만 담당한다.
CharacterController.prototype._varusCastQ = function(mouseWorldPoint, free = false) {
  if (isSilenced(this) || isCrowdControlled(this)) return;
  if (this._varus.qCharge) { this._varusReleaseQ(mouseWorldPoint); return; }
  const q = this._champData().Q;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  if (!this._payCost('Q', free)) return;
  // 원작: 충전 중에도 (20% 느려진 채) 움직인다 - 이동 중에 시작했으면 그 목적지로 계속 간다.
  const keepMove = (this.state === STATE.MOVE && this.targetPos && !this.isChasing) ? this.targetPos.clone() : null;
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.currentActionKey = 'varusQCharge'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.Q_CAST);
  this._varus.qCharge = { dir: dir.clone(), startedAt: performance.now(), free, manaPaid: free ? 0 : skillVal(q.mana, Math.max(1, this.skillLevels.Q || 1)) };
  this.playFirstAvailable(['Spell1_Idle', 'Spell1'], { loop: THREE.LoopRepeat, fade: 0.05 });
  // 227차: 충전 빛(화살 끝) - 1.25초에 가득 찬 빛이 더해진다
  _vrLolPlay(this, 'Varus_Base_Q_Channel', 'bone', { bone: 'BUFFBONE_GLB_CHANNEL_LOC', key: 'qCh' });
  if (this._varus.wEmpowerQ && performance.now() <= (this._varus.wEmpowerUntil || 0)) this._varusQWhileChargingFx(); // 227차: 원작 W 강화 충전 빛
  { const ch = this._varus.qCharge; this._champTimeout(() => { if (this._varus.qCharge === ch) _vrLolPlay(this, 'Varus_Base_Q_Channel2', 'bone', { bone: 'BUFFBONE_GLB_CHANNEL_LOC', key: 'qCh2' }); }, (q.chargeDuration || 1.25) * 1000); }
  applyStatus(this, { id: 'varusQ_chargeSlow', type: 'SLOW', duration: q.maxHoldSec || 4, value: (q.chargeSelfSlowPercent || 20) / 100, source: this });
  if (keepMove) { this.targetPos = keepMove; this.setState(STATE.MOVE); }

  // PC 위키: 최대 4초까지 충전을 유지할 수 있고, 그 안에 발사하지 않으면 취소되며 마나 50%를 돌려받는다.
  // 버그 수정: 예전엔 충전 1.25초가 되면 자동 발사했다(원작에 없는 동작).
  const holdTimer = this._champTimeout(() => {
    if (this.currentActionKey !== 'varusQCharge' || !this._varus.qCharge) return;
    this._varusCancelQCharge();
  }, (q.maxHoldSec || 4) * 1000);
  this._actionTimers.push(holdTimer);
};

// 실제 발사 - 재입력(수동 릴리즈) 또는 최대 충전시간 도달(자동) 양쪽 모두
// 이 함수 하나로 들어온다. 충전 시간 비율(chargeFraction)에 따라 사거리는
// minRange~maxRange 사이로, 피해량은 minChargeDamageRatio~1.0 사이로 함께
// 늘어난다(bin ChargeMultiplierInverse=0.667을 "최소 충전 시 최대 충전
// 대비 66.7%"로 해석 - champion_data.js 상단 주석 참고).
CharacterController.prototype._varusReleaseQ = function(mouseWorldPoint = null) {
  const charge = this._varus.qCharge;
  if (!charge) return;
  this._varus.qCharge = null;
  clearStatus(this, 'varusQ_chargeSlow');
  _vrLolStop(this, 'qCh'); _vrLolStop(this, 'qCh2'); _vrLolStop(this, 'qWc');
  const q = this._champData().Q;
  // 28차: 원작처럼 발사 순간 커서 방향으로 쏜다. 예전엔 충전을 시작한 방향으로 고정돼, 충전 중 커서를 따라가는 조준
  // 표시와 실제 화살 방향이 달랐다.
  const dir = charge.dir.clone();
  if (mouseWorldPoint) { const d = new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0); if (d.lengthSq() > 1e-6) dir.copy(d.normalize()); }
  if (this.state !== STATE.MOVE) this.faceDirectionInstant(dir);
  const heldMs = performance.now() - charge.startedAt;
  const chargeFraction = Math.max(0, Math.min(1, heldMs / ((q.chargeDuration || 1.25) * 1000))); // 피해·효과: 1.25초
  const rangeFraction = Math.max(0, Math.min(1, heldMs / ((q.rangeChargeDuration || 1.5) * 1000))); // 사거리: 1.5초(PC 위키)

  this._clearActionTimers();
  this.currentActionKey = 'varusQ'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;

  const lolRange = (q.minRange || 895) + ((q.maxRange || 1595) - (q.minRange || 895)) * rangeFraction;
  const chargeDamageMult = (q.minChargeDamageRatio || 0.667) + (1 - (q.minChargeDamageRatio || 0.667)) * chargeFraction;
  const halfWidth = lolRangeToWorld(q.width || 140) * 0.5;
  const origin = this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0));
  // 관통: 경로의 모든 적에게 피해, 맞힌 적마다 15%씩 감소(최소 33% - PC 위키 "적 수에 따라 0~67% 감소").
  // 45차: 화살이 실제로 날아가며 닿는 순서대로 맞힌다(피할 수 있음). 예전엔 발사 순간 직선 위 대상을 정해 두고 첫 대상을 따라갔다.
  const worldRange = lolRangeToWorld(lolRange);

  const lvl = Math.max(1, this.skillLevels.Q || 1);
  // 최대 피해 80~360 + 추가 AD 120%(PC 위키), 충전 0%면 2/3.
  const dmgMax = skillVal(q.damageMaxByLevel, lvl) + (q.bonusAdRatioMax || 0) * this._getBonusAD();
  const raw = dmgMax * chargeDamageMult;
  const empowered = !!this._varus.wEmpowerQ && (this._varus.wEmpowerUntil == null || performance.now() <= this._varus.wEmpowerUntil); // 227차: 위키 - 5.5초 안의 다음 Q만
  this._varus.wEmpowerQ = false;
  _vrLolStop(this, 'wEmp');
  const w = this._champData().W;
  const wLvl = Math.max(1, this.skillLevels.W || 1);
  const resolveHit = (t, index) => {
    if (!t || t.hp <= 0) return;
    const mult = Math.max(0.33, 1 - 0.15 * index);
    applyDamage(t, { rawDamage: raw * mult, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, source: this });
    if (empowered && t.hp > 0) {
      const tMax = (t.maxHp != null ? t.maxHp : (t.stats && t.stats.maxHp)) || 0;
      const missing = Math.max(0, tMax - t.hp);
      const pct = skillVal(w.qConsumeMissingHpPercentByLevel, wLvl) * (1 + ((w.qConsumeMaxChargeMultiplier || 1.5) - 1) * chargeFraction);
      applyDamage(t, { rawDamage: missing * pct / 100, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this });
    }
    _vrHit(this, t.isMinion ? 'Varus_Base_Q_Hit_Minion' : 'Varus_Base_Q_Hit', t, 0x8fd6ff); // 227차: 원작은 미니언 적중이 따로
    debugSkillHit('Varus Q', t, { chargeFraction: chargeFraction.toFixed(2), index, mult });
    this._varusDetonateBlight(t, { viaQ: true, chargeFraction });
  };
  // 발사된 화살은 바루스가 다른 행동을 해도 계속 날아간다(투사체 시스템이 처리).
  const qProj = projectiles.spawn({
    from: origin, speed: lolRangeToWorld(q.missileSpeed || 1500), damage: 0,
    color: 0x8fd6ff, realmId: this.realmId,
    line: { dir, maxDist: worldRange, halfWidth, pierce: true,
      onMiss: () => debugSkillMiss('Varus Q', `no target in line (충전 ${(chargeFraction * 100).toFixed(0)}%, 사거리 ${lolRange.toFixed(0)})`) },
    onHit: (t, index) => resolveHit(t, index),
  });
  _vrLolProjectile(this, qProj, 'Varus_Base_Q_mis', dir); // 227차: 흰 분홍 머리 + 굵은 보라 꼬리
  if (empowered) _vrLolPlay(this, 'Varus_Base_W_SpellTrailForQ', 'proj', { proj: qProj, dir }); // 227차: W 강화 Q는 원작 강화 꼬리를 덧붙인다

  this.playFirstAvailable(['Spell1_Fire', 'Spell1'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });
  const clip = this.findAnimation('Spell1_Fire') || this.findAnimation('Spell1');
  const dur = clip ? clip.duration : 0.35;
  const recTimer = this._champTimeout(() => {
    if (this.currentActionKey === 'varusQ') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, dur * 1000);
  this._actionTimers.push(recTimer);
};

// W(오한의 화살통) - 능동 사용. 몸 애니메이션이 없는 순수 유틸 스킬이라
// (bin mAnimationName="") currentActionKey/현재 액션을 전혀 건드리지
// 않는다(가렌/모데카이저 W와 동일한 패턴 - 다른 어떤 행동 중에도 즉시
// 사용 가능). 사거리 내 오한이 남은 대상이 없으면 비용을 지불하지 않고
// 그대로 실패한다(빈 사용으로 40초 재사용 대기시간을 낭비하지 않음).
CharacterController.prototype._varusQWhileChargingFx = function() { _vrLolPlay(this, 'Varus_Base_W_QWhileCharging', 'bone', { bone: 'BUFFBONE_GLB_CHANNEL_LOC', key: 'qWc' }); };
CharacterController.prototype._varusCastW = function(mouseWorldPoint, free = false) {
  if (isSilenced(this)) return;
  // 사용 효과(PC 위키): 다음 꿰뚫는 화살이 대상 잃은 체력의 6~14%(충전 시 최대 9~21%) 추가 마법 피해.
  // 버그 수정: 예전엔 W 사용이 "가까운 대상의 오한을 즉시 터뜨리기"로 구현돼 있었다(원작에 없는 효과).
  if (!this._payCost('W', free)) return;
  this._varus.wEmpowerQ = true; this._varus.wEmpowerUntil = performance.now() + 5500; // 227차: 위키 - 5.5초 안에 쏜 다음 Q
  if (!_vrLolPlay(this, 'Varus_Base_W_Empowerment', 'bone', { bone: 'BUFFBONE_GLB_WEAPON_1', key: 'wEmp', stopAfter: 5.5 })) // 227차: 활에 분홍 빛
    vfx.spawn('hit', this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 1.2, 0)), undefined, { color: 0x8fd6ff });
  if (this._varus.qCharge) this._varusQWhileChargingFx(); // 충전 중에 W를 쓰면 바로 강화 충전 빛
  debugSkillHit('Varus W (다음 Q 강화)', this);
};

// E(화살비): 지정 지점 범위 공격. 착탄 시점에 범위 안의 적 전체에게 물리
// 피해 + 슬로우 + 고통스러운 상처(그리버스)를 건다(파일 상단 주석의
// "지속 지면 없이 착탄 시 즉시 적용" 단순화 참고). 다른 스킬처럼 명중
// 대상의 오한도 함께 터뜨린다(공식 설명 "바루스의 다른 스킬이 오한을
// 터뜨린다").
CharacterController.prototype._varusCastE = function(mouseWorldPoint, free = false) {
  if (isSilenced(this)) return;
  const e = this._champData().E;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  const rawDist = mouseWorldPoint ? dir.length() : 0; // 45차: 커서가 없으면 최대 사거리(예전엔 단위 벡터 길이 1 = 아주 짧은 거리)
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  if (!this._payCost('E', free)) return;
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.currentActionKey = 'varusE'; this.currentPhase = 'STARTUP'; this.phaseCancelable = true;
  this.setState(STATE.E_CAST);

  const worldRange = lolRangeToWorld(e.range || 925);
  const dist = Math.min(rawDist || worldRange, worldRange);
  const targetPoint = this.root.position.clone().addScaledVector(dir, dist);

  this.playFirstAvailable(['Spell3'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });
  const castTime = 0.242; // bin mCastTime(≈0.2419) - SKILL_TIMING_DATABASE.varus.E와 동일한 수치
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== 'varusE') return;
    this.currentPhase = 'ACTIVE';
    // 81차: 화살비는 시전이 끝나고 0.5초 뒤에 떨어진다(PC 위키) - 그동안 착탄 지점을 예고 표시하고 피할 수 있다.
    // 예전엔 시전 끝(0.242초)에 바로 피해. 이미 쏜 화살이라 행동 취소와 무관하게 떨어진다.
    const landSec = e.landDelaySec != null ? e.landDelaySec : 0.5;
    // 227차: 원작 파츠(Varus_Base_E_Mis_Long·E_AOE_Mini) - 활에서 하늘로 한 발 쏘고, 화살 여러 발이 바루스 쪽 하늘에서
    // 비스듬히 떨어져 착탄 시간(0.5초)에 맞춰 범위 안에 꽂힌다(꽂힌 자리마다 원작 착탄 이펙트).
    const lolE = this._varusERain(targetPoint, dir, landSec, e.radius || 300);
    if (!lolE && landSec > 0 && typeof skillTelegraphs !== 'undefined') skillTelegraphs.spawn({ shape: 'circle', center: targetPoint, radius: e.radius || 300, duration: landSec, color: 0xff9a4a, team: this.team, owner: this, opacity: 0.3 });
    this._champTimeout(() => this._varusLandE(targetPoint), landSec * 1000);
  }, castTime * 1000);
  this._actionTimers.push(fireTimer);

  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === 'varusE') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, (castTime + 0.15) * 1000);
  this._actionTimers.push(doneTimer);
};

// 227차: E 화살비 - 원작 E_Mis_Long(떨어지는 화살 한 발)을 여러 발, 꽂힌 자리에 원작 E_AOE_Mini
const VARUS_E_RAIN = [[0, 0, 0], [0.55, 0.35, 0.06], [-0.5, 0.45, 0.1], [0.3, -0.55, 0.14], [-0.4, -0.4, 0.04], [0.75, -0.1, 0.12], [-0.7, 0.05, 0.08]]; // [옆, 앞, 늦게 출발(초)]
CharacterController.prototype._varusERain = function(targetPoint, dir, landSec, radius) {
  if (!_vrLolPlay(this, 'Varus_Base_E_Mis_Long', 'drop', { from: this.root.position.clone().setY(this.root.position.y + lolRangeToWorld(120)), position: this.root.position.clone().addScaledVector(dir, lolRangeToWorld(80)).setY(this.root.position.y + lolRangeToWorld(700)), duration: 0.2 })) return false;
  const R = lolRangeToWorld(radius) * 0.8, side = new THREE.Vector3(-dir.z, 0, dir.x), fall = Math.max(0.15, landSec - 0.2);
  for (const [sx, fz, lag] of VARUS_E_RAIN) {
    const hit = targetPoint.clone().addScaledVector(side, sx * R).addScaledVector(dir, fz * R);
    const from = hit.clone().addScaledVector(dir, -lolRangeToWorld(350)).setY(hit.y + lolRangeToWorld(900)); // 바루스 쪽 하늘에서 비스듬히
    const dur = Math.max(0.1, fall - lag);
    this._champTimeout(() => {
      _vrLolPlay(this, 'Varus_Base_E_Mis_Long', 'drop', { from, position: hit, duration: dur });
      this._champTimeout(() => _vrLolPlay(this, 'Varus_Base_E_AOE_Mini', 'fixed', { position: hit.clone(), dir: dir.clone() }), dur * 1000);
    }, (landSec - fall + lag) * 1000);
  }
  return true;
};

CharacterController.prototype._varusLandE = function(targetPoint) {
  {
    const e = this._champData().E;
    const lolE = _vrLolPlay(this, 'Varus_Base_E_Circle_Red', 'fixed', { position: targetPoint.clone() }); // 227차: 4초 동안 어두운 보라 연기 원과 붉은 빛점
    if (!lolE) vfx.spawn('hit', targetPoint.clone(), undefined, { color: 0xff9a4a });
    const lvl = Math.max(1, this.skillLevels.E || 1);
    const raw = skillVal(e.damageByLevel, lvl) + (e.bonusAdRatio || 0) * this._getBonusAD();
    const slowPct = skillVal(e.slowPercentByLevel, lvl) / 100;
    const worldRadius = lolRangeToWorld(e.radius || 300);
    let hitAny = false;
    for (const u of getAllEnemyUnits()) {
      if (!isInCircle(u, targetPoint, worldRadius)) continue;
      hitAny = true;
      applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, source: this });
      this._varusDetonateBlight(u, { viaQ: false, chargeFraction: 0 });
      // 227차: 위키 - 맞고 약 0.3초 뒤 오한을 한 번 더 터뜨린다(그사이 쌓인 중첩도 터진다)
      this._champTimeout(() => { if (u.hp > 0) this._varusDetonateBlight(u, { viaQ: false, chargeFraction: 0 }); }, 300);
      _vrHit(this, 'Varus_Base_E_tar_01', u, 0xff9a4a);
      debugSkillHit('Varus E', u);
    }
    if (!hitAny) debugSkillMiss('Varus E', 'no target in area');
    // 더럽혀진 땅(PC 위키): 착탄 자리가 4초 동안 지대가 되어, 안에 있는 적을 계속 둔화시키고 치유 감소를 건다.
    // 버그 수정: 예전엔 착탄 순간 맞은 적에게만 4초 둔화를 한 번 걸었다(지대에 나중에 들어온 적·나간 적 구분 없음).
    // 지대 안에 있는 동안 0.25초마다 둔화(0.3초)·치유 감소(0.5초)를 다시 건다.
    const zoneMs = (e.zoneDuration || 4) * 1000, zoneStart = performance.now();
    const applyZone = () => {
      for (const u of getAllEnemyUnits()) {
        if (!isInCircle(u, targetPoint, worldRadius)) continue;
        applyStatus(u, { id: 'varusE_slow', type: 'SLOW', duration: 0.3, value: slowPct, source: this }); // 227차: 위키 - 나간 뒤 0.25초 남는다(0.25초마다 다시 거므로 0.3초)
        applyStatus(u, { id: 'varusE_grievous', type: 'GRIEVOUS', duration: e.grievousDuration || 0.5, value: (e.grievousPercent || 0) / 100, source: this });
      }
    };
    applyZone();
    const zoneTimer = this._champInterval(() => {
      if (performance.now() - zoneStart >= zoneMs) { clearInterval(zoneTimer); return; }
      applyZone();
    }, 250);
    if (!lolE && typeof skillTelegraphs !== 'undefined') skillTelegraphs.spawn({ shape: 'circle', center: targetPoint, radius: e.radius || 300, duration: e.zoneDuration || 4, color: 0x9a3dff, team: this.team, owner: this, opacity: 0.45 });
  }
};

// R(속박의 사슬): 직선 스킬샷. 처음 맞은 대상에게 마법 피해 + 속박, 이후
// 근처의 감염되지 않은 적 챔피언에게 일정 시간(spreadTimeWindow) 동안
// 주기적으로 퍼져나가며 동일하게 피해+속박을 건다(공식 설명 그대로 -
// 확산은 챔피언에게만 일어난다).
CharacterController.prototype._varusCastR = function(mouseWorldPoint, free = false) {
  if (isSilenced(this) || isCrowdControlled(this)) return;
  const r = this._champData().R;
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  dir.normalize();
  if (!this._payCost('R', free)) return;
  this.faceDirectionInstant(dir); const __aim = this._captureAim(mouseWorldPoint); // 96차: 시전 시간 중 점멸하면 새 위치 → 원래 조준점
  this._clearActionTimers();
  this.currentActionKey = 'varusR'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.R_CAST);
  this.playFirstAvailable(['Spell4'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: true });

  const castTime = 0.242; // bin mCastTime(≈0.2419) - SKILL_TIMING_DATABASE.varus.R와 동일한 수치
  const fireTimer = this._champTimeout(() => { __aim.apply(dir);
    if (this.currentActionKey !== 'varusR') return;
    this.currentPhase = 'ACTIVE';
    const origin = this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0));
    const halfWidth = lolRangeToWorld(r.width || 240) * 0.5;
    // 28차: 원작은 처음 맞힌 "적 챔피언"을 속박한다 - 미니언·몬스터는 통과(예전 findFirstInLine은 미니언에 막혔다).
    // 45차: 피할 수 있는 직선 스킬샷(처음 닿는 적 챔피언).
    const rProj = projectiles.spawn({
      from: origin, speed: lolRangeToWorld(r.missileSpeed || 1200), damage: 0,
      color: 0xb08cff, realmId: this.realmId,
      line: { dir, maxDist: lolRangeToWorld(r.range || 1370), halfWidth, filter: (u) => !!u.isChampion, onMiss: () => debugSkillMiss('Varus R', 'no target in line') },
      onHit: (t) => this._varusRHit(t, dir),
    });
    _vrLolProjectile(this, rProj, 'Varus_Base_R_Mis', dir); // 227차: 보라 덩굴 머리와 꼬인 꼬리
  }, castTime * 1000);
  this._actionTimers.push(fireTimer);

  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === 'varusR') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, (castTime + 0.2) * 1000);
  this._actionTimers.push(doneTimer);
};

// R의 첫 명중 처리 + 확산 시작. 이후 spreadTimeWindow 동안 주기적으로
// (spreadTickInterval) 이미 감염된 대상들 주변 spreadRange 안의 아직
// 감염되지 않은 적 챔피언을 찾아 같은 피해/속박을 건다.
CharacterController.prototype._varusRHit = function(firstUnit, dir) {
  if (!firstUnit || firstUnit.hp <= 0) return;
  const r = this._champData().R;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  const raw = skillVal(r.damageByLevel, lvl) + (r.apRatio || 0) * (this.stats.abilityPower || 0);
  const infected = new Set();
  let lastInfectAt = performance.now();
  const applyOne = (u) => {
    if (!u || u.hp <= 0 || infected.has(u)) return;
    infected.add(u);
    applyDamage(u, { isUltimate: true, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this });
    applyStatus(u, { id: 'varusR_root', type: 'ROOT', duration: r.rootDuration || 2, value: 0, source: this });
    this._varusDetonateBlight(u, { viaQ: false, chargeFraction: 0 });
    // 94차(원작): 부패의 사슬에 묶인 챔피언은 속박되는 동안 오한 3중첩을 차례로 얻는다(R → Q/E로 터뜨리는 연계).
    // 227차: 위키 - 속박 0.65·1.2·1.75초에 하나씩. 속박이 그 전에 풀리면 남은 중첩은 없다.
    if (u.isChampion) for (const at of R_BLIGHT_TIMES) this._champTimeout(() => { if (u.hp > 0 && hasStatus(u, 'ROOT')) this._varusApplyBlight(u); }, at * 1000);
    // 227차: 분홍 섬광 구 + 속박 동안 몸을 감싸 도는 덩굴
    if (_vrLolPlay(this, 'Varus_Base_R_Hit', 'fixed', { position: _vrHitPos(u) })) _vrLolPlay(this, 'Varus_Base_R_TendrilTarget', 'unit', { unit: u, stopAfter: r.rootDuration || 2 });
    else vfx.spawn('hit', getWorldPosition(u)?.clone() || u.mesh.position.clone(), undefined, { color: 0xb08cff });
    debugSkillHit('Varus R', u);
    lastInfectAt = performance.now();
  };
  applyOne(firstUnit);

  // 227차: 위키 - 사슬은 감염된 대상 주변 650 안의 감염 안 된 적 챔피언을 0.25초마다 찾아 사슬을 건다. 사슬이 걸린 적이 2초 안에
  //   600 밖으로 벗어나지 못하면 감염된다(피해·속박·오한). 감염되면 그 대상에게서 다시 찾는다. 예전엔 650 안이면 바로 감염됐다.
  //   찾기는 마지막 감염의 속박(2초)이 끝날 때까지 하고, 그때까지 걸린 사슬은 2초를 채우면 감염된다. 벗어난 적은 다시 걸릴 수 있다.
  const seekWorld = lolRangeToWorld(r.spreadRange || 650), escapeWorld = lolRangeToWorld(r.tetherEscapeRange || 600);
  const tetherSec = r.tetherSec || 2, rootSec = r.rootDuration || 2;
  const tethers = new Map(); // 대상 → { src, since }
  const spreadTimer = this._champInterval(() => {
    const now = performance.now();
    for (const [u, t] of [...tethers]) {
      const up = getWorldPosition(u), sp = getWorldPosition(t.src);
      if (infected.has(u) || u.hp <= 0 || !up || !sp || getHorizontalDistance(up, sp) > escapeWorld) { tethers.delete(u); if (t.key) _vrLolStop(this, t.key, true); continue; }
      if (now - t.since >= tetherSec * 1000) { tethers.delete(u); if (t.key) _vrLolStop(this, t.key); applyOne(u); }
    }
    if (now - lastInfectAt <= rootSec * 1000) {
      for (const u of getAllEnemyUnits()) {
        if (!u.isChampion || infected.has(u) || tethers.has(u) || u.hp <= 0) continue; // 확산은 챔피언에게만
        const up = getWorldPosition(u); if (!up) continue;
        let best = null, bd = Infinity;
        for (const src of infected) { const sp = getWorldPosition(src); if (!sp || src.hp <= 0) continue; const d = getHorizontalDistance(up, sp); if (d <= seekWorld && d < bd) { bd = d; best = src; } }
        if (best) { // 227차: 덩굴 머리가 2초에 걸쳐 감염된 대상에서 이 대상으로 기어간다
          const key = 'rT' + (this._varusFxSeq = (this._varusFxSeq || 0) + 1);
          tethers.set(u, { src: best, since: now, key: _vrLolPlay(this, 'Varus_Base_R_secondary_beam', 'tether', { from: best, unit: u, duration: tetherSec, key }) ? key : null });
        }
      }
    } else if (!tethers.size) clearInterval(spreadTimer);
  }, 250);
  // 확산은 다른 스킬을 써도 끊기지 않는다(원작). 챔피언 교체 때만 _champInterval이 정리한다.
  void spreadTimer;
};
const R_BLIGHT_TIMES = [0.65, 1.2, 1.75]; // 227차: R 속박 중 오한이 붙는 시각(위키)

// 충전 취소(발사 없음) - 마나 50% 반환. 최대 유지 시간 초과와 94차부터 행동 불가(기절 등)로 끊겼을 때 쓴다.
CharacterController.prototype._varusCancelQCharge = function() {
  const q = this._champData().Q;
  const charge = this._varus.qCharge; if (!charge) return;
  this._varus.qCharge = null;
  clearStatus(this, 'varusQ_chargeSlow');
  _vrLolStop(this, 'qCh'); _vrLolStop(this, 'qCh2'); _vrLolStop(this, 'qWc');
  this.mp = Math.min(this.maxMp, this.mp + (charge.manaPaid || 0) * (q.holdTimeoutManaRefundPercent || 50) / 100);
  updateBars(this);
  if (this.currentActionKey === 'varusQCharge') { this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = false; }
  if (this.state !== STATE.MOVE && !isCrowdControlled(this)) this._resumeAfterAction();
};
// 챔피언 전용 매 프레임 훅 - character_controller.js update() 맨 끝에서 챔피언과 무관하게 항상 호출된다(_ezrealUpdate/_ahriUpdate와 같은 관례).
CharacterController.prototype._varusUpdate = function(dt) {
  if (this.championId !== 'varus' || !this._varus) return;
  this._varusLvTick(dt);
  if (typeof varusLolVfxTick === 'function') varusLolVfxTick(this); // 227차: 애니메이션 이벤트(평타 화살 끝 빛·R 손)
  this._varusTickBlightFx();
  // 94차(원작): 충전 중 행동 불가가 걸리면 화살이 나가지 않고 충전이 취소된다(마나 50% 반환). 예전엔 그 자리에서 발사됐다.
  if (this._varus.qCharge && isCrowdControlled(this)) { this._varusCancelQCharge(); return; }
  // 28차: 충전 중 조준 방향은 커서를 따라가고, 서 있으면 바루스도 그쪽을 바라본다(움직이는 중에는 이동 방향).
  const charge = this._varus.qCharge;
  const p = (typeof lastGroundPoint !== 'undefined') ? lastGroundPoint : null;
  if (charge && p) {
    const d = new THREE.Vector3().subVectors(p, this.root.position).setY(0);
    if (d.lengthSq() > 1e-6) {
      charge.dir.copy(d.normalize());
      if (this.state !== STATE.MOVE) this.faceDirectionInstant(charge.dir);
    }
  }
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.varus = {
  // 기본 공격마다 패시브(살아있는 복수) 램프 갱신 + W(오한의 화살통) 추가 마법 피해/오한 적용.
  onHit(c, target) { c._varusOnBasicAttackHit(target); },
  attackProjectileFx(c, proj) { if (typeof c._varusBasicAttackFx === 'function') c._varusBasicAttackFx(proj); }, // 227차
};
// 227차: 평타 화살·적중 - W를 배웠으면 보라 꼬리가 더 진한 화살(원작 이름표 Varus_BA_W_Mis)
CharacterController.prototype._varusBasicAttackFx = function(proj) {
  if (!proj || !_vrLolProjectile(this, proj, (this.skillLevels.W || 0) >= 1 ? 'Varus_Base_BA_W_Mis' : 'Varus_Base_BA_mis')) return;
  const onHit = proj.onHit, self = this;
  proj.onHit = function(t) { const r = onHit ? onHit.apply(this, arguments) : undefined; if (t) _vrLolPlay(self, 'Varus_Base_BA_hit', 'fixed', { position: _vrHitPos(t) }); return r; };
};

// 196차: 캐릭터 본체(character_controller.js) 안의 바루스 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.varus = {
  maxAttackSpeed(c) { return (c._varus && c._varus.lv && c._varus.lv.until > performance.now()) ? 3.33 : 0; }, // 패시브(살아있는 복수) 중 공격 속도 상한 3.33(원작)
  update(c, dt) { c._varusUpdate(dt); },
  // 197차: 사망·귀환 처리(controller_lifecycle.js)에서 옮겨 왔다.
  blocksRecall(c) { return !!(c._varus && c._varus.qCharge); }, // Q 충전 중에는 귀환을 시작하지 않는다(94차)
  // Q 충전 중 사망: 자동 발사 타이머는 공용 정리가 지우지만 qCharge가 남으면 부활 직후 Q가 "충전 중"으로 오인돼 즉시 발사됐다.
  // 패시브 램프(lv)도 초기화한다(부활 직후 이전 전투의 보너스 공격력이 남지 않도록).
  onDeath(c) {
    if (!c._varus) return;
    c._varusLolStopAll(); // 227차
    c._varus.qCharge = null;
    clearStatus(c, 'varusQ_chargeSlow');
    c._varus.lv = { target: null, rampStartAt: 0, lastHitAt: 0 };
    c.bonusAD = 0;
  },
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 평타는 Attack1/Attack2 2종뿐이다(bin의 VarusBasicAttack/VarusBasicAttack2). 대기는 varus_idle1(idle2~4는 감정 표현 변형),
// 이동은 Run(Run2와 용도 구분 자료 없음)으로 고정한다.
CHAMPION_ACTION_DATA_HOOKS.varus = {
  attackClips(resolver) { const v = actionDbClips('varus', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) { pinDbIdleMove(data, 'varus', resolver); },
};
