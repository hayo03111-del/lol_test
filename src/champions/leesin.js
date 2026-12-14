// ---------------- 리 신 애니메이션 공용 헬퍼 ----------------
// 실제 리 신.glb(51클립) 확인 결과로 다시 짰다. 예전 구조의 문제:
//  1) Q/W 복귀 클립 이름이 'Spell1_Toldle'/'Spell2_Toldle'(소문자 L) 오타라 실제
//     클립 'Spell1_ToIdle'/'Spell2_ToIdle'을 한 번도 찾지 못했다.
//  2) E는 Spell3 클립 길이(2.167초) 동안 이동/공격/스킬을 통째로 막았다 - 원작 E
//     시전 시간은 0.25초다.
//  3) Q1/W1은 행동 상태를 전혀 잡지 않아, 시전 순간 평타 로직이 그대로 이어지며
//     Spell1 모션을 곧바로 덮었다(브라우저 검증에서 'Spell1|attack2'로 관찰됨).
// 이제 모든 시전은 "원작 시전 시간(lockSec)만 행동을 잡고, 그 뒤엔 바로 입력을
// 받되, 아무 입력도 없으면 남은 시전 모션 → 전용 복귀 클립(*_ToIdle) → Idle"
// 순으로 자연스럽게 끝난다. 재시전(W2/E2)처럼 시전 시간이 없는 스킬은 행동을
// 잡지 않고, 정지/이동에 따라 전용 클립(Spell2b_Idle/Run, Spell3_b_idle/moving)만
// 얹는다(평타 중이면 평타 모션을 끊지 않는다).
const LEESIN_LOCK_KEYS = ['leesinQ', 'leesinQ2', 'leesinW', 'leesinE', 'leesinR'];
// 174차: 원작 형식 이펙트(leesin_lol_vfx.js) - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _leLolPlay = (c, name, at, opts) => typeof leeLolPlay === 'function' && leeLolPlay(c, name, at, opts);
const _leLolOn = () => typeof leeLolVfxActive === 'function' && leeLolVfxActive();
const _leLolStop = (c, key, hard) => { if (typeof leeLolStop === 'function') leeLolStop(c, key, hard); };
const _leHitPos = (t) => (getWorldPosition(t) || (t.mesh || t.root).position).clone();
const LEESIN_Q2_MAX_DASH_SEC = 2; // 35차: 따라가는 Q2의 안전 상한(이 안에 못 닿으면 그 자리에서 끝낸다 - 연출값)
CharacterController.prototype._isLeeSinCastLock = function() {
    return this.championId === 'leesin' && LEESIN_LOCK_KEYS.includes(this.currentActionKey);
};

CharacterController.prototype._clearLeeSinAnimTimer = function() { 
    if (this._leesinAnimTimer) {
      clearTimeout(this._leesinAnimTimer);
      this._leesinAnimTimer = null;
    }
    this._leesinEndTransientClip();
};
// 32차: W2/E2 이동용 클립을 "임시 이동 클립"으로 등록한 뒤 해제 타이머가 지워지면(그 사이 평타·스킬 시작 →
// _clearActionTimers) 등록이 영영 남아, 이후 이동할 때마다 그 클립(E2 이동 모션)으로 달렸다. 타이머를 지울 때 같이 푼다.
CharacterController.prototype._leesinEndTransientClip = function() {
    if (this._leesinTransientClip) { this._endTransientMoveClip(this._leesinTransientClip); this._leesinTransientClip = null; }
};

CharacterController.prototype._leesinFirstClip = function(names) {
    for (const n of (Array.isArray(names) ? names : [names])) {
      const c = n && this.findAnimation(n);
      if (c) return c;
    }
    return null;
};

// opts: { actionKey, clips, lockSec, state, exitIdle, onRelease }
//  - lockSec > 0: 그 시간 동안 actionKey로 행동을 잡는다(이동/평타/다른 스킬 불가).
//  - onRelease: 잠금이 풀리는 순간(=원작 시전 시간 종료) 호출 - 피해 판정 등.
CharacterController.prototype._leesinPlayCast = function(opts) {
    this._clearLeeSinAnimTimer();
    const clip = this._leesinFirstClip(opts.clips);
    const lockSec = Math.max(0, opts.lockSec || 0);
    const serial = this._actionSerial;
    const startedAt = performance.now();
    if (lockSec > 0) {
      this.currentActionKey = opts.actionKey;
      this.currentPhase = 'ACTIVE';
      this.phaseCancelable = false;
      this.setState(opts.state || STATE.Q_CAST);
    }
    if (clip) this.playFirstAvailable([clip.name], { loop: THREE.LoopOnce, clampWhenFinished: false, fade: 0.08 });
    const release = () => {
      if (this.championId !== 'leesin') return;
      if (this._leesinCastRelease === release) this._leesinCastRelease = null;
      if (lockSec > 0) {
        if (this.currentActionKey !== opts.actionKey || this._actionSerial !== serial) return; // 다른 행동으로 이미 넘어감
        this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = false;
      }
      if (opts.onRelease) opts.onRelease();
      if (lockSec <= 0) return;
      // 대기 입력(스킬/이동)이나 공격 대상이 있으면 즉시 그쪽으로 - 원작처럼 시전 시간이
      // 끝난 뒤 남은 모션은 다음 행동이 끊는다.
      const busy = this.pendingCast || this.pendingMove || this.targetPos || (this.currentTarget && this.currentTarget.hp > 0);
      if (busy || !clip) { this._resumeAfterAction(); return; }
      this.setState(STATE.IDLE);
      this._leesinQueueTail(clip, Math.min(lockSec, (performance.now() - startedAt) / 1000), opts.exitIdle);
    };
    if (lockSec > 0) {
      // 35차: 잠금 시간보다 일찍 끝내야 하는 시전(따라가는 Q2 - 대상에 닿는 순간)은 이 함수로 바로 끝낸다.
      // 이미 끝났거나 다른 행동으로 넘어갔으면 release 안의 확인에서 그냥 돌아간다.
      this._leesinCastRelease = release;
      const t = this._champTimeout(release, lockSec * 1000);
      this._actionTimers.push(t);
    } else {
      release();
      if (clip) this._leesinQueueTail(clip, 0, opts.exitIdle);
    }
    return !!clip;
};

// 정지 상태에서 시전 모션이 끝나면 복귀 클립(*_ToIdle) → Idle. 그 사이 어떤 입력이든
// 들어와 다른 클립이 재생되면 아무것도 하지 않는다(currentClipKey로 판별).
CharacterController.prototype._leesinQueueTail = function(castClip, elapsedSec, exitIdleNames) {
    const stillIdleOn = (name) => this.championId === 'leesin' && !this.currentActionKey && !this.targetPos
      && this.state === STATE.IDLE && this.currentClipKey === name;
    const remain = Math.max(0.05, castClip.duration - elapsedSec - 0.05);
    this._leesinAnimTimer = this._champTimeout(() => {
      this._leesinAnimTimer = null;
      if (!stillIdleOn(castClip.name)) return;
      const exitClip = this._leesinFirstClip(exitIdleNames);
      if (!exitClip) { this._returnToLocomotion(); return; }
      this.playFirstAvailable([exitClip.name], { loop: THREE.LoopOnce, clampWhenFinished: true, fade: 0.12 });
      this._leesinAnimTimer = this._champTimeout(() => {
        this._leesinAnimTimer = null;
        if (stillIdleOn(exitClip.name)) this._returnToLocomotion();
      }, Math.max(0.05, exitClip.duration - 0.05) * 1000);
    }, remain * 1000);
};

// 시전 시간 없는 재시전(W2/E2) 전용 연출: 평타/다른 행동 중이면 건드리지 않고,
// 이동 중이면 이동용 클립을 "임시 이동 클립"으로 얹고, 정지 중이면 정지용 클립 → Idle.
CharacterController.prototype._leesinPlayInstantRecastClip = function(idleNames, moveNames) {
    if (this.currentActionKey) return false;
    const moving = !!this.targetPos && this.state === STATE.MOVE;
    const clip = this._leesinFirstClip(moving ? moveNames : idleNames);
    if (!clip) return false;
    this._clearLeeSinAnimTimer();
    if (moving) {
      this._beginTransientMoveClip(clip.name);
      this._leesinTransientClip = clip.name;
      this.playFirstAvailable([clip.name], { loop: THREE.LoopOnce, clampWhenFinished: false, fade: 0.1 });
      this._leesinAnimTimer = this._champTimeout(() => {
        this._leesinAnimTimer = null;
        this._leesinEndTransientClip();
        if (this.championId === 'leesin' && !this.currentActionKey && this.currentClipKey === clip.name) this._returnToLocomotion();
      }, Math.max(0.05, clip.duration - 0.05) * 1000);
    } else {
      this.playFirstAvailable([clip.name], { loop: THREE.LoopOnce, clampWhenFinished: false, fade: 0.1 });
      this._leesinQueueTail(clip, 0, null);
    }
    return true;
};

// Extracted from CharacterController: _leesinOnSkillUsed
CharacterController.prototype._leesinOnSkillUsed = function() { 
    const cd = this._champData(); if (!cd) return;
    // 원작: 스킬 사용 후 "3초 안의" 다음 2회 기본 공격(예전 8초).
    applyStatus(this, { id: 'leesinPassive_as', type: 'MASTERYI_R_AS', duration: cd.passive.durationSec || 3, value: cd.passive.attackSpeedBonusPercent / 100 });
    this._leesin.passiveHitsLeft = 2;
  
};

// Extracted from CharacterController: _leesinOnBasicAttackHit
CharacterController.prototype._leesinOnBasicAttackHit = function(target, crit) { 
    if (target) _leLolPlay(this, crit ? 'LeeSin_Base_BA_crit_01' : 'LeeSin_Base_BA_01', 'fixed', { position: _leHitPos(target) }); // 174차: 주먹이 닿는 곳 노란 섬광
    // 강철의 의지(W 재시전): 평타로 실제 입힌 피해(방어력 적용 후)의 일부만큼 흡혈.
    // 버그 수정: 예전엔 이 처리가 패시브(질풍격) 횟수가 남아 있을 때만 실행되는 위치에 있어,
    // 패시브가 없으면 W2 흡혈이 전혀 적용되지 않았다.
    // 94차: W2 흡혈은 이제 모든 피해에서(공용 피해 경로 _leesinOmnivamp) - 여기서 따로 회복하면 평타가 두 번 회복된다.
    // 질풍격은 "스킬 사용 후 3초 안"의 2회 평타만 강화한다 - 버프가 끝났으면 남은 횟수도 소멸
    // (버그 수정: 예전엔 횟수가 만료되지 않아 한참 뒤 평타에도 기력이 회복됐다).
    if (this._leesin.passiveHitsLeft > 0 && !getStatus(this, 'leesinPassive_as')) this._leesin.passiveHitsLeft = 0;
    if (!this._leesin.passiveHitsLeft || this._leesin.passiveHitsLeft <= 0) return;
    const cd = this._champData(); const p = cd.passive;
    const table = this._leesin.passiveHitsLeft === 2 ? p.energyByLevelBreakpoints1 : p.energyByLevelBreakpoints2;
    const restore = valueByBreakpoints(table, this.champLevel);
    this.mp = Math.min(this.maxMp, this.mp + restore);
    this._leesin.passiveHitsLeft -= 1;
    if (this._leesin.passiveHitsLeft <= 0) clearStatus(this, 'leesinPassive_as');
    updateBars(this);
};

// Extracted from CharacterController: _leesinCastQ
CharacterController.prototype._leesinCastQ = function(mouseWorldPoint, free) { 
    if (isSilenced(this)) return;
    if (isCrowdControlled(this)) return;
    const cd = this._champData(); const q = cd.Q;
    const now = performance.now();
    if (this._leesin.qMarkTarget && now < this._leesin.qMarkExpiresAt) {
      // Q 2타(공명의 일격) - 버그 수정: canStartNewAction()에 걸어두면 평타
      // RECOVERY 등 사소한 행동 상태 때문에 재시전 입력이 조용히 씹힐 수
      // 있었다(모데카이저 W와 동일한 문제). 재시전은 자체적으로 어떤
      // 애니메이션/행동 상태도 점유하지 않으므로 이 게이트가 필요 없다.
      const target = this._leesin.qMarkTarget;
      // 표식 대상이 죽었거나 제거된 경우 재시전은 성립하지 않는다.
      // 기존 코드는 로그만 남기고 아래 피해/돌진 로직까지 계속 진행해 죽은 대상에게
      // Q2를 적용하는 비정상 경로가 있었다. 표식을 먼저 지우고 비용도 소비하지 않는다.
      if (!target || target.hp <= 0 || target.destroyed || target.isDead) {
        this._leesin.qMarkTarget = null;
        this._leesin.qMarkExpiresAt = 0;
        debugSkillMiss('Lee Sin Q (재시전)', '표식 대상이 유효하지 않음');
        return;
      }
      // 81차: PC 위키 - 표식 대상이 1250 안에 있어야 재시전할 수 있다(예전엔 거리 무관).
      if (getHorizontalDistance(getWorldPosition(target), this.root.position) > lolRangeToWorld(q.range2 || 1250) + getCollisionRadius(target)) {
        debugSkillMiss('Lee Sin Q (재시전)', '표식 대상이 너무 멀다'); return;
      }
      if (!free && this.mp < q.energy2) { debugSkillMiss('Lee Sin Q (재시전)', '기력 부족'); return; }
      if (!free) { this.mp -= q.energy2; updateBars(this); }
      const lvl = Math.max(1, this.skillLevels.Q || 1);
      this._leesin.qMarkTarget = null;
      this._leesinOnSkillUsed();
      // 대상 위치로 실제 돌진(공용 _dashState). 버그 수정: 예전엔 돌진을
      // "시작"하는 순간 피해가 들어갔다 - 이제 도착(돌진 종료) 시점에 판정하고,
      // 잃은 체력 비례 증폭도 그 순간의 체력으로 계산한다.
      // 35차 버그 수정("R로 날아가는 대상에게 Q2를 쓰면 리 신이 공중에 떠 있고 끝까지 안 쫓아간다"):
      // (1) 목적지를 시전 순간의 대상 위치로 고정해서, 넉백으로 날아가는 대상을 따라가지 못하고 옛 자리에서 멈췄다.
      //     원작 Q2는 대상에게 닿을 때까지 따라간다 - 매 프레임 대상의 현재 위치로 다시 겨눈다(follow).
      // (2) 목적지 높이에 공중에 뜬 대상의 y를 그대로 복사해, 리 신이 공중으로 돌진한 뒤 다음 이동 전까지 떠 있었다.
      //     돌진은 항상 리 신의 지면 높이에서 한다.
      // 속도: 멈춰 있는 대상까지는 예전과 같은 0.35초(같은 속도). 대상이 멀어지면 그 프레임에 대상이 움직인 거리만큼
      // 더 가서, 날아가는 대상에게도 같은 속도로 따라붙는다. 피해·잠금 해제는 닿는 순간(_leesinCastRelease).
      const dir = new THREE.Vector3().subVectors(target.mesh.position, this.root.position); dir.y = 0;
      let dashSec = 0.05;
      if (dir.length() > 0.05) {
        const stopDist = this.collisionRadius * 2;
        const speed = this._leesinDashSpeedWorld(); // 80차: 1350 + 이동 속도 100%(PC 위키, 예전 거리/0.35초)
        dir.normalize();
        this.faceDirectionInstant(dir); // 29차: rotation.y만 바꾸면 직전 회전이 180°일 때 정반대를 봤다(쿼터니언으로 설정)
        const from = this.root.position.clone();
        const to = target.mesh.position.clone().addScaledVector(dir, -stopDist); to.y = from.y;
        dashSec = LEESIN_Q2_MAX_DASH_SEC;
        this._dashState = {
          from, to, duration: dashSec, elapsed: 0, faceDir: dir.clone(),
          // 81차: 돌진 중 대상이 2000 넘게 멀어지면 그 직전 위치로 가고 끝 - 피해 없이 표식도 남는다(PC 위키).
          follow: { target, speed, stopDist, lastTargetPos: target.mesh.position.clone(), leashWorld: lolRangeToWorld(q.q2LeashRange || 2000),
            onLeash: () => { this._leesin.q2Leashed = true; if (performance.now() < (this._leesin.qMarkExpiresAt || 0)) this._leesin.qMarkTarget = target; } },
          onArrive: () => { if (this._leesinCastRelease) this._leesinCastRelease(); },
        };
      }
      this._clearActionTimers();
      this._leesinPlayCast({
        actionKey: 'leesinQ2', clips: ['Spell1_B.ASU_LeeSin.anm', 'Spell1_B.ASU_LeeSin,anm'], lockSec: dashSec,
        state: STATE.Q_CAST, exitIdle: ['Spell1_ToIdle'],
        onRelease: () => {
          if (this._leesin.q2Leashed) { this._leesin.q2Leashed = false; debugSkillMiss('Lee Sin Q (재시전)', '대상이 2000 밖으로 벗어남'); return; }
          if (!target || target.hp <= 0 || target.destroyed || target.isDead) return;
          const lostPercent = target.maxHp ? Math.max(0, (target.maxHp - target.hp) / target.maxHp) : 0;
          const base = skillVal(q.damageByLevel, lvl) + q.bonusAdRatio * this._getBonusAD();
          const max = skillVal(q.maxDamageByLevel, lvl) + q.maxBonusAdRatio * this._getBonusAD();
          applyDamage(target, { rawDamage: base + (max - base) * lostPercent, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1 });
          _leLolPlay(this, 'Leesin_Base_Q2_Tar', 'fixed', { position: _leHitPos(target) }); // 174차: 주황·노란 폭발
          debugSkillHit('Lee Sin Q (공명의 일격)', target, { lostPercent: Math.round(lostPercent * 100) });
        },
      });
      return;
    }
    if (!this.canStartNewAction()) return;
    const origin = this.root.position.clone();
    const dir = mouseWorldPoint ? new THREE.Vector3().subVectors(mouseWorldPoint, origin).setY(0) : (this.currentTarget ? new THREE.Vector3().subVectors(this.currentTarget.mesh.position, origin).setY(0) : (this.moveDir.lengthSq() > 0 ? this.moveDir.clone() : new THREE.Vector3(0, 0, 1)));
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
    // 26차: 1타 쿨다운 확인. 예전엔 쿨다운을 설정만 하고 확인하지 않아, 음파가 대상에 맞기 전(표식이 생기기 전)에는 기력만 있으면 계속 쏠 수 있었다.
    if (!free && this.cooldowns.Q > 0) { showSkillToast(`Q - 쿨다운 ${this.cooldowns.Q.toFixed(1)}s 남음`); return; }
    if (!free && this.mp < q.energy1) { debugSkillMiss('Lee Sin Q', '기력 부족'); return; }
    if (!free) { this.mp -= q.energy1; this.cooldowns.Q = abilityHasteCooldown(this, skillVal(q.cooldown, Math.max(1, this.skillLevels.Q || 1))); updateBars(this); }
    // Q 음파 시전 순간, 투사체가 날아가는 방향을 즉시 바라본다.
    // 마우스 커서로 계산한 dir과 동일한 방향을 사용하므로 모델의 정면과
    // 실제 음파 투사 방향이 항상 일치한다.
    this.faceDirectionInstant(dir);
    // 시전 시간 0.25초(원작) 동안만 행동을 잡는다 - 음파 투사체는 바로 아래에서 발사.
    this._clearActionTimers();
    // 버그 수정(타이밍 측정으로 발견): 예전엔 시전 0.25초 잠금과 별개로 음파가 시전 즉시 발사됐다.
    // 시전 시간이 끝나는 시점(onRelease)에 발사한다 - 그 전에 끊기면 원작처럼 취소.
    this._leesinPlayCast({ actionKey: 'leesinQ', clips: ['Spell1'], lockSec: q.castTimeSec || 0.25, state: STATE.Q_CAST, exitIdle: ['Spell1_ToIdle'], onRelease: () => {
      const origin = this.root.position.clone();
    // Q 음파는 마우스 커서가 가리키는 방향으로 실제 투사체가 날아간다.
    // 45차: 피할 수 있는 직선 스킬샷 - 날아가며 처음 닿는 적을 맞힌다(투사체 시스템 line 모드, 음파 이펙트는 그 투사체를 따라간다).
    // 예전엔 발사 순간 직선 위 첫 대상을 정해 두고, 도착 시간 뒤 대상이 어디로 갔든 맞았다. 폭은 데이터(width, 원작 120).
    // 버그 수정(예전): LoL 단위 사거리/속도를 월드 단위로 변환한다(원작 음파 투사체 속도 1800).
    const rangeWorld = lolRangeToWorld(q.range1);
    const speedWorld = lolRangeToWorld(q.missileSpeed || 1800);
    const lvl = Math.max(1, this.skillLevels.Q || 1);
    const qProj = projectiles.spawn({
      from: origin.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.6, 0)), speed: speedWorld, color: 0x8fe3ff, realmId: this.realmId, hidden: true,
      line: { dir, maxDist: rangeWorld, halfWidth: lolRangeToWorld(q.width || 120) * 0.5, onMiss: () => debugSkillMiss('Lee Sin Q (음파)', 'no target in line') },
      onHit: (hitUnit) => {
        // 이미 발사된 음파는 리 신이 다른 행동을 해도 독립적으로 맞는다.
        if (this.championId !== 'leesin' || !hitUnit || hitUnit.hp <= 0 || hitUnit.destroyed || hitUnit.isDead) return;
        _leLolPlay(this, 'LeeSin_Base_Q_tar', 'fixed', { position: _leHitPos(hitUnit) }); // 174차
        const dmg = skillVal(q.damageByLevel, lvl) + q.bonusAdRatio * this._getBonusAD();
        applyDamage(hitUnit, { rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1 });
        if (hitUnit.hp > 0) {
          this._leesinOnSkillUsed();
          this._leesin.qMarkTarget = hitUnit;
          this._leesin.qMarkExpiresAt = performance.now() + q.markDuration * 1000;
          debugSkillHit('Lee Sin Q (음파)', hitUnit);
        }
      },
    });
    // 174차: 청록 음파 구슬이 실제 투사체를 따라간다
    if (!_leLolPlay(this, 'LeeSin_Base_Q_mis_01', 'proj', { proj: qProj, dir })) vfx.spawn('q', origin, dir, { projectile: true, range: rangeWorld, speed: speedWorld, follow: qProj });
    } });
  
};

// Extracted from CharacterController: _leesinCastW
CharacterController.prototype._leesinCastW = function(free, mouseWorldPoint = null) { 
    if (isSilenced(this)) return;
    if (isCrowdControlled(this)) return;
    const cd = this._champData(); const w = cd.W;
    const now = performance.now();
    if (now < this._leesin.wMarkReadyUntil) {
      // W 2타(강철의 의지) - 재시전은 canStartNewAction() 게이트 없이 항상
      // 받는다(모데카이저 W와 동일한 이유: 재시전은 별도 행동을 점유하지
      // 않는다).
      if (!free && this.mp < w.energy2) { debugSkillMiss('Lee Sin W (재시전)', '기력 부족'); return; }
      if (!free) { this.mp -= w.energy2; updateBars(this); }
      // 강철의 의지는 시전 시간이 없다 - 실제 GLB의 전용 클립(Spell2b_Idle/Run)만
      // 얹고 행동 상태는 잡지 않는다(평타 중이면 평타 모션 유지).
      this._leesinPlayInstantRecastClip(['Spell2b_Idle.ASU_LeeSin.anm'], ['Spell2b_Run.ASU_LeeSin.anm']);
      const lvl = Math.max(1, this.skillLevels.W || 1);
      applyStatus(this, { id: 'leesinW_vamp', type: 'LEESIN_W_VAMP', duration: w.lifestealDuration, value: skillVal(w.lifestealPercentByLevel, lvl) / 100 });
      this._leesinOnSkillUsed();
      this._leesin.wMarkReadyUntil = 0;
      debugSkillHit('Lee Sin W (강철의 의지)', this);
      return;
    }
    if (!this.canStartNewAction()) return;
    // 26차: 1타 쿨다운 확인. 예전엔 쿨다운을 설정만 하고 확인하지 않아, 2타를 쓴 직후 바로 다시 1타를 쓸 수 있었다.
    if (!free && this.cooldowns.W > 0) { showSkillToast(`W - 쿨다운 ${this.cooldowns.W.toFixed(1)}s 남음`); return; }
    // 29차(요청 "방호가 아무것도 없는 곳에 사용됨"): PC 위키 - 방호는 대상(아군 챔피언·미니언·와드, 또는 자기 자신)을
    // 지정해야 하고, 대상을 직접 찍지 않으면 커서 반경 100 안의 와드를 찾는다. 예전엔 빈 땅을 찍어도 자기 시전으로
    // 처리됐다. 이제 아군·와드·자신(커서가 리 신 위)이 아니면 비용 없이 쓰지 않는다(모션 테스트 free는 자기 시전).
    const ally = this._leesinPickWAlly(mouseWorldPoint);
    // 94차(원작): 아군 미니언에게도 방호로 돌진한다(칼바람의 주된 이동 수단) - 와드와 같이 돌진·자기 보호막만. 예전엔 고를 수 없었다.
    const allyMinion = (ally || this._leesinPickWWard(mouseWorldPoint)) ? null : this._leesinPickWMinion(mouseWorldPoint);
    const ward = ally ? null : (this._leesinPickWWard(mouseWorldPoint) || (allyMinion ? { position: getWorldPosition(allyMinion).clone(), _minion: allyMinion } : null));
    const selfPick = !ally && !ward && (free || (mouseWorldPoint && getHorizontalDistance(this.root.position, mouseWorldPoint) <= this.collisionRadius + lolRangeToWorld(150)));
    if (!ally && !ward && !selfPick) { showSkillToast('W - 아군·와드·자신을 지정해야 합니다'); return; }
    if (!free && this.mp < w.energy1) { debugSkillMiss('Lee Sin W', '기력 부족'); return; }
    if (!free) { this.mp -= w.energy1; this.cooldowns.W = abilityHasteCooldown(this, w.cooldown); updateBars(this); }
    if (!_leLolOn()) vfx.spawn('w', this.root.position.clone()); // 174차: 원작 형식이면 보호막 거품·돌진 고리가 대신한다
    this._leesinOnSkillUsed();
    this._leesin.wMarkReadyUntil = now + w.markDuration * 1000;
    // 방호 - 지정한 아군 챔피언(사거리 700 안)에게 돌진해 둘 다 보호막, 와드면 와드로 돌진해 자기 보호막,
    // 자기 자신을 지정하면 자기 보호막.
    const lvl = Math.max(1, this.skillLevels.W || 1);
    const amount = skillVal(w.shieldByLevel, lvl) + (w.shieldApRatio || 0) * (this.stats.abilityPower || 0);
    const dashTarget = ally ? getWorldPosition(ally) : (ward ? ward.position : null);
    this._leesin.wAlly = ally || null; // 174차: 아군 보호막 거품
    let wDashSec = 0;
    if (dashTarget) {
      const to = dashTarget.clone();
      const dir = new THREE.Vector3().subVectors(to, this.root.position).setY(0);
      if (dir.lengthSq() > 1e-6) {
        dir.normalize();
        to.addScaledVector(dir, -(this.collisionRadius + (ally ? getCollisionRadius(ally) : 0)));
        to.y = this.root.position.y;
        // 80차: 돌진 속도 1350 + 이동 속도 100%(PC 위키 Template:Data Lee Sin/Safeguard, 예전 0.35초 고정)
        wDashSec = Math.max(0.05, getHorizontalDistance(to, this.root.position) / this._leesinDashSpeedWorld());
        this._dashState = { from: this.root.position.clone(), to, duration: wDashSec, elapsed: 0, faceDir: dir.clone() };
      }
      if (ally && typeof shieldAlly === 'function') shieldAlly(this, ally, amount, w.shieldDuration, { id: 'leesinW_ally_' + entityIdSafe(this) }); // 176차: 시전자마다 다른 이름표(아군 리 신의 자기 보호막을 덮지 않게)
      _leLolPlay(this, 'LeeSin_Base_W_Dash_ToAlly', 'fixed', { position: this.root.position.clone() }); // 174차: 출발 자리 바닥 고리
    }
    // 아군에게 돌진하면 돌진 시간(0.35초) 동안 행동을 잡고, 자기 시전은 시전 시간이
    // 없으므로 행동을 잡지 않는다(평타/이동 중이면 모션도 끼워 넣지 않음).
    if (dashTarget) {
      this._clearActionTimers();
      this._leesinPlayCast({ actionKey: 'leesinW', clips: ['Spell2'], lockSec: Math.max(wDashSec, 0.05), state: STATE.W_CAST, exitIdle: ['Spell2_ToIdle'] });
    } else if (!this.currentActionKey && !this.targetPos) {
      this._leesinPlayCast({ actionKey: 'leesinW', clips: ['Spell2'], lockSec: 0, exitIdle: ['Spell2_ToIdle'] });
    }
    this._leesinApplySelfWShield(amount, w.shieldDuration);
    debugSkillHit(`Lee Sin W (방호${ally ? ' - 아군에게 돌진' : ward ? ' - 와드로 돌진' : ' - 자기 시전'})`, ally || this, { shield: amount.toFixed(1) });
  
};

// 방호 대상 아군 - 커서에서 가장 가까운 아군 더미 중, 커서가 그 아군 근처
// (클릭 판정 여유 150)이고 리 신의 W 사거리(range1) 안에 있는 경우만.
CharacterController.prototype._leesinPickWAlly = function(mouseWorldPoint) {
  if (!mouseWorldPoint || typeof getAllyChampions !== 'function') return null;
  const w = this._champData().W;
  let best = null, bestD = Infinity;
  for (const a of getAllyChampions(this)) {
    const p = getWorldPosition(a);
    const dMouse = getHorizontalDistance(p, mouseWorldPoint);
    if (dMouse > lolRangeToWorld(150) + getCollisionRadius(a)) continue;
    if (!isInRange(this, a, w.range1)) continue;
    if (dMouse < bestD) { best = a; bestD = dMouse; }
  }
  return best;
};

// 29차: 방호 대상 와드 - 커서 반경 100 안(PC 위키 "대상을 직접 찍지 않으면 반경 100 안의 와드를 찾는다")의
// 설치된 와드 중 리 신 W 사거리(range1) 안에서 커서에 가장 가까운 것.
// 94차: 커서 반경 150 안의 살아 있는 아군 미니언(방호 사거리 안) 중 커서에 가장 가까운 것.
CharacterController.prototype._leesinPickWMinion = function(mouseWorldPoint) {
  if (!mouseWorldPoint || typeof minions === 'undefined' || !minions) return null;
  const w = this._champData().W;
  let best = null, bestD = Infinity;
  for (const m of minions) {
    if (!m || m.team !== this.team || m.isDead || m.destroyed || !(m.hp > 0)) continue;
    const p = getWorldPosition(m); if (!p) continue;
    const dMouse = getHorizontalDistance(p, mouseWorldPoint);
    if (dMouse > lolRangeToWorld(150) + getCollisionRadius(m)) continue;
    if (getHorizontalDistance(p, this.root.position) > lolRangeToWorld(w.range1) + getCollisionRadius(m)) continue;
    if (dMouse < bestD) { best = m; bestD = dMouse; }
  }
  return best;
};
CharacterController.prototype._leesinPickWWard = function(mouseWorldPoint) {
  // 32차: 자기 와드뿐 아니라 아군 와드 전부(원작 - 아군 와드로 방호 가능).
  const pool = [...(this._placedWards || [])];
  if (typeof wardSystem !== 'undefined' && wardSystem) for (const aw of wardSystem.wardsOfTeam(this.team)) if (!pool.includes(aw)) pool.push(aw);
  if (!mouseWorldPoint || !pool.length) return null;
  const w = this._champData().W;
  let best = null, bestD = Infinity;
  for (const ward of pool) {
    if (ward && ward.destroyed) continue;
    if (!ward || !ward.position || (ward.expiresAt && ward.expiresAt <= performance.now())) continue;
    const dMouse = getHorizontalDistance(ward.position, mouseWorldPoint);
    if (dMouse > lolRangeToWorld(150)) continue; // 45차: 아군 고르기와 같은 150
    // 45차: 다른 대상 지정 스킬과 같은 규칙(내 중심 → 대상 가장자리). 예전엔 대상 대신 리 신 자신의 반경을 더했다.
    if (getHorizontalDistance(ward.position, this.root.position) > lolRangeToWorld(w.range1) + getCollisionRadius(ward)) continue;
    if (dMouse < bestD) { best = ward; bestD = dMouse; }
  }
  return best;
};

// 리 신 자신의 방호 보호막 - 가렌 W와 같은 방식(지속시간 뒤 이 보호막이
// 늘린 몫만 걷어낸다).
CharacterController.prototype._leesinApplySelfWShield = function(amount, durationSec) {
  const amt = amount * getShieldReceivedMultiplier(this);
  addShield(this, 'leesinW', amt, durationSec); // 보호막 인스턴스(만료 시 자동 제거)
  updateBars(this);
};

// Extracted from CharacterController: _leesinCastE
CharacterController.prototype._leesinCastE = function(free) { 
    if (isSilenced(this)) return;
    if (isCrowdControlled(this)) return;
    const cd = this._champData(); const e = cd.E;
    const now = performance.now();
    if (this._leesin.eMarkHits.length && now < this._leesin.eMarkExpiresAt) {
      // 재시전(무력화) - 마찬가지로 canStartNewAction() 게이트 없음.
      // 무력화는 별도 모션 없음.
      if (!free && this.mp < e.energy2) { debugSkillMiss('Lee Sin E (재시전)', '기력 부족'); return; }
      if (!free) { this.mp -= e.energy2; updateBars(this); }
      const lvl = Math.max(1, this.skillLevels.E || 1);
      // 원작: 35~75% 둔화가 4초에 걸쳐 점점 약해진다(decayLinear - 노틸러스 E와 같은 방식).
      const e2R = e.cripple2Radius ? lolRangeToWorld(e.cripple2Radius) : Infinity;
      for (const unit of this._leesin.eMarkHits) {
        if (unit.hp > 0 && getHorizontalDistance(getWorldPosition(unit), this.root.position) <= e2R + getCollisionRadius(unit)) {
          applyStatus(unit, { id: 'leesinE_slow', type: 'SLOW', duration: e.slowDuration, value: skillVal(e.slowPercentByLevel, lvl) / 100, decayLinear: true, source: this });
          this._leesinStatusFx('LeeSin_Base_E_Debuff_Cas', unit, 'leesinE_slow'); // 174차: 둔화 동안 발밑 불꽃
        }
      }
      this._leesinPlayInstantRecastClip(['Spell3_b_idle.ASU_LeeSin.anm'], ['Spell3_b_moving.ASU_LeeSin.anm']);
      this._leesinOnSkillUsed();
      debugSkillHit('Lee Sin E (무력화)', this._leesin.eMarkHits[0], { count: this._leesin.eMarkHits.length });
      this._leesin.eMarkHits = [];
      return;
    }
    if (!this.canStartNewAction()) return;
    // 26차: 1타 쿨다운 확인. 예전엔 쿨다운을 설정만 하고 확인하지 않아, 빗나가거나 2타를 쓴 직후 바로 다시 쓸 수 있었다.
    if (!free && this.cooldowns.E > 0) { showSkillToast(`E - 쿨다운 ${this.cooldowns.E.toFixed(1)}s 남음`); return; }
    if (!free && this.mp < e.energy1) { debugSkillMiss('Lee Sin E', '기력 부족'); return; }
    if (!free) { this.mp -= e.energy1; this.cooldowns.E = abilityHasteCooldown(this, e.cooldown); updateBars(this); }
    this._clearActionTimers();
    // 버그 수정: 폭풍 판정도 시전 시간(0.25초)이 끝날 때 발생(예전엔 즉시).
    this._leesinPlayCast({ actionKey: 'leesinE', clips: ['Spell3'], lockSec: e.castTimeSec || 0.25, state: STATE.E_CAST, exitIdle: ['Spell3_ToIdle'], onRelease: () => {
      const now = performance.now();
    // 174차: 원작 형식 - 왼손 앞 폭발 + 땅에 퍼지는 금빛 충격(원작 애니메이션 이벤트 Spell3의 두 이펙트를 판정 순간에)
    if (_leLolPlay(this, 'LeeSin_Base_E_cas', 'fixed', { position: this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.9, 0)).addScaledVector(new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion), BASE_UNIT * 0.35) })) {
      _leLolPlay(this, 'LeeSin_Base_E_AOE_Explosion', 'fixed', { position: this.root.position.clone() });
    } else {
    vfx.spawn('e', this.root.position.clone());
    // 26차: 판정 반경(e.range)만큼 퍼지는 지면 충격파로 E 범위를 보여 준다.
    if (typeof vfx.groundShockwave === 'function') vfx.groundShockwave(this.root.position, lolRangeToWorld(e.range), 0xffc04d, 0.45);
    }
    const hits = findEnemiesInRadius(this.root.position, e.range);
    if (hits.length) {
      const lvl = Math.max(1, this.skillLevels.E || 1);
      for (const h of hits) {
        const dmg = skillVal(e.damageByLevel, lvl) + e.adRatio * this.stats.attackDamage;
        applyDamage(h.unit, { rawDamage: dmg, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1 });
        _leLolPlay(this, 'LeeSin_Base_E_AOE_Tar', 'fixed', { position: _leHitPos(h.unit) }); // 174차
      }
      this._leesin.eMarkHits = hits.map((h) => h.unit);
      this._leesin.eMarkExpiresAt = now + e.markDuration * 1000;
      this._leesinOnSkillUsed();
      debugSkillHit('Lee Sin E (폭풍)', hits[0].unit, { count: hits.length });
    } else debugSkillMiss('Lee Sin E (폭풍)', 'no target in range');
    } });
  
};

// Extracted from CharacterController: _leesinCastR
CharacterController.prototype._leesinCastR = function(free) { 
    if (isSilenced(this)) return;
    if (isCrowdControlled(this)) return;
    if (!this.canStartNewAction()) return;
    if (!this.currentTarget || this.currentTarget.hp <= 0) { debugSkillMiss('Lee Sin R', 'no currentTarget selected'); return; }
    const cd = this._champData(); const r = cd.R;
    if (!isInRange(this, this.currentTarget, r.range)) { debugSkillMiss('Lee Sin R', 'out of range'); return; }
    if (!this._payCost('R', free)) return;
    const target = this.currentTarget;
    const lvl = Math.max(1, this.skillLevels.R || 1);
    const dmg = skillVal(r.damageByLevel, lvl) + r.bonusAdRatio * this._getBonusAD();
    this.faceDirectionInstant(new THREE.Vector3().subVectors(target.mesh.position, this.root.position).setY(0));
    this._clearActionTimers();
    // 시전 시간 0.25초 뒤 발차기가 꽂힌다(예전엔 시전 즉시 피해/넉백).
    this._leesinPlayCast({
      actionKey: 'leesinR', clips: ['Spell4'], lockSec: r.castTimeSec || 0.25, state: STATE.R_CAST, exitIdle: ['Spell4_ToIdle'],
      onRelease: () => { if (target && target.hp > 0) this._leesinRKick(target, dmg, lvl); },
    });
};

// 용의 분노 착탄: 대상 피해 + 공중에 뜸 + 넉백. 날아가는 대상과 부딪힌 다른 적은
// 같은 피해 + (차인 대상 추가 체력의 12/15/18%) + 1초 공중에 뜸(원작) - 예전엔
// collisionBonusHpRatioByLevel 데이터만 있고 충돌 판정이 아예 없었다.
CharacterController.prototype._leesinRKick = function(target, dmg, lvl) {
    const r = this._champData().R;
    // 174차: 원작 형식 - 불꽃 발차기, 대상 폭발, 날아가는 동안 불덩이
    const kickDir = new THREE.Vector3().subVectors(target.mesh.position, this.root.position).setY(0);
    if (_leLolPlay(this, 'LeeSin_Base_R_kick_cas', 'fixed', { position: this.root.position.clone(), dir: kickDir })) {
      _leLolPlay(this, 'LeeSin_Base_R_unit_impact', 'fixed', { position: _leHitPos(target) });
      _leLolPlay(this, 'LeeSin_Base_R_self_mis', 'unit', { unit: target, key: 'rFly', stopAfter: r.knockbackSec || 0.8 });
    } else vfx.spawn('r', this.root.position.clone());
    applyDamage(target, { isUltimate: true, rawDamage: dmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1 });
    applyStatus(target, { id: 'leesinR_air', type: 'KNOCKUP', duration: r.airborneDuration, value: 1 });
    const from = target.mesh.position.clone();
    const dir = new THREE.Vector3().subVectors(from, this.root.position); dir.y = 0;
    if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
    const pullDist = lolRangeToWorld(r.knockbackDistance);
    const to = from.clone().addScaledVector(dir, pullDist);
    target._pullState = { from, to, duration: r.knockbackSec || 0.8, elapsed: 0 };
    // 경로 충돌: 넉백 선분(from→to)에서 (차인 대상 반경 + 상대 반경) 안에 들어오는 적.
    const kickedRadius = typeof getCollisionRadius === 'function' ? getCollisionRadius(target) : 0;
    const bonusHp = getUnitBonusHealth(target); // 180차: 챔피언의 추가 체력(예전 bonusHealth 칸은 챔피언에 없어 늘 0이었다)
    const collideDmg = dmg + bonusHp * (skillVal(r.collisionBonusHpRatioByLevel, lvl) / 100);
    const units = typeof getTargetableEnemyUnits === 'function' ? getTargetableEnemyUnits() : [];
    for (const u of units) {
      if (!u || u === target || u.hp <= 0) continue;
      const p = getWorldPosition(u); if (!p) continue;
      const rel = new THREE.Vector3(p.x - from.x, 0, p.z - from.z);
      const along = rel.dot(dir);
      if (along < 0 || along > pullDist) continue;
      const lateral = Math.sqrt(Math.max(0, rel.lengthSq() - along * along));
      if (lateral > lolRangeToWorld(CHAMPION_DATA.leesin.R.collisionRadius || 160) + getCollisionRadius(u)) continue; // 81차: 날아가는 대상 충돌 반경 160(PC 위키)
      // 차인 대상이 그 지점에 도달하는 시각에 맞춰 판정.
      const t = this._champTimeout(() => {
        if (u.hp <= 0) return;
        applyDamage(u, { isUltimate: true, rawDamage: collideDmg, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1 });
        applyStatus(u, { id: 'leesinR_collide_air', type: 'KNOCKUP', duration: r.collisionAirborneSec || 1, value: 1 });
        _leLolPlay(this, 'LeeSin_Base_R_impact', 'fixed', { position: _leHitPos(u) }); // 174차
        debugSkillHit('Lee Sin R (충돌)', u, { dmg: Math.round(collideDmg) });
      }, (along / Math.max(1e-6, pullDist)) * (r.knockbackSec || 0.8) * 1000);
      // _actionTimers에 넣지 않는다 - 리 신이 곧바로 다른 행동을 시작해도(그때
      // _clearActionTimers가 불림) 이미 날아가는 대상의 충돌 판정은 취소되면 안 된다.
      void t;
    }
    debugSkillHit('Lee Sin R', target, { pullDistWorld: pullDist.toFixed(2) });
  
};


// 80차: Q2(공명의 일격)·W(방호) 돌진 속도 = 1350 + 이동 속도 100%(PC 위키). world 단위/초.
CharacterController.prototype._leesinDashSpeedWorld = function() {
  const msW = typeof getFinalMoveSpeed === 'function' ? getFinalMoveSpeed(this.stats) : 0;
  const msLol = msW > 0 ? worldDistanceToLol(msW) : (CHAMPION_DATA.leesin.stats.moveSpeed || 345);
  return lolRangeToWorld(1350 + msLol);
};

// 94차(원작): 강철의 의지(W2)는 모든 피해 흡혈 10~26%(4초) - 평타뿐 아니라 Q·E·R 피해로도 회복한다. 예전엔 평타에서만 회복했다.
// 공용 피해 경로(applyDamage·applyDamageToMinion)가 실제로 입힌 피해(dealt)로 부른다. 챔피언이 아닌 대상에게 준 광역·지속 피해는
// 다른 모든 피해 흡혈과 같이 33%만.
function leesinOmnivampOnDamage(source, target, dealt, result) {
  if (!source || source.championId !== 'leesin' || !(dealt > 0) || typeof getStatus !== 'function') return;
  const st = getStatus(source, 'leesinW_vamp');
  if (!st || !(st.expiresAt > performance.now())) return;
  const eff = target && !target.isChampion && result && (result.isAoE || result.isStatusTick) ? 0.33 : 1;
  source.hp = Math.min(source.maxHp, source.hp + dealt * st.value * eff * (typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(source) : 1));
  if (typeof updateBars === 'function') updateBars(source);
}


/* ---------------------------------------------------------------
   174차: 원작 형식 이펙트 - 상태에 딸린 이펙트(켜고 끄기)
   --------------------------------------------------------------- */
// 대상의 상태(statusId)가 남은 동안 이펙트를 켠다 - 풀리거나(정화 포함) 대상이 죽으면 끈다. 대상마다 하나.
CharacterController.prototype._leesinStatusFx = function(name, unit, statusId) {
  const m = this._leesinFx || (this._leesinFx = new Map());
  const k = name + '|' + (unit.uid || entityIdSafe(unit));
  if (m.has(k)) return;
  const key = 'st' + (this._leesinFxSeq = (this._leesinFxSeq || 0) + 1);
  if (_leLolPlay(this, name, 'unit', { unit, key })) m.set(k, { key, unit, test: () => unit.hp > 0 && !!getStatus(unit, statusId) });
};
// 조건(test)이 참인 동안 켜 두는 이펙트 - 이름표 k가 같으면 한 번만
CharacterController.prototype._leesinWhileFx = function(k, name, at, opts, test) {
  const m = this._leesinFx || (this._leesinFx = new Map());
  if (m.has(k)) return;
  const key = 'wh' + (this._leesinFxSeq = (this._leesinFxSeq || 0) + 1);
  if (_leLolPlay(this, name, at, Object.assign({}, opts, { key }))) m.set(k, { key, unit: opts.unit || this, test });
};
function entityIdSafe(u) { if (!u._leeFxId) u._leeFxId = 'u' + (entityIdSafe.n = (entityIdSafe.n || 0) + 1); return u._leeFxId; }
CharacterController.prototype._leesinLolStopAll = function() {
  _leLolStop(this, 'rFly', true);
  if (this._leesinFx) { for (const f of this._leesinFx.values()) _leLolStop(this, f.key, true); this._leesinFx.clear(); }
};
CharacterController.prototype._leesinUpdate = function() {
  if (this.championId !== 'leesin' || !this._leesin) return;
  if (!_leLolOn()) { if (typeof leeLolVfxLoad === 'function') leeLolVfxLoad(); return; } // 176차: 리 신이 나오면 미리 읽어 첫 스킬부터 원작 형식으로
  const L = this._leesin, now = performance.now(), alive = this.hp > 0;
  // 패시브(질풍격): 강화 평타가 남은 동안 두 손이 청록으로 빛난다(원작 P_buf_L은 손 전체 빛까지 - 붙은 메시)
  const passiveOn = () => this.hp > 0 && L.passiveHitsLeft > 0 && !!getStatus(this, 'leesinPassive_as');
  if (alive && passiveOn()) {
    this._leesinWhileFx('pL', 'LeeSin_Base_P_buf_L', 'bone', { bone: 'L_Hand', attachModel: true }, passiveOn);
    this._leesinWhileFx('pR', 'LeeSin_Base_P_buf_R', 'bone', { bone: 'R_Hand' }, passiveOn);
  }
  // Q 표식: 대상 발밑 고리·머리 위 문양과 노란 눈 - 표식이 사라지거나 공명의 일격을 쓰면 끈다
  const qt = L.qMarkTarget;
  if (qt && qt.hp > 0 && now < L.qMarkExpiresAt) {
    const qOn = () => L.qMarkTarget === qt && qt.hp > 0 && performance.now() < L.qMarkExpiresAt;
    this._leesinWhileFx('qMark|' + entityIdSafe(qt), 'LeeSin_Base_Q_tar_indicator', 'unit', { unit: qt }, qOn);
    this._leesinWhileFx('qEye|' + entityIdSafe(qt), 'LeeSin_Base_Q_SonicWave_tar_Watched_01', 'unit', { unit: qt }, qOn);
  }
  // E 폭풍에 맞아 드러난 적: 머리 위 노란 눈(무력화를 쓰거나 표식 시간이 끝나면 끈다)
  if (L.eMarkHits && L.eMarkHits.length && now < L.eMarkExpiresAt) {
    for (const u of L.eMarkHits) {
      if (!u || !(u.hp > 0)) continue;
      this._leesinWhileFx('eEye|' + entityIdSafe(u), 'LeeSin_Base_E_Debuff_onEnemy', 'unit', { unit: u }, () => u.hp > 0 && L.eMarkHits.includes(u) && performance.now() < L.eMarkExpiresAt);
    }
  }
  // W: 보호막이 남은 동안 거품(리 신·아군), 강철의 의지 동안 발밑 주황 고리
  if (alive && getShieldById(this, 'leesinW') > 0) this._leesinWhileFx('wSelf', 'LeeSin_Base_W_Shield', 'unit', {}, () => this.hp > 0 && getShieldById(this, 'leesinW') > 0);
  if (L.wAlly && L.wAlly.hp > 0 && getShieldById(L.wAlly, 'leesinW_ally_' + entityIdSafe(this)) > 0) {
    const a = L.wAlly;
    this._leesinWhileFx('wAlly|' + entityIdSafe(a), 'LeeSin_Base_W_Shield', 'unit', { unit: a }, () => a.hp > 0 && getShieldById(a, 'leesinW_ally_' + entityIdSafe(this)) > 0);
  }
  if (alive && getStatus(this, 'leesinW_vamp')) this._leesinWhileFx('wIron', 'LeeSin_Base_W_ironWill_armor', 'unit', {}, () => this.hp > 0 && !!getStatus(this, 'leesinW_vamp'));
  // 돌진 꼬리: 공명의 일격(청록)·방호(청록) 돌진 동안
  const dashKey = this._dashState && (this.currentActionKey === 'leesinQ2' ? 'q' : this.currentActionKey === 'leesinW' ? 'w' : null);
  if (dashKey) this._leesinWhileFx('dash' + dashKey, dashKey === 'q' ? 'LeeSin_Base_Q_Dash_Trail' : 'LeeSin_Base_W_Dash_ToAlly_Trail', 'unit', {}, () => !!this._dashState && this.hp > 0);
  // 조건이 끝난 이펙트를 끈다
  if (this._leesinFx) for (const [k, f] of this._leesinFx) {
    if (f.test()) continue;
    _leLolStop(this, f.key); this._leesinFx.delete(k);
  }
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.leesin = {
  onHit(c, target, ctx) { c._leesinOnBasicAttackHit(target, !!ctx.isCritical); }, // 174차: 치명타 적중 이펙트 구분
};

// 196차: 캐릭터 본체(character_controller.js) 안의 리 신 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.leesin = {
  update(c, dt) { c._leesinUpdate(dt); },
  onDeath(c) { if (typeof c._leesinLolStopAll === 'function') c._leesinLolStopAll(); }, // 174차(197차에 옮김)
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 사용자가 지정한 Attack1~Attack4를 순서대로 반복한다. 평타 칸을 만든 뒤 실제 GLB 클립명이 잘못 추론되지 않도록 이름을 다시 고정한다.
CHAMPION_ACTION_DATA_HOOKS.leesin = {
  attackClips(resolver) { const v = actionDbClips('leesin', 'attackAnimationNames', resolver); return v.length ? v : null; },
  adjust(data, resolver) {
    const leeDb = championAbilityDatabase.leesin;
    const idleClip = (leeDb.idleAnimationNames || []).find((n) => resolver.clipByName(n));
    if (idleClip) data.idle = { clips: [idleClip] };
    (leeDb.attackAnimationNames || []).forEach((name, i) => {
      const key = `attack${i + 1}`;
      if (resolver.clipByName(name) && data[key]) data[key].clips = [name];
    });
  },
};
