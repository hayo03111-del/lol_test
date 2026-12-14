/* ============================================================
   그웬(Gwen) 전투 로직 - 107차
   ------------------------------------------------------------
   쉔·럭스와 같은 패턴 - CharacterController.prototype 확장. 수치는 전부 champion_data.js의 gwen 항목
   (리그 오브 레전드 위키 Gwen 문서). 상태는 둘로 나눈다:
     this._gwen   - 평범한 값만(온라인 대전에서 참가자에게 그대로 보낸다 - NET_CHAMP_STATE_KEY). 시각 필드는 …At/…Until.
     this._gwenFx - 씬 메시·투사체·Set(보내지 않는다 - 안개 메시는 netMirror로 복제)

   원작 규칙(위키) 그대로:
   - 패시브(가위 난도질): 기본 공격 적중·Q 가운데·R 바늘이 대상 최대 체력 1%(+주문력 100당 0.6%) 추가 마법 피해.
     챔피언에게 준 그 피해의 67%만큼 회복(한 번에 12~40 + 주문력 7%까지). 체력 40% 미만 미니언에게 8~30 추가. 구조물 제외.
   - Q(싹둑싹둑!): 평타 적중마다 가위질 중첩(최대 4, 6초). 0.5초 동안 최소 2번(첫 0.13초·마지막 0.5초) + 중첩마다 1번 더 자른다.
     범위는 사다리꼴(뒤 50 ~ 앞 465, 폭 75 → 360) ∩ 원(뒤 50 중심, 515) 또는 그웬 몸. 가운데(폭 25)는 피해의 50%가 고정 피해 +
     패시브. 미니언에게 80%, 체력 20% 미만 미니언은 첫 타에 처치.
   - W(신성한 안개): 4초 동안 반경 480 안개. 안의 그웬은 유체화·방어력·마법 저항력 22~30(+주문력 7%) 증가, 안개 밖의 적
     (포탑 제외)에게 대상으로 지정되지 않는다(피해도 받지 않는다). 0.5초 뒤 한 번 다시 써서 안개를 부를 수 있고, 처음으로
     안개를 떠나려 하면 저절로 다시 쓴다(안개는 그웬 너머 75로 속도 2000). 그다음 안개를 떠나면 효과가 끝난다(Data Dragon 설명).
     재사용 대기시간은 효과가 끝난 뒤 돈다.
   - E(돌격가위): 350 지점으로 돌진(평타 초기화), 4초 동안 평타 공속 30~80%·사거리 +75·적중 시 15(+주문력 20%) 마법 피해.
     첫 적중이 재사용 대기시간 25~65%를 돌려준다. 다른 스킬 도중에도 쓰며 그 스킬을 끊지 않는다(Q 가위질은 그대로).
   - R(바느질): 1·3·5개 바늘(8초 안에 2번 재시전, 사이 1초). 바늘은 뒤 100에서 1350 날아가며 지나간 적 모두에게 피해 + 패시브,
     첫 바늘은 1.5초 둔화 40~60%, 같은 시전의 다음 바늘은 15~25%. 폭은 날아가며 240 → 30. 시전 중에도 움직일 수 있다.
   원작과 다른 점(명시): E 돌진 속도(800)는 위키에 없어 CommunityDragon 게임 데이터 값. 안개가 멀리 떨어지면 순간 이동하는
   거리(1000)도 추정. 안개 밖에서 이미 날아오던 미니언 투사체도 막는다(원작은 미니언 투사체는 맞는다).
   ============================================================ */

// 161차: 원작 형식 이펙트(gwen_lol_vfx.js) - 읽혔으면 true, 못 읽었으면 예전 단순 도형을 그린다
function _gwenLolPlay(c, name, at, opts) { return typeof gwenLolPlay === 'function' && gwenLolPlay(c, name, at, opts); }
function _gwenLolOn() { return typeof gwenLolVfxActive === 'function' && gwenLolVfxActive(); }
function _gwenLolStop(c, key, hard) { if (typeof gwenLolStop === 'function') gwenLolStop(c, key, hard); }
const GWEN_LOL_MIST_RADIUS = 370; // 161차: 원작 안개 이펙트의 반경(게임 데이터 GwenW ZoneRadius)
const GWEN_SNIP_CLOSE_SEC = 0.165; // GLB Spell1_0·Spell1_B·Spell1_C에서 가위 날이 닫히는 시각(뼈 각도로 잰 값)
CharacterController.prototype._gwenIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._gwenLevelLerp = function(at1, at18) {
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  return at1 + (at18 - at1) * (lvl - 1) / 17;
};
CharacterController.prototype._gwenAimDir = function(mouseWorldPoint) {
  const dir = mouseWorldPoint
    ? new THREE.Vector3(mouseWorldPoint.x - this.root.position.x, 0, mouseWorldPoint.z - this.root.position.z)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion).setY(0);
  return dir.normalize();
};
CharacterController.prototype._gwenHealSelf = function(amount) {
  if (!(amount > 0) || !(this.hp > 0)) return;
  this.hp = Math.min(this.maxHp, this.hp + amount * (typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(this) : 1));
  updateBars(this);
};
CharacterController.prototype._gwenSpellTarget = function(u) {
  return !!u && u.hp > 0 && !u.isStructure && !u.isWard && !u.isUntargetable && !(typeof canRealmInteract === 'function' && !canRealmInteract(this, u));
};

/* ---------------- 패시브 - 가위 난도질 ---------------- */
// fromAttack: 기본 공격 적중(평타 추가 피해로 분류) / 아니면 스킬(Q 가운데·R 바늘)
CharacterController.prototype._gwenPassiveProc = function(target, fromAttack) {
  if (!target || !(target.hp > 0) || target.isStructure || target.isWard) return 0;
  const p = this._champData().passive, ap = this.stats.abilityPower || 0;
  let raw = (target.maxHp || 0) * (p.maxHpPercent + p.maxHpPercentPer100Ap * ap / 100) / 100;
  if (target.isMinion && target.hp < (target.maxHp || 0) * p.minionLowHpThreshold) raw += this._gwenLevelLerp(p.minionBonusAt1, p.minionBonusAt18);
  const dealt = applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1,
    isBasicAttack: !!fromAttack, isOnHitBonus: !!fromAttack, isAbility: !fromAttack, source: this }) || 0;
  if (target.isChampion && dealt > 0) {
    const cap = this._gwenLevelLerp(p.healCapAt1, p.healCapAt18) + p.healCapApRatio * ap;
    this._gwenHealSelf(Math.min(cap, dealt * p.healPercentVsChampions / 100));
  }
  return dealt;
};
// controller_combat.js _onBasicAttackHit()에서: 가위질 중첩 + 패시브 + E 강화 평타
CharacterController.prototype._gwenOnBasicAttackHit = function(target) {
  const s = this._gwen;
  if (!s || !target || target.isWard) return;
  const now = performance.now(), d = this._champData();
  if (!target.isStructure) {
    s.snips = Math.min(d.Q.maxStacks, ((s.snipsUntil || 0) > now ? s.snips : 0) + 1);
    s.snipsUntil = now + d.Q.stackDurationSec * 1000;
    this._gwenPassiveProc(target, true);
    // 161차: 평타 적중(원작 BA_Impact01~03 번갈아) - 휘두름·가위 궤적은 애니메이션 이벤트(gwenLolVfxTick)
    const n = (this._gwenFx.baN = ((this._gwenFx.baN || 0) % 3) + 1);
    _gwenLolPlay(this, 'Gwen_Base_BA_Impact0' + n, 'unit', { unit: target });
  }
  if ((s.eUntil || 0) > now && target.hp > 0 && !target.isStructure) {
    _gwenLolPlay(this, 'Gwen_Base_E_Impact01', 'unit', { unit: target }); // 161차: E 강화 평타 적중
    applyDamage(target, { rawDamage: d.E.onHitDamage + d.E.onHitApRatio * (this.stats.abilityPower || 0), damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
  }
  if ((s.eUntil || 0) > now && s.eRefundPending) { // 지속 시간 안의 첫 적중이 E 재사용 대기시간을 돌려준다
    s.eRefundPending = false;
    const total = (this._gwenFx && this._gwenFx.eCdTotal) || 0;
    if (this.cooldowns.E > 0 && total > 0) this.cooldowns.E = Math.max(0, this.cooldowns.E - total * skillVal(d.E.cdRefundPercentByLevel, s.eLvl || 1) / 100);
  }
};

/* ---------------- Q - 싹둑싹둑! ---------------- */
// 판정: 사다리꼴(뒤 backOffset ~ 앞 length-backOffset, 폭 nearWidth → farWidth) ∩ 원(뒤 backOffset 중심, circleRadius), 또는 그웬 몸.
// 가운데(폭 centerWidth 직사각형)에 닿으면 center. 대상의 판정 반경만큼 여유(가장자리 판정).
CharacterController.prototype._gwenQHits = function(origin, dir) {
  const q = this._champData().Q, out = [];
  const back = q.backOffset, front = q.length - q.backOffset;
  const cx = origin.x - dir.x * lolRangeToWorld(back), cz = origin.z - dir.z * lolRangeToWorld(back);
  const myR = getCollisionRadius(this);
  for (const u of getAllEnemyUnits()) {
    if (!this._gwenSpellTarget(u)) continue;
    const p = getWorldPosition(u); if (!p) continue;
    const r = getCollisionRadius(u), rL = worldDistanceToLol(r);
    const dx = p.x - origin.x, dz = p.z - origin.z;
    const along = worldDistanceToLol(dx * dir.x + dz * dir.z);
    const lateral = worldDistanceToLol(Math.abs(-dx * dir.z + dz * dir.x));
    const inLength = along >= -back - rL && along <= front + rL;
    const t = Math.max(0, Math.min(1, (along + back) / q.length));
    const inTrap = inLength && lateral <= (q.nearWidth + (q.farWidth - q.nearWidth) * t) / 2 + rL;
    const inCircle = Math.hypot(p.x - cx, p.z - cz) <= lolRangeToWorld(q.circleRadius) + r;
    const inBody = Math.hypot(dx, dz) <= myR + r;
    if (!((inTrap && inCircle) || inBody)) continue;
    out.push({ unit: u, center: inLength && lateral <= q.centerWidth / 2 + rL });
  }
  return out;
};
CharacterController.prototype._gwenCastQ = function(mouseWorldPoint, free = false) {
  if (!this._gwenIsAlive() || isSilenced(this) || isCrowdControlled(this) || this._gwen.q) return;
  const q = this._champData().Q;
  const dir = this._gwenAimDir(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  const s = this._gwen, now = performance.now();
  const stacks = (s.snipsUntil || 0) > now ? (s.snips || 0) : 0;
  s.snips = 0; s.snipsUntil = 0;
  const cast = { serial: (this._gwenFx.qSerial = (this._gwenFx.qSerial || 0) + 1), dirX: dir.x, dirZ: dir.z, lvl: Math.max(1, this.skillLevels.Q || 1), stacks };
  s.q = cast;
  this._gwenFx.qMinionHit = new Set(); // 미니언 처치 판정은 "첫 피해"에서만
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'gwenQ'; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE.Q_CAST);
  // 161차: 첫 가위질(원작 Q_ATK_Q1 - 날이 벌어졌다가 0.12초에 닫힌다: 첫 판정 0.13초와 맞는다)
  _gwenLolPlay(this, 'Gwen_Base_Q_ATK_Q1', 'follow', { dir });
  // 가위질 시각: 첫 0.13초, 중첩 수만큼 0.45·0.4·0.35·0.23초, 마지막(강한 가위질)은 시전 끝(위키).
  const closes = [q.firstSnipSec, ...q.bonusSnipTimesSec.slice(0, stacks).sort((a, b) => a - b), q.castTimeSec];
  // 동작: GLB의 가위질 클립은 시작 0.165초에 날이 닫힌다(Spell1_0 첫 가위질, Spell1_B 추가 가위질, Spell1_C 마지막 - 닫힌 채 마무리).
  // 가위질마다 다음 클립을 이어 붙이고, 닫히는 순간이 판정 시각에 오게 속도를 맞춘다(예전엔 Spell1_0 하나뿐이라 가위가 한 번만 닫혔다).
  this.playFirstAvailable(['Spell1_0'], { loop: THREE.LoopOnce, fade: 0.04, clampWhenFinished: true, timeScale: GWEN_SNIP_CLOSE_SEC / closes[0] });
  closes.forEach((t, idx) => {
    const final = idx === closes.length - 1;
    const timer = this._champTimeout(() => {
      this._gwenQSnip(cast, final, idx);
      if (this.currentActionKey !== 'gwenQ' || this._dashState) return;
      if (!final) {
        const gap = Math.max(0.03, closes[idx + 1] - t);
        this.playFirstAvailable([idx + 1 === closes.length - 1 ? 'Spell1_C.anm' : 'Spell1_B'], { loop: THREE.LoopOnce, fade: 0.02, clampWhenFinished: true, timeScale: GWEN_SNIP_CLOSE_SEC / gap });
      } else if (this.currentAction) this.currentAction.timeScale = 1; // 닫힌 뒤 마무리는 제 속도로
    }, t * 1000);
    if (final) this._actionTimers.push(timer);
  });
  const fin = this._champTimeout(() => {
    if (this._gwen && this._gwen.q === cast) this._gwen.q = null;
    if (this.currentActionKey !== 'gwenQ') return;
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this._dashState) { this.currentActionKey = 'gwenE'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false; return; } // Q 도중 쓴 E 돌진이 아직 진행 중
    if (this.pendingMove || this.pendingCast || this.attackOrderActive) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, q.castTimeSec * 1000 + 5);
  this._actionTimers.push(fin);
  const done = this._champTimeout(() => {
    if (this.currentActionKey === 'gwenQ') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, (q.castTimeSec + 0.45) * 1000);
  this._actionTimers.push(done);
  debugSkillHit('Gwen Q(싹둑싹둑!)', this, { stacks, snips: closes.length });
};
CharacterController.prototype._gwenQSnip = function(cast, final, idx = 0) {
  if (this.championId !== 'gwen' || !this._gwenIsAlive() || !this._gwen || this._gwen.q !== cast || this.currentActionKey !== 'gwenQ') return; // 기절 등으로 끊기면 남은 가위질은 없다
  const q = this._champData().Q, ap = this.stats.abilityPower || 0;
  const raw = final ? skillVal(q.finalDamageByLevel, cast.lvl) + q.finalApRatio * ap : skillVal(q.snipDamageByLevel, cast.lvl) + q.snipApRatio * ap;
  const dir = new THREE.Vector3(cast.dirX, 0, cast.dirZ);
  const minionHit = this._gwenFx.qMinionHit || (this._gwenFx.qMinionHit = new Set());
  // 161차: 추가 가위질은 Q_ATK_Q3_Mini(0.05초에 닫힘), 마지막 강한 가위질은 Q_ATK_Q2(바닥 자국·빛), 맞은 대상마다 Q_Impact
  const lolFx = final ? _gwenLolPlay(this, 'Gwen_Base_Q_ATK_Q2', 'follow', { dir }) : idx > 0 ? _gwenLolPlay(this, 'Gwen_Base_Q_ATK_Q3_Mini', 'follow', { dir }) : _gwenLolOn();
  for (const { unit: u, center } of this._gwenQHits(this.root.position, dir)) {
    if (lolFx) _gwenLolPlay(this, final || center ? 'Gwen_Base_Q_Impact02' : 'Gwen_Base_Q_Impact01', 'unit', { unit: u });
    if (u.isMinion && !minionHit.has(u)) {
      minionHit.add(u);
      if (u.hp < (u.maxHp || 0) * q.minionExecuteThreshold) { // 체력 20% 미만 미니언은 첫 피해에 처치(위키)
        applyDamage(u, { rawDamage: (u.maxHp || 1000) * 10, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
        continue;
      }
    }
    const dmg = raw * (u.isMinion ? q.minionDamageMultiplier : 1);
    const trueShare = center ? dmg * q.trueDamageConversion : 0;
    applyDamage(u, { rawDamage: dmg - trueShare, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
    if (center && u.hp > 0) {
      applyDamage(u, { rawDamage: trueShare, damageType: DAMAGE_TYPE.TRUE, isCritical: false, critMultiplier: 1, isAbility: true, isAoE: true, source: this });
      this._gwenPassiveProc(u, false);
    }
  }
  if (!lolFx && typeof vfx !== 'undefined') {
    const at = this.root.position.clone().addScaledVector(dir, lolRangeToWorld(final ? 300 : 220)).add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0));
    vfx.spawn('hit', at, undefined, { color: final ? 0xd9f4ff : 0x9fdcff });
  }
};

/* ---------------- W - 신성한 안개 ---------------- */
function gwenMistActive(gwen) {
  const z = gwen && gwen._gwen && gwen._gwen.mist;
  return !!z && gwen.hp > 0 && performance.now() < (z.activeUntil || 0);
}
// 그웬이 자기 안개 안에 있는가(안개가 그웬에게 날아가는 중이면 안에 있는 것으로 친다)
function gwenInsideMist(gwen) {
  if (!gwenMistActive(gwen)) return false;
  const z = gwen._gwen.mist, p = getWorldPosition(gwen);
  return !!z.moveTo || Math.hypot(p.x - z.x, p.z - z.z) <= lolRangeToWorld(CHAMPION_DATA.gwen.W.radius);
}
// observer(적)가 안개 밖에 있어서 그웬을 대상으로 지정할 수 없는가 - 포탑·구조물은 예외(위키)
function gwenMistHides(target, observer) {
  if (!target || target.championId !== 'gwen' || !observer || observer === target) return false;
  if (observer.isTurret || observer.isStructure) return false;
  if (observer.team && target.team && observer.team === target.team) return false;
  if (!gwenInsideMist(target)) return false;
  const op = getWorldPosition(observer); if (!op) return false;
  const z = target._gwen.mist;
  return Math.hypot(op.x - z.x, op.z - z.z) > lolRangeToWorld(CHAMPION_DATA.gwen.W.radius);
}
// 공용 피해 진입점(applyDamage)에서: 안개 안의 그웬은 안개 밖 적의 피해를 받지 않는다(이미 걸린 지속 피해는 들어간다)
function gwenMistBlocksDamage(target, result) {
  if (!target || target.championId !== 'gwen' || !result || result.isStatusTick) return false;
  const src = typeof resolveDamageSource === 'function' ? resolveDamageSource(result.source, target) : result.source;
  // 위키: 안개 밖 "챔피언"이 그웬을 노린 투사체는 사라지지만, 미니언·몬스터가 이미 쏜 투사체는 그대로 맞는다. 미니언이 새로 노리는 것은
  // 표적 선택(isValidChampionTarget 등)에서 막는다 - 여기서는 챔피언(과 챔피언이 쏜 것)의 피해만 막는다.
  if (!src || src.isMinion || !(src.isChampion || typeof src.championId === 'string')) return false;
  return gwenMistHides(target, src);
}
CharacterController.prototype._gwenMistResist = function() {
  const s = this._gwen;
  if (!s || !s.wInside) return 0;
  const w = this._champData().W;
  return skillVal(w.bonusResistByLevel, Math.max(1, (s.mist && s.mist.lvl) || this.skillLevels.W || 1)) + w.bonusResistApRatio * (this.stats.abilityPower || 0);
};
CharacterController.prototype._gwenCastW = function(mouseWorldPoint, free = false) {
  if (!this._gwenIsAlive()) return;
  const s = this._gwen, w = this._champData().W, now = performance.now();
  if (s.mist && gwenMistActive(this)) { // 재사용: 안개를 부른다(한 번, 0.5초 뒤부터)
    if (s.mist.recastUsed) { showSkillToast('W - 안개는 이미 한 번 불렀습니다'); return; }
    if (now < (s.mist.recastAt || 0)) return;
    this._gwenRecastW(this.root.position);
    return;
  }
  if (isSilenced(this) || isCrowdControlled(this)) return;
  if (!this._payCost('W', free)) return;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  this.cooldowns.W = 0; // 재사용 대기시간은 효과가 끝난 뒤(위키 cdstart post-effect)
  const p = this.root.position;
  s.mist = { x: p.x, z: p.z, lvl, activeUntil: now + w.durationSec * 1000, recastAt: now + w.recastDelaySec * 1000, recastUsed: false, moveTo: null, cdSec: free ? 0 : skillVal(w.cooldown, lvl) };
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  // 161차: 안개(원작 W_MistArea - 팔각 안개 막·테두리 실·바닥 빛)는 안개 중심을 따라가고, 시전 소용돌이(W_GlobalVisual_01)는 그웬에
  //   원작 안개 모양은 반경 370(게임 데이터 ZoneRadius·공식 W1 영상)으로 만들어 두고, 판정 반경(w.radius)에 맞춰 늘린다 - 보이는 안개 = 판정 범위.
  if (_gwenLolPlay(this, 'Gwen_Base_W_MistArea', 'mist', { key: 'wMist', scale: w.radius / GWEN_LOL_MIST_RADIUS })) _gwenLolPlay(this, 'Gwen_Base_W_GlobalVisual_01', 'unit', { key: 'wCast', stopAfter: 1 });
  this._gwenTickMist(0);
  debugSkillHit('Gwen W(신성한 안개)', this, { radius: w.radius });
};
// 안개를 point 너머 75로 부른다(원작 - 옛 중심에서 point를 지나는 직선 위)
CharacterController.prototype._gwenRecastW = function(point) {
  const z = this._gwen && this._gwen.mist;
  if (!z || z.recastUsed) return false;
  const w = this._champData().W;
  const dx = point.x - z.x, dz = point.z - z.z, d = Math.hypot(dx, dz), over = lolRangeToWorld(w.recastOvershoot);
  z.moveTo = d > 1e-6 ? { x: point.x + dx / d * over, z: point.z + dz / d * over } : { x: point.x, z: point.z };
  z.recastUsed = true;
  _gwenLolPlay(this, 'Gwen_Base_W_Mist_MovingCast', 'mist', { key: 'wMove', stopAfter: 1.5, scale: w.radius / GWEN_LOL_MIST_RADIUS }); // 161차: 안개를 부를 때 모서리 바늘·실
  return true;
};
CharacterController.prototype._gwenEndMist = function() {
  const s = this._gwen; if (!s || !s.mist) return;
  const z = s.mist; s.mist = null;
  // 161차: 안개가 걷힌다(원작 W_MistArea_DecayVis) - 지속 막은 바로 지운다(바닥 빛 입자가 9초짜리라 그냥 두면 오래 남는다)
  if (_gwenLolOn()) {
    _gwenLolStop(this, 'wMist', true); _gwenLolStop(this, 'wMove', true); _gwenLolStop(this, 'wUnt', false);
    if (this._gwenIsAlive()) _gwenLolPlay(this, 'Gwen_Base_W_MistArea_DecayVis', 'fixed', { position: new THREE.Vector3(z.x, this.root.position.y, z.z), scale: this._champData().W.radius / GWEN_LOL_MIST_RADIUS });
  }
  if (z.cdSec > 0) this.cooldowns.W = abilityHasteCooldown(this, z.cdSec, 'W');
  clearStatus(this, 'gwenW_ghost');
  if (s.wInside) { s.wInside = false; if (typeof this.recomputeStats === 'function') this.recomputeStats(); }
};
CharacterController.prototype._gwenEnsureMistMesh = function() {
  const fx = this._gwenFx;
  if (fx.mist || typeof scene === 'undefined') return fx.mist || null;
  const r = lolRangeToWorld(CHAMPION_DATA.gwen.W.radius);
  const g = new THREE.Group(); g.name = 'gwenHallowedMist';
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = -Math.PI / 2; g.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.96, r, 64), new THREE.MeshBasicMaterial({ color: 0xeaf6ff, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.002; g.add(ring);
  scene.add(g);
  fx.mist = g;
  return g;
};
CharacterController.prototype._gwenTickMist = function(dt) {
  const s = this._gwen, w = this._champData().W, now = performance.now();
  const z = s.mist;
  if (z && (!this._gwenIsAlive() || now >= z.activeUntil)) { this._gwenEndMist(); return this._gwenTickMist(dt); }
  if (!z) {
    if (s.wInside) { s.wInside = false; if (typeof this.recomputeStats === 'function') this.recomputeStats(); }
    if (this._gwenFx.mist) this._gwenFx.mist.visible = false;
    return;
  }
  if (z.moveTo) { // 안개가 그웬 쪽으로(속도 2000, 너무 멀면 순간 이동)
    const dx = z.moveTo.x - z.x, dz = z.moveTo.z - z.z, d = Math.hypot(dx, dz), step = lolRangeToWorld(w.mistSpeed) * dt;
    if (d <= step || d > lolRangeToWorld(w.teleportBeyond)) { z.x = z.moveTo.x; z.z = z.moveTo.z; z.moveTo = null; }
    else { z.x += dx / d * step; z.z += dz / d * step; }
  }
  const me = this.root.position;
  const inside = Math.hypot(me.x - z.x, me.z - z.z) <= lolRangeToWorld(w.radius);
  if (!inside && !z.moveTo) {
    if (!z.recastUsed) this._gwenRecastW(me); // 처음으로 안개를 떠나려 하면 저절로 다시 쓴다
    else { this._gwenEndMist(); return this._gwenTickMist(dt); } // 그다음에 떠나면 효과가 끝난다
  }
  const covered = gwenInsideMist(this);
  if (covered) applyStatus(this, { id: 'gwenW_ghost', type: 'GHOST', duration: 0.25, value: 1, source: this });
  if (covered !== !!s.wInside) {
    s.wInside = covered; if (typeof this.recomputeStats === 'function') this.recomputeStats();
    if (covered) _gwenLolPlay(this, 'Gwen_Base_W_Untarget_01', 'unit', { key: 'wUnt' }); else _gwenLolStop(this, 'wUnt', false); // 161차: 안개 안(대상 지정 불가) 표시
  }
  const lolOn = _gwenLolOn(); // 161차: 원작 안개가 나오면 예전 원판·고리는 숨긴다
  const mesh = lolOn ? this._gwenFx.mist : this._gwenEnsureMistMesh();
  if (mesh) {
    mesh.position.set(z.x, me.y + 0.03, z.z);
    mesh.visible = !lolOn;
    if (typeof netMirror === 'function') netMirror(mesh);
  }
};

/* ---------------- E - 돌격가위 ---------------- */
CharacterController.prototype._gwenRangeBonusLol = function() {
  const s = this._gwen;
  return s && (s.eUntil || 0) > performance.now() ? this._champData().E.bonusRange : 0;
};
CharacterController.prototype._gwenCastE = function(mouseWorldPoint, free = false) {
  if (!this._gwenIsAlive() || isCrowdControlled(this) || isRooted(this) || this._dashState) return;
  const e = this._champData().E, s = this._gwen;
  const from = this.root.position.clone();
  const dir = this._gwenAimDir(mouseWorldPoint);
  const want = mouseWorldPoint ? Math.hypot(mouseWorldPoint.x - from.x, mouseWorldPoint.z - from.z) : lolRangeToWorld(e.range);
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  this._gwenFx.eCdTotal = this.cooldowns.E || 0;
  // 기본 공격 도중이면 그 공격은 끊는다(Q·R 같은 스킬은 끊지 않는다 - 위키)
  const inAttack = !!this.currentActionKey && (this.currentActionKey.startsWith('attack') || this.currentActionKey === 'crit');
  if (inAttack) { this._clearActionTimers(); this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = false; }
  const travel = Math.min(lolRangeToWorld(e.range), want); // 최소 거리 없음, 사거리 밖이면 최대
  let to = from.clone().addScaledVector(dir, travel);
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) to = howlingAbyssMap.clampPosition(to);
  to.y = from.y;
  // 안개 안에서 돌진해 밖으로 나가면 안개가 돌진 끝 지점으로 온다(위키)
  if (s.mist && gwenMistActive(this) && !s.mist.recastUsed && Math.hypot(to.x - s.mist.x, to.z - s.mist.z) > lolRangeToWorld(this._champData().W.radius)) this._gwenRecastW(to);
  this.faceDirectionInstant(dir);
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  const duringQ = this.currentActionKey === 'gwenQ';
  if (!duringQ) {
    this._clearActionTimers();
    this.currentActionKey = 'gwenE'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
    this.targetPos = null; this.isChasing = false;
    this.setState(STATE.E_CAST);
  }
  const dist = worldDistanceToLol(getHorizontalDistance(from, to));
  // 돌진 속도 = 800 + 이동 속도(게임 데이터 DashSpeed 800에 이동 속도를 더하는 방식 - 쉔 E와 같은 해석). 800만 쓰면 350 돌진이 0.44초로
  // GLB 돌진 동작(0.27초)보다 훨씬 느려 굼뜨게 느껴졌다. 돌진 동작은 돌진 시간에 맞춰 늘이거나 줄인다.
  const speed = e.dashSpeed + e.dashSpeedMsRatio * worldDistanceToLol(getFinalMoveSpeed(this.stats));
  const duration = Math.max(0.05, dist / speed);
  if (!duringQ) {
    const clip = this.findAnimation('Spell3_Dash');
    this.playFirstAvailable(['Spell3_Dash'], { loop: THREE.LoopOnce, fade: 0.03, clampWhenFinished: true, timeScale: clip ? clip.duration / duration : 1 });
  }
  _gwenLolPlay(this, 'Gwen_Base_E_DashVisual', 'follow', { dir, stopAfter: duration + 0.1 }); // 161차: 돌진 끈·잔상
  this._dashState = { from, to, duration, elapsed: 0, faceDir: dir.clone(),
    onArrive: () => {
      if (this.championId !== 'gwen' || !this._gwen) return;
      const now = performance.now();
      this._gwen.eUntil = now + e.buffDurationSec * 1000; this._gwen.eLvl = lvl; this._gwen.eRefundPending = true;
      applyStatus(this, { id: 'gwenE_as', type: 'AS_BUFF', duration: e.buffDurationSec, value: skillVal(e.bonusAttackSpeedPercentByLevel, lvl) / 100, source: this });
      // 161차: 착지(원작 E_End_Buff_Cast) + 강화 지속 동안 가위에 도는 빛(E_ATKSPD_Buff)
      if (_gwenLolPlay(this, 'Gwen_Base_E_End_Buff_Cast', 'unit', { stopAfter: 1 })) _gwenLolPlay(this, 'Gwen_Base_E_ATKSPD_Buff', 'model', { key: 'eBuff', stopAfter: e.buffDurationSec });
      if (this.currentActionKey === 'gwenE') {
        this.currentActionKey = null; this.currentPhase = null; this.setState(STATE.IDLE);
        // 이동·공격 명령이 있으면 바로 이어 간다(평타 초기화 - 착지하자마자 강화 평타). 아무 명령도 없을 때만 착지 동작.
        const busy = !!(this.pendingMove || this.targetPos || this.pendingCast || (this.attackOrderActive && this.currentTarget && this.currentTarget.hp > 0));
        if (!busy) this.playFirstAvailable(['Spell3_Into_IDLE'], { loop: THREE.LoopOnce, fade: 0.08, clampWhenFinished: true });
        this._resumeAfterAction();
      }
    } };
  debugSkillHit('Gwen E(돌격가위)', this, { dist: Math.round(dist) });
};

/* ---------------- R - 바느질 ---------------- */
CharacterController.prototype._gwenCastR = function(mouseWorldPoint, free = false) {
  if (!this._gwenIsAlive() || isSilenced(this) || isCrowdControlled(this)) return;
  const s = this._gwen, rd = this._champData().R, now = performance.now();
  const dir = this._gwenAimDir(mouseWorldPoint);
  if (s.r && now < (s.r.windowUntil || 0) && s.r.casts < 3) { // 재시전(비용 없음, 사이 고정 1초)
    if (now < (s.r.nextAt || 0)) return;
    s.r.casts += 1;
    s.r.windowUntil = now + rd.recastWindowSec * 1000;
    s.r.nextAt = now + rd.recastLockoutSec * 1000;
    const idx = s.r.casts - 1, lvl = s.r.lvl;
    if (s.r.casts >= 3) s.r = null;
    this._gwenFireR(idx, dir, lvl);
    return;
  }
  if (!this._payCost('R', free)) return;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  s.r = { casts: 1, lvl, windowUntil: now + rd.recastWindowSec * 1000, nextAt: now + rd.recastLockoutSec * 1000 };
  this._gwenFireR(0, dir, lvl);
};
// idx번째 시전(0·1·2): 시전 0.25초 시점의 그웬 위치(뒤 100)에서 정해진 시각마다 바늘을 같은 직선으로 날린다.
CharacterController.prototype._gwenFireR = function(idx, dir, lvl) {
  const rd = this._champData().R;
  if (!this.currentActionKey && !this._dashState && !this.targetPos) this.playFirstAvailable([idx === 0 ? 'Spell4_0' : 'Spell4.anm'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  this.faceDirectionInstant(dir);
  // 161차: 시전(원작 R_Cast01~03 - 손에서 실을 감아 뽑는다) + 남은 재시전 표시(R_BonusNeedles 버프: 1번째 뒤 3개, 2번째 뒤 5개)
  if (_gwenLolPlay(this, 'Gwen_Base_R_Cast0' + (idx + 1), 'follow', { dir })) {
    if (idx < 2) _gwenLolPlay(this, idx === 0 ? 'Gwen_Base_R_BonusNeedles_Buff01' : 'Gwen_Base_R_BonusNeedles02_Buff01', 'unit', { key: 'rBuff', stopAfter: rd.recastWindowSec });
    else _gwenLolStop(this, 'rBuff', false);
  }
  const slowed = new Set(); // 이 시전에서 이미 첫 둔화를 받은 대상
  const delays = rd.needleDelaysSec[idx] || rd.needleDelaysSec[0];
  let origin = null;
  const offsets = rd.needleVisualOffsetsLol[idx] || [0];
  delays.forEach((delay, n) => {
    this._champTimeout(() => {
      if (this.championId !== 'gwen' || !this._gwenIsAlive()) return; // 시전 도중 죽으면 남은 바늘은 나가지 않는다(위키)
      if (!origin) origin = this.root.position.clone().addScaledVector(dir, -lolRangeToWorld(rd.backOffset)).add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0));
      this._gwenSpawnNeedle(origin, dir, lvl, slowed, offsets[n] || 0);
    }, delay * 1000);
  });
  debugSkillHit(`Gwen R(바느질) ${idx + 1}번째`, this, { needles: delays.length });
};
// 판정은 모두 가운데 직선, 보이는 바늘만 좌우로 벌려 그린다(위키: 보이는 출발점이 가운데에서 70·110 옆).
CharacterController.prototype._gwenSpawnNeedle = function(origin, dir, lvl, slowed, visualOffsetLol = 0) {
  const rd = this._champData().R;
  const proj = projectiles.spawn({
    from: origin.clone(), speed: lolRangeToWorld(rd.missileSpeed), color: 0xcfeaff, realmId: this.realmId, hidden: true,
    line: { dir: dir.clone(), maxDist: lolRangeToWorld(rd.range), halfWidth: lolRangeToWorld(rd.width) * 0.5, pierce: true,
      filter: (u) => this._gwenSpellTarget(u) },
    onHit: (u) => {
      if (this.championId !== 'gwen' || !u || !(u.hp > 0)) return;
      const raw = skillVal(rd.damageByLevel, lvl) + rd.apRatio * (this.stats.abilityPower || 0);
      applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isAbility: true, isUltimate: true, source: this });
      _gwenLolPlay(this, 'Gwen_Base_R_Impact_Target_Generic', 'unit', { unit: u }); // 161차
      if (u.hp > 0) this._gwenPassiveProc(u, false);
      if (u.hp > 0) {
        if (!slowed.has(u)) { slowed.add(u); applyStatus(u, { id: 'gwenR_slow', type: 'SLOW', duration: rd.slowDurationSec, value: skillVal(rd.slowPercentByLevel, lvl) / 100, source: this }); }
        else applyStatus(u, { id: 'gwenR_slow2', type: 'SLOW', duration: rd.slowDurationSec, value: skillVal(rd.subsequentSlowPercentByLevel, lvl) / 100, source: this });
      }
    },
  });
  this._gwenFx.needles.push(proj);
  // 161차: 원작 바늘(R_Missile - 가운데, R_Missile02 - 옆 바늘). 보이는 출발점만 옆으로 벌린 같은 직선을 같은 속도로 난다.
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(lolRangeToWorld(visualOffsetLol));
  const flySec = rd.range / rd.missileSpeed;
  if (_gwenLolPlay(this, visualOffsetLol ? 'Gwen_Base_R_Missile02' : 'Gwen_Base_R_Missile', 'path', { position: origin.clone().add(side), dir: dir.clone(), speed: lolRangeToWorld(rd.missileSpeed), length: lolRangeToWorld(rd.range), stopAfter: flySec })) return;
  if (typeof scene !== 'undefined') {
    const len = lolRangeToWorld(70), mesh = new THREE.Mesh(new THREE.CylinderGeometry(lolRangeToWorld(2), lolRangeToWorld(4), len, 6), new THREE.MeshBasicMaterial({ color: 0xdff4ff, transparent: true, opacity: 0.95, depthWrite: false }));
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    mesh.name = 'gwenNeedle';
    scene.add(mesh);
    this._gwenFx.needleViz.push({ proj, mesh, side });
  }
};
// 바늘 폭은 0.5초 날아갈 때마다 140씩 준다(240 → 30, 위키) - 매 프레임 투사체 판정 폭을 줄인다.
CharacterController.prototype._gwenTickNeedles = function() {
  const rd = this._champData().R, list = this._gwenFx.needles;
  const perLol = 140 / (rd.missileSpeed * 0.5);
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    if (!p || p.done || !p.line) { list.splice(i, 1); continue; }
    const widthLol = Math.max(rd.widthEnd, rd.width - perLol * worldDistanceToLol(p.line.traveled || 0));
    p.line.halfWidth = lolRangeToWorld(widthLol) * 0.5;
  }
  const viz = this._gwenFx.needleViz;
  for (let i = viz.length - 1; i >= 0; i--) {
    const v = viz[i];
    if (!v.proj || v.proj.done) { this._gwenDisposeNeedle(v); viz.splice(i, 1); continue; }
    v.mesh.position.copy(v.proj.mesh.position).add(v.side);
    if (typeof netMirror === 'function') netMirror(v.mesh);
  }
};
CharacterController.prototype._gwenDisposeNeedle = function(v) {
  if (!v || !v.mesh) return;
  if (v.mesh.parent) v.mesh.parent.remove(v.mesh);
  v.mesh.geometry.dispose(); v.mesh.material.dispose();
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._gwenUpdate = function(dt) {
  if (this.championId !== 'gwen' || !this._gwen) return;
  const s = this._gwen, now = performance.now();
  if (s.snips > 0 && (s.snipsUntil || 0) <= now) { s.snips = 0; s.snipsUntil = 0; }
  if (s.eUntil && s.eUntil <= now) { s.eUntil = 0; s.eRefundPending = false; }
  if (s.r && now >= (s.r.windowUntil || 0)) { s.r = null; _gwenLolStop(this, 'rBuff', false); }
  if (typeof gwenLolVfxTick === 'function') gwenLolVfxTick(this); // 161차: 원작 이펙트 읽기·애니메이션 이벤트(평타 휘두름·가위 궤적)
  if (s.q && this.currentActionKey !== 'gwenQ') s.q = null; // 끊긴 Q가 다음 Q를 막지 않게
  this._gwenTickMist(dt);
  this._gwenTickNeedles();
};
CharacterController.prototype._gwenOnDeath = function() {
  if (!this._gwen) return;
  this._gwenEndMist();
  const s = this._gwen;
  s.q = null; s.r = null; s.snips = 0; s.snipsUntil = 0; s.eUntil = 0; s.eRefundPending = false;
  _gwenLolStop(this, 'eBuff', false); _gwenLolStop(this, 'rBuff', false); // 161차
  if (this._gwenFx.mist) this._gwenFx.mist.visible = false;
};
CharacterController.prototype._gwenReset = function() {
  const fx = this._gwenFx;
  if (fx && fx.needleViz) for (const v of fx.needleViz) this._gwenDisposeNeedle(v);
  if (fx && fx.mist) {
    if (fx.mist.parent) fx.mist.parent.remove(fx.mist);
    fx.mist.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
  }
  this._gwenFx = { mist: null, needles: [], needleViz: [], qMinionHit: null, eCdTotal: 0, qSerial: 0 };
  this._gwen = { snips: 0, snipsUntil: 0, q: null, mist: null, wInside: false, eUntil: 0, eLvl: 1, eRefundPending: false, r: null };
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.gwen = {
  onHit(c, target) { c._gwenOnBasicAttackHit(target); }, // 107차: 가위 난도질·가위질 중첩·E 강화 평타
};

// 196차: 캐릭터 본체(character_controller.js) 안의 그웬 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.gwen = {
  bonusResists(c) { return c._gwenMistResist(); }, // 107차: W 안개 안 방어력·마법 저항력
  bonusAttackRangeLol(c) { return c._gwenRangeBonusLol(); }, // 107차: E 강화 평타 사거리 +75
  update(c, dt) { c._gwenUpdate(dt); },
  onDeath(c) { if (typeof c._gwenOnDeath === 'function') c._gwenOnDeath(); }, // 107차: 안개·재시전 창 정리(197차에 옮김)
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 107차: 이름에 idle/run/attack이 들어간 전환·변신·감정 표현 클립(Attack1_To_Idle, Attack1_Ult, Idle_In, Run_Haste 등)이 많아
// 자동 채점이 엉뚱한 것을 고를 수 있다 - DB에 적은 진짜 평타·대기·이동 클립으로 고정한다.
CHAMPION_ACTION_DATA_HOOKS.gwen = {
  attackClips(resolver) { const v = actionDbClips('gwen', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) { pinDbIdleMove(data, 'gwen', resolver); },
};
