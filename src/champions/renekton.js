// 190차: 원작 형식 이펙트(renekton_lol_vfx.js). 데이터를 못 읽으면 false - 예전 단순 이펙트를 쓴다.
const _renektonLol = (c, name, at, opts) => typeof renektonLolPlay === 'function' && renektonLolPlay(c, name, at, opts);
const _renektonLolStop = (c, key, hard) => { if (typeof renektonLolStop === 'function') renektonLolStop(c, key, hard); };
const _renektonFxPos = (u) => (getWorldPosition(u) || new THREE.Vector3()).clone();
const _renektonFxDir = (c, u) => { const d = new THREE.Vector3().subVectors(_renektonFxPos(u), c.root.position).setY(0); return d.lengthSq() > 1e-8 ? d.normalize() : null; };

// Extracted from CharacterController: _renektonData
CharacterController.prototype._renektonData = function() {  return CHAMPION_DATA.renekton; 
};

// Extracted from CharacterController: _renektonExtraAD
CharacterController.prototype._renektonExtraAD = function() {  return Math.max(0, this.stats.attackDamage - (computeChampionStats('renekton', this.champLevel)?.attackDamage || 0)); 
};

// Extracted from CharacterController: _renektonIsLowHp
CharacterController.prototype._renektonIsLowHp = function() {  return this.hp > 0 && this.hp / Math.max(1, this.maxHp) < 0.5; 
};

// Extracted from CharacterController: _renektonMarkCombat
CharacterController.prototype._renektonMarkCombat = function() { 
    if (this.championId !== 'renekton') return;
    const now = performance.now();
    this._renekton.lastCombatAt = now;
    this._renekton.nextRageDecayAt = 0; // 비전투 12초가 지나면 그때부터 0.25초마다 1씩 감소(PC 위키)
  
};

// Extracted from CharacterController: _renektonGainRage
CharacterController.prototype._renektonGainRage = function(amount, opts = {}) { 
    if (this.championId !== 'renekton' || amount <= 0) return 0;
    if (opts.empowered) return 0;
    let gain = amount * (this._renektonIsLowHp() ? 1.5 : 1);
    if (opts.capRemaining != null) gain = Math.min(gain, Math.max(0, opts.capRemaining));
    const before = this._renekton.rage;
    this._renekton.rage = Math.min(100, this._renekton.rage + gain);
    const actual = this._renekton.rage - before;
    if (actual > 0) updateBars(this);
    return actual;
  
};

// Extracted from CharacterController: _renektonMarkDamageDealt
CharacterController.prototype._renektonMarkDamageDealt = function(target) {  if (target && target.hp > 0) this._renektonMarkCombat(); 
};

// Extracted from CharacterController: _renektonPlay
CharacterController.prototype._renektonPlay = function(name, opts = {}) { 
    const clip = this.findAnimation(name);
    if (!clip) return null;
    return this.playFirstAvailable([name], opts);
  
};

// Extracted from CharacterController: _renektonFacePoint
CharacterController.prototype._renektonFacePoint = function(point) { 
    if (!point) return;
    const dir = new THREE.Vector3().subVectors(point, this.root.position).setY(0);
    if (dir.lengthSq() > 1e-8) this.faceDirectionInstant(dir.normalize());
  
};

// Extracted from CharacterController: _renektonFindLineHits
CharacterController.prototype._renektonFindLineHits = function(origin, dest, extraRange = 0) { 
    const dir = new THREE.Vector3().subVectors(dest, origin).setY(0);
    const len = dir.length();
    if (len < 1e-6) return [];
    dir.normalize();
    const hits = [];
    const halfWidth = lolRangeToWorld((CHAMPION_DATA.renekton.E.halfWidth || 45) + extraRange);
    for (const u of getAllEnemyUnits()) {
      const p = getWorldPosition(u);
      const r = getCollisionRadius(u);
      const v = new THREE.Vector3(p.x-origin.x,0,p.z-origin.z);
      const along = v.dot(dir);
      if (along < -r || along > len+r) continue;
      const lateral = Math.sqrt(Math.max(0, v.lengthSq() - along*along));
      if (lateral <= halfWidth+r) hits.push({unit:u, along});
    }
    hits.sort((a,b)=>a.along-b.along);
    return hits;
  
};

// Extracted from CharacterController: _renektonApplyQHit
CharacterController.prototype._renektonApplyQHit = function(target, empowered, rageTracker) { 
    if (!target || target.hp <= 0) return;
    const q=this._renektonData().Q, lvl=this.skillLevels.Q||1, extra=this._renektonExtraAD();
    const raw = (empowered ? skillVal(q.empoweredDamageByLevel,lvl) + q.empoweredBonusAdRatio*extra : skillVal(q.damageByLevel,lvl) + q.bonusAdRatio*extra);
    const dealt = applyDamage(target,{rawDamage:raw,damageType:DAMAGE_TYPE.PHYSICAL,isCritical:false,critMultiplier:1});
    if (dealt > 0) this._renektonMarkCombat();
    const isChamp = !!target.isChampion || target === this.currentTarget && !target.isMinion && !target.isTurret && !target.isNexus && !target.isInhibitor;
    const cap = Math.max(0, q.maxRageGenerated - rageTracker.generated);
    if (!empowered && cap > 0) {
      const gain = this._renektonGainRage(isChamp ? q.championRage : q.nonChampionRage, {capRemaining:cap});
      rageTracker.generated += gain;
    }
    let heal;
    if (empowered) {
      heal = isChamp ? skillVal(q.empoweredHealChampion,lvl) + q.empoweredHealChampionAdRatio*extra : skillVal(q.empoweredHealNonChampion,lvl) + q.empoweredHealNonChampionAdRatio*extra;
      if (isChamp) {
        const cap = skillVal(q.empoweredHealChampionCap,lvl);
        heal = Math.min(heal, Math.max(0, cap - (rageTracker.champHeal || 0)));
        rageTracker.champHeal = (rageTracker.champHeal || 0) + heal;
      }
    } else {
      heal = isChamp ? skillVal(q.healChampion,lvl) + q.healChampionAdRatio*extra : skillVal(q.healNonChampion,lvl) + q.healNonChampionAdRatio*extra;
      if (isChamp) {
        const cap = skillVal(q.healChampionCap,lvl);
        heal = Math.min(heal, Math.max(0, cap - (rageTracker.champHeal || 0)));
        rageTracker.champHeal = (rageTracker.champHeal || 0) + heal;
      }
    }
    // 공용 회복 배율(정령의형상 증폭 + 그리버스 감소) - 처치 누적 상한
    // (rageTracker.champHeal)은 이 배율과 무관하게 "의도된" 회복량 기준으로
    // 그대로 추적하고(위), 실제로 체력에 더해지는 마지막 적용 단계에서만 곱한다.
    this.hp = Math.min(this.maxHp, this.hp + Math.max(0,heal) * getHealReceivedMultiplier(this));
  
};

// Extracted from CharacterController: _renektonCastQ
CharacterController.prototype._renektonCastQ = function(mouseWorldPoint, free=false) { 
    const q=this._renektonData().Q;
    if (!free && (this.cooldowns.Q>0 || this.state===STATE.DEAD || isSilenced(this))) return;
    if (!free) { this.cooldowns.Q=abilityHasteCooldown(this, q.cooldown); }
    const empowered = !free && this._renekton.rage >= 50;
    if (empowered) this._renekton.rage -= 50;
    // 94차(원작): Q는 시전 시간이 없고, 쓴 뒤 0.25초 동안 평타·E·R만 잠긴다(이동·W는 자유). 예전엔 행동 상태를 차지해
    // 이동 중에 쓰면 0.25초 멈췄고 Q→W 입력도 거부됐다. 이동 중이면 행동 상태를 차지하지 않고, 잠금은 _castLock·평타 타이머로 건다.
    const qLockMs = 250;
    this._castLock = { until: performance.now() + qLockMs, slots: ['E', 'R'] };
    if (this._attackReadyAt != null) this._attackReadyAt = Math.max(this._attackReadyAt, performance.now() + qLockMs);
    const movingQ = this.state === STATE.MOVE && !!this.targetPos;
    if (!movingQ) { this._clearActionTimers(); this.setState(STATE.Q_CAST); this.currentActionKey='renektonQ'; this.currentPhase='STARTUP'; this.phaseCancelable=false; }
    if (!movingQ) this._renektonFacePoint(mouseWorldPoint);
    const clip=this.findAnimation('Spell1');
    const dur=clip?.duration||0.45;
    this._renektonPlay('Spell1',{loop:THREE.LoopOnce,fade:0.05,clampWhenFinished:true});
    // 시전 시간이 없는 회전 베기(원작): 이동 중에 쓰면 회전 모션을 끝까지 보여 주며 그대로 움직인다(이동 루프가 덮어쓰지 않게 전환 클립으로 등록).
    if (clip) { this._beginTransientMoveClip('Spell1'); this._champTimeout(() => this._endTransientMoveClip('Spell1'), dur * 1000); }
    // 94차: 판정은 즉시(시전 시간 없음). 예전엔 0초 타이머로 미뤄, 바로 이어진 이동 명령이 행동 타이머를 지우면 Q 피해가 사라질 수 있었다.
    {
      const radius=q.range + (this._renekton.rActive ? (q.rRangeBonus || 0) : 0);
      const hits=findEnemiesInRadius(this.root.position,radius);
      // 190차: 회전 베기 고리(반경 400 기준 - 강신 중 480이면 키운다)와 맞은 대상마다 피
      _renektonLol(this, empowered ? 'Renekton_Base_Q_cas_rage' : 'Renekton_Base_Q_cas', 'unit', { scale: radius / q.range });
      for (const h of hits) if (h.unit && h.unit.hp > 0) _renektonLol(this, 'Renekton_Base_Q_tar', 'fixed', { position: _renektonFxPos(h.unit), dir: _renektonFxDir(this, h.unit) });
      const tracker={generated:0,champHeal:0};
      for(const h of hits) this._renektonApplyQHit(h.unit,empowered,tracker);
      updateBars(this);
      if (!movingQ) {
        this.currentPhase='RECOVERY'; this.phaseCancelable=true;
        // PC 위키: 시전 후 0.25초 동안 평타·E·R 사용 불가(그 뒤 해제) - 잠금 자체는 위 _castLock·평타 타이머.
        const end=this._champTimeout(()=>{ if(this.currentActionKey==='renektonQ'){this.currentActionKey=null;this.currentPhase=null;this._resumeAfterAction();}},qLockMs);
        this._actionTimers.push(end);
      }
    }
    updateBars(this);
  
};

// Extracted from CharacterController: _renektonCastW
CharacterController.prototype._renektonCastW = function(mouseWorldPoint, free=false) { 
    const w=this._renektonData().W;
    if (this._renekton.wArmed && !free) { this._renekton.wArmed=false; this._renekton.wEmpowered=false; _renektonLolStop(this, 'wHot', true); return; }
    if (!free && (this.cooldowns.W>0 || this.state===STATE.DEAD || isSilenced(this))) return;
    this.resetAttackTimer(); // 83차: 무자비한 포식자는 평타 초기화(원작)
    if (!free) this.cooldowns.W=abilityHasteCooldown(this, skillVal(w.cooldown,this.skillLevels.W||1));
    const empowered = !free && this._renekton.rage>=50;
    if (empowered) this._renekton.rage-=50;
    this._renekton.wArmed=true; this._renekton.wEmpowered=empowered;
    // PC 위키: 7초 안의 다음 평타만 강화(예전엔 시간 제한이 없었다).
    this._renekton.wArmedUntil = performance.now() + (w.empowerWindowSec || 7) * 1000;
    // 190차: 원작 칼 달구기(몸 텍스처를 칼만 주황인 원작 텍스처로 바꾸고 초록 가시 줄) - 'model'로 레넥톤 모델을 넘긴다
    _renektonLol(this, 'Renekton_Base_W_Weapon_Hot_01', 'model', { key: 'wHot', bone: 'C_BUFFBONE_GLB_CHEST_LOC' });
    updateBars(this);
    // 버그 수정: 평타 도중 W를 쓰면 공용 시전 경로가 평타를 취소하는데, W는 강화만 걸고 공격을
    // 재개하지 않아 레넥톤이 그 자리에 멈춰 있었다. 원작 W는 평타 타이머를 초기화하므로 바로 공격을 이어간다.
    if (!this.currentActionKey) this._resumeAfterAction();
  
};

// Extracted from CharacterController: _renektonBeginAttackSwing
CharacterController.prototype._renektonBeginAttackSwing = function() { 
    const target=this.currentTarget;
    if (!target || target.hp<=0) { this.currentTarget=null; return; }
    // 94차: 침묵은 평타를 막지 않는다(공용 평타와 같은 원작 규칙). 행동 불가면 풀린 뒤 대기 루프가 다시 친다(예전엔 영영 멈췄다).
    if (isCrowdControlled(this)) { this._awaitingAttackTimer = true; return; }
    const w=this._renektonData().W;
    if (this._renekton.wArmed && !target.isWard) { // 와드에는 강화 평타(W)를 쓰지 않고 일반 평타로 친다
      const empowered=this._renekton.wEmpowered;
      this._renekton.wArmed=false; this._renekton.wEmpowered=false;
      const hits=empowered?w.empoweredHits:w.hits;
      const raw=empowered?(skillVal(w.empoweredDamageByLevel,this.skillLevels.W||1)+w.empoweredTotalAdRatio*this.stats.attackDamage):(skillVal(w.damageByLevel,this.skillLevels.W||1)+w.totalAdRatio*this.stats.attackDamage);
      const stun=empowered?w.empoweredStunDuration:w.stunDuration;
      const targetLock=target;
      const origin=this.root.position.clone();
      this._renektonFacePoint(getWorldPosition(targetLock));
      this.currentActionKey='renektonW'; this.currentPhase='ACTIVE'; this.setState(STATE.W_CAST); this.phaseCancelable=false;
      this._renektonPlay(empowered?'Spell2U':'Spell2',{loop:THREE.LoopOnce,fade:0.03,clampWhenFinished:true});
      const clip=this.findAnimation(empowered?'Spell2U':'Spell2');
      const step=Math.max(0.08,(clip?.duration||0.5)/hits);
      const seq={target:targetLock,empowered,hits,hitIndex:0,elapsed:0,raw,stun,origin};
      this._renekton.wSeq=seq;
      return;
    }
    // 일반 평타는 기존 공통 시스템을 사용하지 않고 레넥톤 모션만 정확히 지정한다.
    const dir=new THREE.Vector3().subVectors(getWorldPosition(target),this.root.position).setY(0).normalize();
    this._renektonFacePoint(getWorldPosition(target));
    const clipName=(this.comboIndex++%2===0)?'Attack1':'Attack2';
    const clip=this.findAnimation(clipName); const interval=getAttackInterval(this.stats); const windup=getWindupDuration(this.stats); const recovery=getRecoveryDuration(this.stats);
    this._markAttackSwing(windup,interval); // 83차: 평타 타이머
    this.runAction(`renektonAA${this.comboIndex}`,STATE.ATTACK,{faceDir:dir,startupOverride:windup,recoveryOverride:recovery,timeScaleOverride:clip&&interval>0?attackClipTimeScale(this,clip,windup,interval):1,dataOverride:{clips:[clipName],startup:windup,recovery,cancelToMove:true,cancelToSpell:true,cancelable:true,dmg:0},onFire:()=>{
      // 94차: 공용 평타(_beginAttackSwing onFire)와 같은 선딜 끝 검사 - 대상이 죽었거나 비대상이면 대상을 놓고, 행동 불가면 취소(타이머 반환).
      if(!targetLockValid(target) || target.isUntargetable || target.isDead || target.destroyed){ if(this.currentTarget===target) this.currentTarget=null; this._cancelAttackWindup(); return; }
      if(isCrowdControlled(this)){ this._cancelAttackWindup(); return; }
      this._attackWindupEndsAt = 0; // 선딜 완료 - 이후 이동해도 타이머는 그대로(후딜 중 추격 판정이 쓴다)
      if (typeof canRealmInteract === 'function' && !canRealmInteract(this, target)) return; // 죽음의 세계: 다른 세계 대상은 못 때린다
      if (typeof brushSystem !== 'undefined' && brushSystem) brushSystem.onActionFromBrush(this); // 부쉬 안에서 평타를 치면 잠깐 드러남
      if(target.isWard){ wardSystem.hitWard(target,this); return; } // 32차: 와드는 평타 1회에 체력 1
      // 91차: 명중 처리는 공용 근접 평타 경로(치명타·관통·아이템 적중 효과·분노 획득은 _onBasicAttackHit에서).
      const willCrit=this._rollBasicAttackCrit();
      const attackResult={rawDamage:this.stats.attackDamage,damageType:DAMAGE_TYPE.PHYSICAL,isCritical:willCrit,critMultiplier:this.stats.critMultiplier,armorPenPercent:this.armorPenPercent||0,isBasicAttack:true};
      this._applyMeleeBasicAttackHit(target,attackResult,null,null,willCrit);
    }});
    function targetLockValid(t){return t && t.hp>0;}
  
};

// Extracted from CharacterController: _renektonOnBasicAttackHit
CharacterController.prototype._renektonOnBasicAttackHit = function(target, isCritical = false) { 
    if (this.championId!=='renekton' || !target) return;
    this._renektonMarkCombat();
    if (!this._renekton.wResolving && !target.isTurret && !target.isInhibitor && !target.isNexus) // 190차: 평타 적중 피(W 타격은 _renektonResolveWHit가 낸다)
      _renektonLol(this, isCritical ? 'Renekton_Base_BA_tar_crit_01' : 'Renekton_Base_BA_tar_01', 'fixed', { position: _renektonFxPos(target), dir: _renektonFxDir(this, target) });
    if (this._renekton.wSeq || this._renekton.wResolving) return; // W sequence owns all its own rage events.
    this._renektonGainRage(5);
    if (target.isTurret || target.isInhibitor || target.isNexus) return;
  
};

// Extracted from CharacterController: _renektonResolveWHit
CharacterController.prototype._renektonResolveWHit = function(seq) { 
    const target=seq.target;
    if(!target) return;
    if (target.hp<=0 && !seq.hitIndex) return;
    if (target.hp<=0 && seq.hitIndex>0) return;
    const raw=seq.raw;
    if (seq.empowered) {
      // 강화 W는 분노를 전혀 생성하지 않는다. 대상의 보호막을 먼저 파괴한다.
      if (target.shield>0 || (target.shieldEntries && target.shieldEntries.length)) { clearShields(target); target.shield=0; }
      applyDamage(target,{rawDamage:raw/seq.hits,damageType:DAMAGE_TYPE.PHYSICAL,isCritical:false,critMultiplier:1});
    } else {
      applyDamage(target,{rawDamage:raw/seq.hits,damageType:DAMAGE_TYPE.PHYSICAL,isCritical:false,critMultiplier:1});
      this._renektonGainRage(5); // 타격마다 평타 분노
      // 챔피언 적중 추가 분노 10은 스킬 한 번에 1회(예전엔 타격마다 들어가 2회 = 20이었다).
      if (seq.hitIndex===0 && (target.isChampion || (!target.isMinion&&!target.isTurret&&!target.isNexus&&!target.isInhibitor))) this._renektonGainRage(10);
    }
    // 91차: 타격마다 적중 효과(원작: 강화 평타의 각 타격이 적중 효과 적용). 분노는 W가 직접 관리(_renektonOnBasicAttackHit는 wSeq 중 건너뜀).
    _renektonLol(this, 'Renekton_Base_BA_tar_01', 'fixed', { position: _renektonFxPos(target), dir: _renektonFxDir(this, target) }); // 190차: 타격마다 피
    this._renekton.wResolving=true; try { this._onBasicAttackHit(target, null, false, null, false); } finally { this._renekton.wResolving=false; }
    this._renektonMarkCombat();
    if (seq.hitIndex===seq.hits-1 && !seq.empowered) applyStatus(target,{id:'renektonWstun',type:'STUN',duration:seq.stun,value:1});
    if (seq.hitIndex===seq.hits-1 && seq.empowered) applyStatus(target,{id:'renektonWstun',type:'STUN',duration:seq.stun,value:1});
  
};

// Extracted from CharacterController: _renektonCastE
CharacterController.prototype._renektonCastE = function(mouseWorldPoint, free=false) { 
    const e=this._renektonData().E;
    const now=performance.now();
    const isSecond=this._renekton.eSecondReadyUntil>now;
    if (!isSecond) {
      if(!free && (this.cooldowns.E>0 || this.state===STATE.DEAD || isSilenced(this))) return;
      if(!free) this.cooldowns.E=abilityHasteCooldown(this, skillVal(e.cooldown,this.skillLevels.E||1));
    }
    let dir=mouseWorldPoint?new THREE.Vector3().subVectors(mouseWorldPoint,this.root.position).setY(0):new THREE.Vector3(0,0,1).applyQuaternion(this.root.quaternion);
    if(dir.lengthSq()<1e-8)dir.set(0,0,1);dir.normalize();
    this.faceDirectionInstant(dir);
    const origin=this.root.position.clone();
    const dest=origin.clone().addScaledVector(dir,lolRangeToWorld(e.range));
    this._clearActionTimers(); this.currentActionKey=isSecond?'renektonE2':'renektonE1'; this.currentPhase='ACTIVE'; this.setState(STATE.E_CAST); this.phaseCancelable=false;
    this._renektonPlay('Spell3',{loop:THREE.LoopOnce,fade:0.03,clampWhenFinished:true});
    // 80차: PC 위키 - 돌진 속도 760 + 이동 속도 100%(예전 0.28초 고정 ≈ 1607/초).
    const msW=typeof getFinalMoveSpeed==='function'?getFinalMoveSpeed(this.stats):0;
    const msLol=msW>0?worldDistanceToLol(msW):(CHAMPION_DATA.renekton.stats.moveSpeed||345);
    const dashSec=e.range/((e.dashSpeedBase||760)+(e.dashSpeedMsRatio??1)*msLol);
    // 94차(원작): 돌진이 실제로 지나간 구간에 닿은 적만 맞는다 - 예전엔 시전 순간의 적 위치로 대상을 정해, 그 사이 빠져나간 적도
    // 맞고 새로 들어온 적은 빠졌다(E2 가능 여부도 그에 따라 틀어졌다). 매 프레임 구간 판정으로 모으고 돌진 끝에 피해를 준다.
    const eWidthBonus=this._renekton.rActive?(CHAMPION_DATA.renekton.E.rHalfWidthBonus||0):0;
    const passed=new Set(); let lastPos=origin.clone();
    const collect=(a,b)=>{ for(const h of this._renektonFindLineHits(a,b,eWidthBonus)) passed.add(h.unit); lastPos=b.clone(); };
    this._dashState={from:origin,to:dest,duration:dashSec,elapsed:0,faceDir:dir,onTick:collect};
    const empowered=isSecond&&!free&&this._renekton.rage>=50;
    if(empowered)this._renekton.rage-=50;
    _renektonLol(this, empowered ? 'Renekton_Base_E_rage' : 'Renekton_Base_E_cas', 'unit', { stopAfter: dashSec }); // 190차: 돌진 궤적·흙먼지
    const timer=this._champTimeout(()=>{
      const lvl=this.skillLevels.E||1, extra=this._renektonExtraAD();
      if (getHorizontalDistance(lastPos, dest) > 1e-3) collect(lastPos, this.root.position.clone()); // 마지막 프레임 구간
      const hits=[...passed].filter((u)=>u && u.hp>0).map((u)=>({unit:u}));
      for(const h of hits){
        const target=h.unit;
        const raw=empowered?(skillVal(e.empoweredDamageByLevel,lvl)+e.empoweredBonusAdRatio*extra):(skillVal(e.damageByLevel,lvl)+e.bonusAdRatio*extra);
        _renektonLol(this, 'Renekton_Base_E_tar', 'fixed', { position: _renektonFxPos(target), dir: dir.clone() }); // 190차
        applyDamage(target,{rawDamage:raw,damageType:DAMAGE_TYPE.PHYSICAL,isCritical:false,critMultiplier:1});
        if(!empowered){this._renektonGainRage(target.isChampion?e.firstRageChampion:e.firstRageNonChampion);}
        this._renektonMarkCombat();
        if(empowered) applyStatus(target,{id:'renektonEshred',type:'ARMOR_SHRED',duration:e.armorShredDuration,value:skillVal(e.armorShredByLevel,lvl)/100});
      }
      if(!isSecond && hits.length){this._renekton.eSecondReadyUntil=performance.now()+4000;this._renekton.eFirstHit=true;}
      if(isSecond){this._renekton.eSecondReadyUntil=0;this._renekton.eFirstHit=false;}
      this.currentActionKey=null;this.currentPhase=null;this._resumeAfterAction();updateBars(this);
    },dashSec*1000);
    this._actionTimers.push(timer);
    updateBars(this);
  
};

// Extracted from CharacterController: _renektonCastR
CharacterController.prototype._renektonCastR = function(free=false) { 
    const r=this._renektonData().R;
    if(!free && (this.cooldowns.R>0 || this.state===STATE.DEAD || isSilenced(this))) return;
    if(this._renekton.rActive)return; // 88차: 변신 중 재입력은 재사용 대기시간을 쓰지 않는다(예전엔 쿨다운만 먼저 걸고 돌아갔다)
    if(!free)this.cooldowns.R=abilityHasteCooldown(this, skillVal(r.cooldown,this.skillLevels.R||1));
    const lvl=this.skillLevels.R||1;
    // 28차: 모션 테스트(free) 시전도 실제로 변신한다 - 예전엔 free면 변신 자체를 건너뛰어 크기가 안 바뀌었다(재사용 대기시간만 free가 면제).
    {
      this._renekton.rActive=true;this._renekton.rActiveUntil=performance.now()+r.duration*1000;this._renekton.rAuraAccum=0;this._renekton.rRageAccum=0;
      // 28차: PC 위키 - 크기 20% 증가(판정 반경 80 → 96). 예전엔 출처 없는 15%였고 판정 반경은 그대로였다.
      const sizeMul=1+(r.sizeIncreasePercent!=null?r.sizeIncreasePercent:20)/100;
      this._renekton.rBaseCollisionRadius=this.collisionRadius;this.collisionRadius*=sizeMul;
      this._renekton.rBonusMaxHp=skillVal(r.bonusMaxHp,lvl);this.bonusMaxHp=this._renekton.rBonusMaxHp;setUnitSizeMod(this,'renektonR',sizeMul);this.recomputeStats(); /* 83차: 공용 크기 효과 */
      this._renektonGainRage(r.immediateRage);this._renektonMarkCombat();
      if (this._renekton.rAuraVfx) vfx.stopRenektonRAura(this._renekton.rAuraVfx);
      this._renekton.rAuraVfx = null;
      // 190차: 원작 형식(변신 고리·연기·소벡 문양, 모래 폭풍·풍뎅이, 칼 청록 빛). 못 읽으면 예전 보라 고리
      if (_renektonLol(this, 'Renekton_Base_R_cas', 'unit', {})) {
        _renektonLol(this, 'Renekton_Base_R_buf', 'unit', { key: 'rBuf' });
        _renektonLol(this, 'Renekton_Base_R_weapon', 'bone', { bone: 'weapon', key: 'rWeap' });
      } else this._renekton.rAuraVfx = vfx.startRenektonRAura(() => this.root.position, lolRangeToWorld(r.range));
    }
    this._clearActionTimers();this.currentActionKey='renektonR';this.currentPhase='STARTUP';this.setState(STATE.R_CAST);this.phaseCancelable=false;
    this._renektonPlay('Spell4',{loop:THREE.LoopOnce,fade:0.03,clampWhenFinished:true});
    const finish=this._champTimeout(()=>{if(this.currentActionKey==='renektonR'){this.currentActionKey=null;this.currentPhase=null;this._resumeAfterAction();}},Math.max(130,r.castTime*1000));this._actionTimers.push(finish);
    updateBars(this);
  
};

// Extracted from CharacterController: _renektonEndR
CharacterController.prototype._renektonEndR = function() { 
    if(!this._renekton.rActive)return;
    this._renekton.rActive=false;this._renekton.rActiveUntil=0;this._renekton.rAuraAccum=0;this._renekton.rRageAccum=0;this._renekton.rBonusMaxHp=0;
    if (this._renekton.rAuraVfx) { vfx.stopRenektonRAura(this._renekton.rAuraVfx); this._renekton.rAuraVfx=null; }
    if (this._renektonLolKeyed && this._renektonLolKeyed.rBuf) { _renektonLolStop(this, 'rBuf', false); _renektonLolStop(this, 'rWeap', false); _renektonLol(this, 'Renekton_Base_R_end', 'unit', {}); } // 190차
    if(this._renekton.rBaseCollisionRadius){this.collisionRadius=this._renekton.rBaseCollisionRadius;this._renekton.rBaseCollisionRadius=0;}
    this.bonusMaxHp=0;setUnitSizeMod(this,'renektonR',1);this.recomputeStats();this.hp=Math.min(this.hp,this.maxHp);updateBars(this);
  
};

// Extracted from CharacterController: _renektonTick
CharacterController.prototype._renektonTick = function(dt) { 
    if(this.championId!=='renekton')return;
    const r=this._renekton;
    if (typeof renektonLolVfxUpdate === 'function') renektonLolVfxUpdate(this); // 190차: 데이터 미리 읽기·애니메이션 이벤트
    // W는 레넥톤이 죽거나 CC에 걸려도 이미 시작한 공격 시퀀스를 끝까지 진행한다.
    if(r.wSeq){
      r.wSeq.elapsed+=dt;
      // PC 위키: 강화 평타 시전 시간 0.2초 뒤 타격, 이후 0.528초 동안 이동·Q·E 불가(R 시전 시 즉시 해제 - controller_casting 참고).
      // 예전엔 타격을 클립 길이에 나눠 넣어(첫 타 약 0.55초) 판정이 늦고 잠금도 클립 끝까지(약 1.2초) 이어졌다.
      // 타격 사이 간격은 위키에 없어서 시전 시간이 끝나는 시점에 모든 타격을 차례로 판정한다.
      const wd=this._renektonData().W;
      if(r.wSeq.elapsed>=(wd.castTimeSec??0.2)){
        while(r.wSeq.hitIndex<r.wSeq.hits){this._renektonResolveWHit(r.wSeq);r.wSeq.hitIndex++;}
        r.wSeq=null; this.currentPhase='RECOVERY'; this.phaseCancelable=false;
        const recoveryTimer=this._champTimeout(()=>{ if(this.currentActionKey==='renektonW'){this.currentActionKey=null;this.currentPhase=null;this._resumeAfterAction();}},(wd.postHitLockSec??0.528)*1000);
        this._actionTimers.push(recoveryTimer);
      }
    }
    const now=performance.now();
    if(r.rActive){
      this._renektonMarkCombat();
      r.rRageAccum+=dt;
      while(r.rRageAccum>=1){r.rRageAccum-=1;this._renektonGainRage(5);}
      r.rAuraAccum+=dt;
      const rdTick=this._renektonData().R; const tickSec=rdTick.tickSec||1;
      while(r.rAuraAccum>=tickSec){
        r.rAuraAccum-=tickSec;
        const rd=rdTick,lvl=this.skillLevels.R||1;
        // 0.5초마다 초당 피해의 절반(PC 위키: 30/75/120 + 추가 AD 5% + AP 5%).
        const raw=(skillVal(rd.damagePerSecond,lvl)+rd.bonusAdRatio*this._renektonExtraAD()+rd.apRatio*(this.stats.abilityPower||0))*tickSec;
        const radius=rd.range;
        for(const h of findEnemiesInRadius(this.root.position,radius))applyDamage(h.unit, { isUltimate: true,rawDamage:raw,damageType:DAMAGE_TYPE.MAGICAL,isCritical:false,critMultiplier:1});
      }
      if(now>=r.rActiveUntil)this._renektonEndR();
    } else {
      // 버그 수정: 예전엔 비전투 17초 뒤부터 5초마다 20씩 깎였다. PC 위키: 12초 뒤부터 0.25초마다 1(초당 4).
      const pd=this._renektonData().passive;
      const since=(now-r.lastCombatAt)/1000;
      const exitSec=pd.combatExitSec||12, stepMs=(pd.rageDecayInterval||0.25)*1000, stepAmt=pd.rageDecayAmount||1;
      if(r.rage>0 && since>=exitSec){
        if(!r.nextRageDecayAt)r.nextRageDecayAt=r.lastCombatAt+exitSec*1000+stepMs;
        while(now>=r.nextRageDecayAt && r.rage>0){r.rage=Math.max(0,r.rage-stepAmt);r.nextRageDecayAt+=stepMs;}
      } else if(since<exitSec) r.nextRageDecayAt=0;
    }
    if(r.wArmed && r.wArmedUntil && now>=r.wArmedUntil && !r.wSeq){r.wArmed=false;r.wEmpowered=false;r.wArmedUntil=0;}
    // 190차: 칼 달구기는 강화 평타를 쓰거나(타격 판정이 끝날 때) 시간이 지나면 끈다(죽어서 강화가 풀려도)
    if (!r.wArmed && !r.wSeq && this._renektonLolKeyed && this._renektonLolKeyed.wHot) _renektonLolStop(this, 'wHot', true); // 공식 W1 영상: 친 뒤 칼이 바로 원래 색
    // E 2단 재사용 창 만료
    if(r.eSecondReadyUntil && now>=r.eSecondReadyUntil){r.eSecondReadyUntil=0;r.eFirstHit=false;}
    updateBars(this);
  
};


// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.renekton = {
  replaceAttackSwing(c) { return c._renektonBeginAttackSwing(); },
  onHit(c, target, ctx) { c._renektonOnBasicAttackHit(target, ctx.isCritical); }, // 190차: 적중 이펙트(치명타)
  honeyFruit(c) { return c._renektonGainRage(5); },
};

// 196차: 캐릭터 본체(character_controller.js) 안의 레넥톤 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.renekton = {
  setupAfterStats(c) {
    c.bonusMaxHp = 0;
    c.mp = 0;
    c.playFirstAvailable(['Idle1'], { loop: THREE.LoopRepeat, fade: 0 });
  },
  // R(강신): 지속 중 사거리 +25(PC 위키)
  bonusAttackRangeLol(c) { return (c._renekton && c._renekton.rActive) ? (CHAMPION_DATA.renekton.R.bonusAttackRange || 0) : 0; },
  update(c, dt) { c._renektonTick(dt); },
  // 197차: 사망·피격 처리(controller_lifecycle.js)에서 옮겨 왔다.
  beforeTakeDamage(c) { c._renektonMarkCombat(); }, // 맞으면 전투 중
  beforeDeathCleanup(c) { if (c._renekton?.rActive) c._renektonEndR(); }, // 예약 타이머를 지우기 전에 R(강신)을 끝낸다
};
