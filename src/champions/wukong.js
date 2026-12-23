/* ============================================================
   오공(Wukong) 전투 로직 - 186차, 192차(추정 확인·분신 유닛·원작 형식 이펙트)
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 wukong 항목(출처는 그쪽 주석). 192차에 위키(wiki.leagueoflegends.com)의 스킬 문서·펫 정보와
   게임 데이터로 186차의 추정을 확인해 고쳤다. 이펙트는 원작 형식(wukong_lol_vfx.js) - 못 읽으면 예전 단순 도형.

   - 패시브(바위 피부): 추가 방어력(레벨 1~18: 4.5~10)과 5초마다 최대 체력 0.35% 회복. 오공·분신이 평타·스킬로 적 챔피언에게
     피해를 줄 때마다(R 틱 하나하나 포함) 1중첩(5초, 맞힐 때마다 새로 고침, 최대 5 = 효과 6배). 지속이 끝나면 1초마다 1중첩씩 사라진다.
   - Q(파쇄격): 즉시. 다음 평타(6초 안)의 사거리 +135~175, 추가 물리 피해(20~120 + 추가 공격력 50%), 맞은 적 방어력 10~30% 감소 3초.
     오공·분신의 평타 타이머 초기화. 오공·분신이 적에게 피해를 줄 때마다 Q 재사용 대기시간 0.5초 감소.
   - W(분신 전사): 커서 방향으로 100~300 돌진(속도 900)하며 1초 투명(평타 선딜이 끝나면 깨진다). 돌진 중에도 모든 스킬을 쓸 수 있다.
     제자리에 4초 동안 움직이지 않는 분신 - 적이 고르고 때릴 수 있는 유닛(체력 = 오공의 현재 체력, 방어력·마법 저항력 = 오공의 값,
     포탑 피해에 즉사, 처치하면 골드 25·경험치 44). 사거리 275 평타(피해 35~55%) - 오공이 평타하는 대상 → 오공이 마지막으로 피해를 준 적
     → 가장 가까운 유닛. Q 강화·E 공격 속도를 받고 R을 따라 한다. R 회전 중에 W를 쓰면 회전이 분신에게 넘어간다.
   - E(근두운 급습): 적(650)에게 돌진(속도 1050). 대상 주변(700) 적 최대 2명에게 분신이 함께 날아간다.
     맞은 적마다 마법 피해 80~240(+주문력 100%). 오공은 5초 동안 공격 속도 +40~60%.
   - R(회전격): 즉시. 2초 동안 회전 - 반경 315 적에게 0.25초마다 피해(초당 총 공격력 137.5% + 대상 최대 체력 4/6/8%), 대상마다 한 번 0.6초 공중에 뜸
     (오공·분신 통틀어). 유체화, 이동 속도 +20%, 평타 불가. 0.5초 뒤 다시 누르면 끝난다. 처음 0.3초는 다른 스킬을 못 쓰고 그 뒤 쓰면 끊긴다.
     끝나고 1초 뒤부터 첫 사용 8초 안에 한 번 더(비용 없음). 재사용 대기시간은 효과가 다 끝난 뒤 시작한다.
   ============================================================ */

const WUKONG_GOLD = 0xffcf4a;
// 투명(오공 W): 시야 계산(vision_system.js)이 이 함수로 투명한 유닛을 가린다 - 적 포탑 범위 안이거나 드러내기 효과로만 보인다.
function unitIsInvisible(u) {
  return !!(u && u._wukong && u._wukong.stealthUntil > performance.now() && u.hp > 0);
}
function _wukongViewTeam() {
  if (typeof visionSystem !== 'undefined' && visionSystem && visionSystem.viewTeam) return visionSystem.viewTeam;
  return (typeof controller !== 'undefined' && controller && controller.team) || PLAYER_TEAM;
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
// R 처음 0.3초는 다른 스킬을 못 쓴다(위키 Cyclone "Other abilities are disabled for the first 0.3 seconds")
CharacterController.prototype._wukongSpinLocked = function() {
  const s = this._wukong;
  return !!(s && s.spin && performance.now() - s.spin.start < this._champData().R.abilityLockSec * 1000);
};
function _wukongHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  if ((u.team || ENEMY_TEAM) === (c.team || PLAYER_TEAM)) return false;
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
// 원작 형식 이펙트(없으면 false - 그때만 단순 도형)
function _wkFx(c, name, at, opts) {
  return typeof wukongLolPlay === 'function' && wukongLolPlay(c, 'MonkeyKing_Base_' + name, at, opts);
}
function _wkFxStop(c, key, hard) { if (typeof wukongLolStop === 'function') wukongLolStop(c, key, hard); }
// R 회전 표시(원작 형식 이펙트가 없을 때) - 반경 315 금빛 고리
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
  return 1 + (s ? s.stacks : 0) * p.stackMultiplier;
};
CharacterController.prototype._wukongPassiveArmor = function() {
  if (!this._wukong) return 0;
  const p = this._champData().passive;
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  return (p.armorLevel1 + (p.armorLevel18 - p.armorLevel1) * (lvl - 1) / 17) * this._wukongStackMult();
};
// 오공·분신이 적에게 피해를 준 한 번마다: 챔피언이면 패시브 1중첩, 어떤 적이든 Q 재사용 대기시간 0.5초 감소.
CharacterController.prototype._wukongOnHitEnemy = function(target, fromClone = false) {
  const s = this._wukong; if (!s || !target) return;
  const now = performance.now();
  if (!fromClone && !target.isStructure) { s.lastHit = target; s.lastHitAt = now; }
  if (target.isChampion || typeof target.championId === 'string') {
    const p = this._champData().passive;
    s.stacks = Math.min(p.maxStacks, s.stacks + 1);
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
  if (!this._wukongCastGate() || this._wukongSpinLocked()) return;
  if (!this._payCost('Q', free)) return;
  const q = this._champData().Q, s = this._wukong, now = performance.now();
  if (s.spin) this._wukongEndSpin('ability'); // 회전 중 다른 스킬 = 회전이 끝난다
  s.qLvl = Math.max(1, this.skillLevels.Q || 1);
  s.qUntil = now + q.buffDurationSec * 1000;
  const cl = s.clone;
  if (cl) {
    cl.qArmed = true; cl.nextAttackAt = Math.min(cl.nextAttackAt, now); // 분신의 다음 평타도 강화 + 평타 타이머 초기화
    // 이번 R 사용 중에 만든(회전을 넘겨받은) 분신만 Q로 회전이 끊긴다(위키 Cyclone 참고)
    if (cl.spin && cl.spin.transferred) this._wukongEndCloneSpin(cl);
  }
  if (typeof this.resetAttackTimer === 'function') this.resetAttackTimer(); // 평타 초기화
  const clips = ['Crit'].filter((c) => this.findAnimation && this.findAnimation(c)); // 게임 데이터 MonkeyKingQAttack = Crit
  if (clips.length) this.registerAttackOverride({ id: 'wukongQ', clips, priority: 10, oneShot: true, uses: 1, durationSec: q.buffDurationSec, beatsCrit: true });
  // 여의봉 양 끝이 빛난다(원작 Q_Buf_A·B) - 강화 평타를 쓰거나 시간이 끝나면 끈다
  const a = _wkFx(this, 'Q_Buf_A', 'bone', { bone: 'weapon_a_bend4', key: 'qA' });
  const b = _wkFx(this, 'Q_Buf_B', 'bone', { bone: 'weapon_b_bend4', key: 'qB' });
  if (!a && !b) _wukongFx(this.root.position);
  // 아직 맞지 않은 평타(선딜 중)에 Q를 쓰면 그 평타를 끊고 강화 평타(Crit)로 다시 휘두른다 - 평타 초기화 스킬이라
  if (this.currentActionKey && /^(attack|crit)/.test(this.currentActionKey) && this.currentPhase !== 'RECOVERY' && this.currentTarget) {
    this._clearActionTimers(); this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = false;
    if (typeof this._resumeAfterAction === 'function') this._resumeAfterAction();
  }
  debugSkillHit('Wukong Q(파쇄격) 준비', this);
};
CharacterController.prototype._wukongQSwingFx = function(windup, key) {
  const w = Math.max(0, Number(windup) || 0), lead = Math.min(0.18, w);
  this._champTimeout(() => {
    if (key && this.currentActionKey !== key) return; // 그사이 평타가 끊겼다(스윙 시작 직후 runAction이 이 key로 바꾼다)
    for (const bone of ['weapon_a_bend4', 'weapon_b_bend4']) _wkFx(this, 'Q_Swing', 'bone', { bone, stopAfter: lead + 0.06 });
  }, (w - lead) * 1000);
};
CharacterController.prototype._wukongConsumeQ = function() {
  if (!this._wukong) return;
  this._wukong.qUntil = 0;
  this.clearAttackOverride('wukongQ');
  _wkFxStop(this, 'qA'); _wkFxStop(this, 'qB');
};
CharacterController.prototype._wukongQOnHit = function(target, mult = 1) {
  const q = this._champData().Q, lvl = (this._wukong && this._wukong.qLvl) || Math.max(1, this.skillLevels.Q || 1);
  const bonus = this._wukongQBonus(lvl) * mult;
  if (bonus > 0) applyDamage(target, { rawDamage: bonus, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this });
  if (target.hp > 0 && !target.isStructure) {
    applyStatus(target, { id: 'wukongQ_shred', type: 'ARMOR_SHRED', duration: q.shredSec, value: skillVal(q.armorShredByLevel, lvl) / 100, source: this });
    _wkFx(this, 'Q_Tar_debuff_01', 'unit', { unit: target, stopAfter: q.shredSec }); // 방어구가 깨진 표시(발밑 고리·머리 위 방패)
  }
  if (!_wkFx(this, 'Q_tar_01', 'unit', { unit: target })) _wukongFx(getWorldPosition(target));
  return bonus;
};
// controller_combat.js _onBasicAttackHit()에서 - 근접 평타는 선딜이 끝나는 순간 맞는다(투명도 이때 깨진다)
CharacterController.prototype._wukongOnBasicAttackHit = function(target, overrideId, isCritical = false) {
  if (!target || !this._wukong) return;
  this._wukongBreakStealth();
  if (overrideId === 'wukongQ' || this._wukongQArmed()) {
    const bonus = this._wukongQOnHit(target);
    this._wukongConsumeQ();
    debugSkillHit('Wukong Q(파쇄격)', target, { bonus: bonus.toFixed(1) });
  } else _wkFx(this, isCritical ? 'BA_tar_crit_01' : 'BA_tar_01', 'unit', { unit: target });
  this._wukongOnHitEnemy(target);
};
// 구조물을 친 평타 - 투명이 깨지고, 강화 평타면 추가 물리 피해만(방어력 감소 없음)
CharacterController.prototype._wukongOnStructureHit = function(target, applyFn) {
  this._wukongBreakStealth();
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
// 평타를 시작하기 직전(controller_combat.js _beginAttackSwing): 도는 동안은 평타를 못 한다.
CharacterController.prototype._wukongBeforeAttack = function() {
  return !this._wukongSpinning();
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
// 분신 몸: 오공 모델을 지금 자세로 복제(재질도 복제 - 오공이 반투명해져도 분신은 그대로). E 분신도 이 몸을 쓴다.
CharacterController.prototype._wukongCloneBody = function(pos, dir, mirror = true) {
  if (!this.model || typeof cloneSkeleton !== 'function' || typeof scene === 'undefined' || !scene) return null;
  try {
    const clone = cloneSkeleton(this.model);
    clone.traverse((o) => { if (o.isMesh && o.material) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); });
    clone.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m.userData.wkPrev) { m.transparent = m.userData.wkPrev.t; m.opacity = m.userData.wkPrev.o; m.depthWrite = m.userData.wkPrev.d; delete m.userData.wkPrev; } });
    const wrap = new THREE.Group();
    wrap.scale.copy((this.model.parent && this.model.parent.scale) || new THREE.Vector3(1, 1, 1));
    wrap.add(clone);
    const outer = new THREE.Group();
    outer.add(wrap);
    outer.position.set(pos.x, this.root.position.y, pos.z);
    if (dir && dir.lengthSq() > 1e-8) outer.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().setY(0).normalize());
    else outer.quaternion.copy(this.root.quaternion);
    scene.add(outer);
    if (mirror && typeof netMirror === 'function') netMirror(outer, { via: [this, '_wukongCloneBody', pos, dir] });
    outer.userData.wkModel = clone;
    return outer;
  } catch (err) { console.error('[Wukong] 분신 몸 오류(무시):', err); return null; }
};
// 194차: 분신 몸 재질(원작 MonkeyKing_Base_W_copy_01 - 몸 텍스처를 빨간 곳이 초록인 tx_cm_copy로 바꾼다. 공식 W 영상에서 남는 분신이 초록빛).
// 아군 쪽에서만 바꾼다[추정] - 적에게는 진짜 오공과 구별되지 않아야 한다(체력바와 같은 이유). 보는 사람마다 따로 정하므로 네트워크로 보내지 않는다.
// W 분신에만 쓰고 E 잔상(같은 몸)에는 쓰지 않는다.
CharacterController.prototype._wukongCloneCopyFx = function(body) {
  if (!body || !body.userData.wkModel || (this.team || PLAYER_TEAM) !== _wukongViewTeam() || typeof wukongLolFx !== 'function') return;
  body.userData.wkCopyFx = wukongLolFx(this, 'MonkeyKing_Base_W_copy_01', 'model', { unit: { root: body, model: body.userData.wkModel }, untilDetached: true });
};
// 분신 체력바: 오공 체력바와 같은 모양(색·이름) - 적에게는 진짜 오공과 구별되지 않는다. 내 분신은 아군 색.
CharacterController.prototype._wukongCloneBar = function() {
  const ref = this.healthBarLabelDiv, cls = (ref && ref.className) || '';
  let kind = /\benemy\b/.test(cls) ? 'enemy' : /\bally\b/.test(cls) ? 'ally' : /\bself\b/.test(cls) ? 'ally' : ((this.team || PLAYER_TEAM) === _wukongViewTeam() ? 'ally' : 'enemy');
  const nameEl = ref && ref.querySelector && ref.querySelector('.cb-name');
  const name = nameEl ? nameEl.textContent : (kind === 'enemy' && typeof _botChampionName === 'function' ? _botChampionName('wukong') : '');
  const div = typeof makeChampBarDiv === 'function' ? makeChampBarDiv(kind, name) : null;
  let y = BASE_UNIT * 1.8 + 2.55;
  if (this.root && this.root.children) for (const o of this.root.children) if (o.isCSS2DObject) { y = o.position.y; break; }
  return { div, y };
};
function _wukongCloneBarUpdate(u) {
  if (u && u.labelDiv && typeof updateChampBar === 'function') updateChampBar(u.labelDiv, { hp: u.hp, maxHp: u.maxHp, shield: 0, level: u.champLevel || 1 });
}
// 분신 유닛: 적 대상 목록(wukongCloneUnits)에 들어가 적 챔피언·봇·미니언·포탑이 고르고 때릴 수 있다. 피해는 takeDamage로 받는다.
CharacterController.prototype._wukongMakeCloneUnit = function(body, hp, maxHp) {
  const w = this._champData().W, owner = this;
  const r = lolRangeToWorld(w.cloneRadius);
  const bar = this._wukongCloneBar();
  let label = null;
  if (typeof CSS2DObject === 'function' && bar.div) { label = new CSS2DObject(bar.div); label.position.set(0, bar.y, 0); body.add(label); }
  const u = {
    isWukongClone: true, isChampion: true, owner, team: this.team || PLAYER_TEAM,
    mesh: body, body: body.userData.wkModel, labelDiv: bar.div, label, labelHeight: bar.y,
    hp, maxHp, shield: 0, shieldEntries: [], statusEffects: [],
    armor: (this.stats && this.stats.armor) || 0, magicResist: (this.stats && this.stats.magicResist) || 0,
    radius: r, collisionRadius: r, collisionHeight: this.modelHeight || BASE_UNIT * 1.8, selectionRadius: r * 1.3, modelHeight: this.modelHeight,
    champLevel: this.champLevel || 1, itemHealingReceivedBonusPercent: 0, itemShieldReceivedBonusPercent: 0,
    mixer: body.userData.wkModel ? new THREE.AnimationMixer(body.userData.wkModel) : null, action: null, actionName: null,
    takeDamage(amount, source) { owner._wukongCloneTakeDamage(u, amount, source); },
  };
  wukongCloneUnits.push(u);
  _wukongCloneBarUpdate(u);
  this._wukongCloneAnim(u, 'Idle1', true);
  return u;
};
// 온라인 참가자 쪽: 방장과 같은 번호의 분신 유닛을 만든다(클릭해 공격하면 방장에게 그 번호가 간다). 체력·동작은 wukongCloneNet으로 받는다.
CharacterController.prototype._wukongCloneNetBody = function(pos, dir, id, hp, maxHp) {
  const body = this._wukongCloneBody(pos, dir, false);
  if (!body) return null;
  this._wukongCloneCopyFx(body);
  const u = this._wukongMakeCloneUnit(body, hp, maxHp);
  u.remote = true;
  if (typeof assignEntityId === 'function' && id != null) assignEntityId(u, id);
  return body;
};
CharacterController.prototype._wukongCloneAnim = function(u, name, loop = false) {
  if (!u || !u.mixer) return;
  const clip = this.findAnimation && this.findAnimation(name); if (!clip) return;
  const a = u.mixer.clipAction(clip);
  if (u.action && u.action !== a) u.action.fadeOut(0.08);
  a.reset(); a.setLoop(loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity); a.clampWhenFinished = !loop; a.fadeIn(0.08).play();
  u.action = a; u.actionName = name;
};
// 분신 동작·체력 - 방장 쪽에서 부르면 온라인 참가자 쪽에서도 같은 분신에 그대로 재생된다(net_session.js NET_FX_METHODS).
const wukongCloneNet = {
  anim(u, name, loop = false) { if (u && u.isWukongClone && u.owner) u.owner._wukongCloneAnim(u, name, !!loop); },
  hp(u, hp) { if (u && u.isWukongClone && typeof hp === 'number') { u.hp = hp; _wukongCloneBarUpdate(u); } },
};
// 참가자 화면: 방장이 만든 분신의 애니메이션을 돌리고, 사라진 몸은 목록에서 뺀다
function wukongCloneNetTick(dt) {
  for (let i = wukongCloneUnits.length - 1; i >= 0; i--) {
    const u = wukongCloneUnits[i];
    if (!u.remote) continue;
    if (!u.mesh || !u.mesh.parent) { if (u.mixer) u.mixer.stopAllAction(); wukongCloneUnits.splice(i, 1); continue; }
    if (u.mixer) u.mixer.update(dt);
  }
}
CharacterController.prototype._wukongClonePlay = function(cl, name, loop = false) {
  if (!cl || !cl.unit) return;
  wukongCloneNet.anim(cl.unit, name, loop);
};
// 분신이 받는 피해: 포탑 피해면 바로 죽는다(위키). 챔피언이 처치하면 골드 25·경험치 44.
CharacterController.prototype._wukongCloneTakeDamage = function(u, amount, source) {
  if (!u || u.hp <= 0) return;
  const src = typeof resolveDamageSource === 'function' ? resolveDamageSource(source, u) : source;
  u.hp = (src && src.isTurret) ? 0 : Math.max(0, u.hp - Math.max(0, amount || 0));
  wukongCloneNet.hp(u, u.hp);
  if (u.hp > 0) return;
  const s = this._wukong;
  if (s && s.clone && s.clone.unit === u) {
    const w = this._champData().W;
    if (src && typeof src.championId === 'string' && src !== this && (src.team || ENEMY_TEAM) !== u.team && rewardGameActiveSafe()) {
      const at = u.mesh.position.clone().add(new THREE.Vector3(0, (u.modelHeight || 1.8) + 0.3, 0));
      if (typeof grantGold === 'function') grantGold(src, w.cloneGold, { at });
      if (typeof gainExperience === 'function') gainExperience(src, w.cloneExp);
    }
    debugSkillHit('Wukong W 분신 처치됨', u, { by: src ? (src.championId || (src.isTurret ? 'turret' : src.isMinion ? 'minion' : '?')) : '?' });
    this._wukongRemoveClone();
  }
};
function rewardGameActiveSafe() { return typeof rewardGameActive !== 'function' || rewardGameActive(); }
CharacterController.prototype._wukongCastW = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate() || (typeof isRooted === 'function' && isRooted(this)) || this._wukongSpinLocked()) return;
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
  // 회전 중이면 남은 회전을 분신에게 넘긴다(위키 "Casting W during an ability's effects transfers them to the clone")
  const spinLeft = s.spin && s.spin.until > now ? s.spin : null;
  if (spinLeft) this._wukongEndSpin('transfer');
  // 분신(남은 분신은 사라진다)
  this._wukongRemoveClone();
  const body = this._wukongCloneBody(from, dir, false);
  const cl = { pos: from.clone(), dir: dir.clone(), until: now + w.cloneSec * 1000, lvl, mult: skillVal(w.cloneDamageByLevel, lvl) / 100, body, unit: null,
    nextAttackAt: now + 250, pendingHit: null, qArmed: false, spin: null, ring: null };
  if (body) {
    this._wukongCloneCopyFx(body);
    cl.unit = this._wukongMakeCloneUnit(body, Math.max(1, this.hp), Math.max(1, this.maxHp));
    if (typeof netMirror === 'function') netMirror(body, { via: [this, '_wukongCloneNetBody', from, dir, entityId(cl.unit), cl.unit.hp, cl.unit.maxHp], rootOnly: true });
  }
  s.clone = cl;
  if (spinLeft) this._wukongStartCloneSpin(cl, spinLeft, true);
  // 투명 + 돌진
  s.stealthUntil = now + w.stealthSec * 1000;
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'wukongW'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = true;
  this.setState(STATE.W_CAST);
  this.playFirstAvailable(['Crit'], { loop: THREE.LoopOnce, fade: 0.05, clampWhenFinished: false }); // 게임 데이터 MonkeyKingDecoy = Crit
  const duration = Math.max(0.05, worldDistanceToLol(getHorizontalDistance(from, to)) / w.dashSpeed);
  this._dashState = { from, to, duration, elapsed: 0, faceDir: dir.clone(),
    onArrive: () => { if (this.currentActionKey === 'wukongW') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); } } };
  if (!_wkFx(this, 'W_cas_ally_01', 'fixed', { position: from, dir, enemyName: 'MonkeyKing_Base_W_cas_enemy_01', team: this.team })) _wukongFx(from, 0xfff2c0);
  debugSkillHit('Wukong W(분신 전사)', this, { dist: distLol.toFixed(0), transferSpin: !!spinLeft });
};
CharacterController.prototype._wukongRemoveClone = function() {
  const s = this._wukong; if (!s || !s.clone) return;
  const cl = s.clone; s.clone = null;
  const u = cl.unit;
  if (u) {
    u.hp = 0;
    const i = wukongCloneUnits.indexOf(u); if (i >= 0) wukongCloneUnits.splice(i, 1);
    if (u.mixer) u.mixer.stopAllAction();
    if (u.labelDiv && u.labelDiv.parentNode) u.labelDiv.parentNode.removeChild(u.labelDiv);
    for (const c of (typeof listChampionUnits === 'function' ? listChampionUnits() : [])) if (c && c.currentTarget === u) c.currentTarget = null;
  }
  _wkFxStop(this, 'rClone', true);
  if (cl.body) {
    if (!_wkFx(this, 'W_death_ally_01', 'fixed', { position: cl.body.position.clone(), enemyName: 'MonkeyKing_Base_W_death_enemy_01', team: this.team })) _wukongFx(cl.body.position, 0xfff2c0);
    if (cl.body.userData.wkCopyFx) { cl.body.userData.wkCopyFx.stop(true); cl.body.userData.wkCopyFx = null; }
    if (cl.body.parent) cl.body.parent.remove(cl.body);
    cl.body.traverse((x) => { if (x.isMesh && x.material) for (const m of (Array.isArray(x.material) ? x.material : [x.material])) m.dispose(); });
  }
  _wukongDispose(cl.ring);
};
// 분신 평타 대상(위키): 오공이 평타하는 대상 → 오공이 마지막으로 피해를 준 적 → 사거리 안 가장 가까운 적 유닛(구조물 제외[추정]).
CharacterController.prototype._wukongCloneRangeW = function(cl, u) {
  const s = this._wukong;
  const rangeLol = this._champData().W.cloneRange + (cl.qArmed ? skillVal(this._champData().Q.rangeBonusByLevel, s.qLvl || Math.max(1, this.skillLevels.Q || 1)) : 0);
  return lolRangeToWorld(rangeLol) + getCollisionRadius(cl.unit || this) + getCollisionRadius(u);
};
CharacterController.prototype._wukongClonePickTarget = function(cl) {
  const s = this._wukong;
  const ok = (u) => { if (!_wukongHittable(this, u)) return false; const up = getWorldPosition(u); return !!up && getHorizontalDistance(cl.pos, up) <= this._wukongCloneRangeW(cl, u); };
  const atk = this.currentTarget;
  if (atk && (this.isChasing || (this.currentActionKey && /^(attack|crit)/.test(this.currentActionKey)) || this.state === STATE.ATTACK) && ok(atk)) return atk;
  if (s.lastHit && ok(s.lastHit)) return s.lastHit;
  let best = null, bestD = Infinity;
  for (const u of getAllEnemyUnits()) {
    if (u === (cl.unit) || !ok(u)) continue;
    if (typeof visionSystem !== 'undefined' && visionSystem && visionSystem.enabled && typeof visionSystem.isVisibleTo === 'function' && !visionSystem.isVisibleTo(this.team || PLAYER_TEAM, u)) continue;
    const d = getHorizontalDistance(cl.pos, getWorldPosition(u));
    if (d < bestD) { best = u; bestD = d; }
  }
  return best;
};
CharacterController.prototype._wukongTickClone = function(dt) {
  const s = this._wukong, cl = s.clone, now = performance.now();
  const u = cl.unit;
  if (now >= cl.until || !this._wukongIsAlive() || (u && u.hp <= 0)) { this._wukongRemoveClone(); return; }
  if (u) {
    if (u.mixer) u.mixer.update(dt);
    u.armor = (this.stats && this.stats.armor) || 0; u.magicResist = (this.stats && this.stats.magicResist) || 0; u.champLevel = this.champLevel || 1;
    if (typeof tickStatusEffects === 'function' && u.statusEffects.length) tickStatusEffects(u, dt);
    if (u.label) u.label.position.set(0, u.labelHeight, 0);
    if (u.hp <= 0) { this._wukongRemoveClone(); return; }
  }
  if (cl.spin) {
    this._wukongTickSpin(cl.spin, cl.pos, cl.mult, true);
    if (cl.ring) cl.ring.position.set(cl.pos.x, 0.06, cl.pos.z);
    if (now >= cl.spin.until) this._wukongEndCloneSpin(cl);
    return;
  }
  const stunned = u && typeof isStunned === 'function' && isStunned(u);
  // 평타 - 맞는 순간(선딜 뒤) 피해
  if (cl.pendingHit && now >= cl.pendingHit.at) {
    const { target, q } = cl.pendingHit; cl.pendingHit = null;
    if (!stunned && _wukongHittable(this, target)) {
      const raw = (this.stats.attackDamage || 0) * cl.mult;
      applyDamage(target, { rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isBasicAttack: false, isAbility: false, isPet: true, source: this });
      if (q && target.hp > 0) this._wukongQOnHit(target, cl.mult);
      else if (!q) _wkFx(this, 'BA_tar_01', 'unit', { unit: target });
      this._wukongOnHitEnemy(target, true);
    }
  }
  if (stunned || now < cl.nextAttackAt || cl.pendingHit) return;
  const target = this._wukongClonePickTarget(cl);
  if (!target) { if (u && u.actionName !== 'Idle1' && (!u.action || !u.action.isRunning())) this._wukongClonePlay(cl, 'Idle1', true); return; }
  let interval = typeof getAttackInterval === 'function' ? getAttackInterval(this.stats) : NaN;
  if (!(interval > 0)) interval = 1 / Math.max(0.2, (this.stats.baseAttackSpeed || 0.69) * (1 + (this.stats.bonusAttackSpeedPercent || 0) / 100));
  const tp = getWorldPosition(target), d = new THREE.Vector3(tp.x - cl.pos.x, 0, tp.z - cl.pos.z);
  if (d.lengthSq() > 1e-8) { d.normalize(); if (cl.body) cl.body.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d); }
  const q = cl.qArmed; cl.qArmed = false;
  const clip = q ? 'Crit' : (Math.random() < 0.5 ? 'Attack1' : 'Attack2');
  this._wukongClonePlay(cl, clip, false);
  if (!q && cl.unit) _wkFx(this, clip === 'Attack1' ? 'BA_01_Swipe' : 'BA_02_Swipe', 'unit', { unit: cl.unit, dir: d }); // 분신은 애니메이션 이벤트가 없어 휘두를 때 직접 낸다
  cl.pendingHit = { target, q, at: now + interval * (this.stats.windupPercent || 0.2083) * 1000 };
  cl.nextAttackAt = now + interval * 1000;
};

/* ---------------- E - 근두운 급습 ---------------- */
CharacterController.prototype._wukongEDamage = function(u, lvl) {
  const e = this._champData().E;
  const raw = skillVal(e.damageByLevel, lvl) + e.apRatio * (this.stats.abilityPower || 0);
  const dealt = applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
  if (!_wkFx(this, 'E_tar_01', 'unit', { unit: u })) _wukongFx(getWorldPosition(u));
  this._wukongOnHitEnemy(u);
  return dealt;
};
// E 분신(대상 주변 적에게 날아가는 반투명 오공) - 모양만(분신 몸과 같은 복제, 대상 지정 불가)
CharacterController.prototype._wukongEGhost = function(from) {
  const g = this._wukongCloneBody(from, null);
  if (!g) return null;
  g.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { m.transparent = true; m.opacity = 0.5; m.depthWrite = false; } });
  return g;
};
CharacterController.prototype._wukongCastE = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate() || (typeof isRooted === 'function' && isRooted(this)) || this._wukongSpinLocked()) return;
  const e = this._champData().E;
  const target = this.currentTarget;
  if (!target || !_wukongHittable(this, target)) return;
  if (!isInRange(this, target, e.range)) return;
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  if (this._wukong.spin) this._wukongEndSpin('ability');
  const from = this.root.position.clone();
  const tp = getWorldPosition(target);
  // 대상 주변(700) 적 최대 2명 - 챔피언 먼저, 가까운 순[추정 - 위키·데이터에 고르는 순서가 없다]
  const extra = getAllEnemyUnits().filter((u) => u !== target && _wukongHittable(this, u) && getHorizontalDistance(getWorldPosition(u), tp) <= lolRangeToWorld(e.extraTargetRange))
    .sort((a, b) => ((b.isChampion ? 1 : 0) - (a.isChampion ? 1 : 0)) || (getHorizontalDistance(getWorldPosition(a), tp) - getHorizontalDistance(getWorldPosition(b), tp)))
    .slice(0, e.extraTargets);
  const speed = lolRangeToWorld(e.dashSpeed);
  for (const u of extra) {
    const up = getWorldPosition(u), gd = new THREE.Vector3().subVectors(up, from).setY(0);
    this._wukong.ghosts.push({ target: u, pos: from.clone(), speed, lvl, body: this._wukongEGhost(from), until: performance.now() + 3000 });
    _wkFx(this, 'E_Mis_self_01', 'path', { position: from, dir: gd, length: gd.length(), speed }); // 분신이 탄 구름(대상 쪽으로 같은 속도)
  }
  const dir = new THREE.Vector3().subVectors(tp, from).setY(0);
  if (dir.lengthSq() > 1e-8) { dir.normalize(); this.faceDirectionInstant(dir); }
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = 'wukongE'; this.currentPhase = 'ACTIVE'; this.phaseCancelable = false;
  this.setState(STATE.E_CAST);
  this.playFirstAvailable(['Spell1'], { loop: THREE.LoopRepeat, fade: 0.05 }); // [추정] 데이터에 E 동작 이름이 없다 - 반복 클립 Spell1(구름을 탄 자세)
  _wkFx(this, 'E_Mis_self_01', 'unit', { key: 'eRide' }); // 오공이 탄 구름(돌진 동안)
  const stopDist = lolRangeToWorld(e.endOffset);
  this._dashState = {
    from, to: tp.clone().setY(from.y), duration: 3, elapsed: 0, faceDir: dir.clone(),
    follow: { target, speed, stopDist, lastTargetPos: tp.clone() },
    onArrive: () => {
      _wkFxStop(this, 'eRide');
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
// 회전 한 번(오공 또는 분신): 0.25초마다 반경 315 적에게 피해. 공중에 뜸은 같은 사용(cast) 안에서 대상마다 한 번(오공·분신 공유 knocked).
CharacterController.prototype._wukongTickSpin = function(sp, center, mult, fromClone) {
  const r = this._champData().R, now = performance.now();
  while (sp.nextTick <= now && sp.ticksDone < sp.ticks) {
    sp.ticksDone++; sp.nextTick += r.tickSec * 1000;
    for (const { unit } of findEnemiesInRadius(center, r.radius)) {
      if (!_wukongHittable(this, unit)) continue;
      const raw = (r.adRatioPerSec * (this.stats.attackDamage || 0) + skillVal(r.maxHpPercentPerSecByLevel, sp.lvl) / 100 * (unit.maxHp || 0)) * r.tickSec * mult;
      applyDamage(unit, { isUltimate: true, rawDamage: raw, damageType: DAMAGE_TYPE.PHYSICAL, isCritical: false, critMultiplier: 1, armorPenPercent: this.armorPenPercent || 0, isPet: fromClone, source: this });
      if (!sp.hitFx.has(unit)) { sp.hitFx.add(unit); _wkFx(this, 'R_tar_01', 'unit', { unit }); }
      if (!sp.knocked.has(unit) && unit.hp > 0) {
        sp.knocked.add(unit);
        applyStatus(unit, { id: 'wukongR_knockup', type: 'KNOCKUP', duration: r.knockupSec, value: 1, source: this });
        const dir = new THREE.Vector3().subVectors(getWorldPosition(unit), center).setY(0);
        if (!_wkFx(this, 'R_tar_dir_01', 'unit', { unit, dir })) _wukongFx(getWorldPosition(unit));
      }
      this._wukongOnHitEnemy(unit, fromClone); // 피해 한 번마다 패시브 1중첩·Q 0.5초
    }
  }
};
function _wukongNewSpin(r, now, lvl, knocked, castNo) {
  return { start: now, until: now + r.spinSec * 1000, nextTick: now + r.tickSec * 1000, ticks: Math.round(r.spinSec / r.tickSec), ticksDone: 0, knocked, hitFx: new Set(), lvl, castNo };
}
CharacterController.prototype._wukongStartSpin = function(castNo) {
  const r = this._champData().R, s = this._wukong, now = performance.now();
  const knocked = new Set();
  s.spin = _wukongNewSpin(r, now, s.rLvl, knocked, castNo);
  applyStatus(this, { id: 'wukongR_ms', type: 'MS_BUFF', duration: r.spinSec, value: r.moveSpeedPercent / 100 });
  applyStatus(this, { id: 'wukongR_ghost', type: 'GHOST', duration: r.spinSec, value: 1, source: this }); // 유체화(위키)
  this.setSubState('R', r.spinSec);
  if (!_wkFx(this, 'R_Cas_01', 'unit', { key: 'rSpin' })) { if (!s.ring) s.ring = _wukongMakeSpinRing(r.radius); }
  // 평타 도중(선딜·후딜)이나 회전 마무리 동작 중에 쓰면 그 동작을 끊고 바로 돈다(회전 중엔 평타를 못 한다)
  if (this.currentActionKey && /^(attack|crit|wukongRLeave)/.test(this.currentActionKey) && !this._dashState) {
    this._clearActionTimers(); this.currentActionKey = null; this.currentPhase = null; this.phaseCancelable = false;
    if (typeof this._resumeAfterAction === 'function') this._resumeAfterAction();
  }
  // 동작: 여의봉 회전(Spell4)을 반복 - 서 있든 걷든(ability DB의 R substateLocomotion)
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Spell4'], { loop: THREE.LoopRepeat, fade: 0.06 });
  // 분신도 따라 돈다(같은 사용 - 공중에 뜸 공유)
  if (s.clone) this._wukongStartCloneSpin(s.clone, s.spin, false);
};
// 분신 회전: transferred = 회전 중에 W로 넘겨받은 회전(남은 시간만, Q로 끊긴다)
CharacterController.prototype._wukongStartCloneSpin = function(cl, src, transferred) {
  const r = this._champData().R, now = performance.now();
  cl.spin = transferred ? { ...src, hitFx: new Set(), transferred: true } : _wukongNewSpin(r, now, src.lvl, src.knocked, src.castNo);
  if (transferred) cl.spin.nextTick = Math.max(now, src.nextTick);
  cl.pendingHit = null;
  if (!cl.unit || !_wkFx(this, 'R_Cas_01', 'unit', { unit: cl.unit, key: 'rClone' })) { if (!cl.ring) cl.ring = _wukongMakeSpinRing(r.radius); }
  this._wukongClonePlay(cl, 'Spell4', true);
};
CharacterController.prototype._wukongEndCloneSpin = function(cl) {
  cl.spin = null; _wukongDispose(cl.ring); cl.ring = null;
  _wkFxStop(this, 'rClone');
  this._wukongClonePlay(cl, 'Spell2', false); // 게임 데이터 SpinToWinLeave = Spell2
  cl.nextAttackAt = Math.max(cl.nextAttackAt, performance.now() + 300);
};
// 오공 회전 끝(시간 다 됨·다시 누름·다른 스킬·W로 넘김·죽음). 첫 사용이 끝나면 1초 뒤부터 두 번째를 쓸 수 있고, 두 번째가 끝나면 재사용 대기시간 시작.
CharacterController.prototype._wukongEndSpin = function(reason) {
  const s = this._wukong; if (!s || !s.spin) return;
  const sp = s.spin, now = performance.now(), r = this._champData().R;
  s.spin = null;
  _wukongDispose(s.ring); s.ring = null;
  _wkFxStop(this, 'rSpin');
  clearStatus(this, 'wukongR_ms'); clearStatus(this, 'wukongR_ghost');
  this.clearSubState('R');
  if (sp.castNo === 1 && s.rWindowUntil > now) s.rSecondFrom = now + r.recastLockSec * 1000;
  else this._wukongStartRCooldown();
  // 회전이 저절로 끝나거나 다시 눌러 끝내면 마무리 동작(Spell2). 다른 스킬·W로 끊기면 그 스킬 동작이 바로 나온다.
  if ((reason === 'time' || reason === 'recast') && !this.currentActionKey && !this._dashState) {
    if (this.findAnimation && this.findAnimation('Spell2')) {
      this.currentActionKey = 'wukongRLeave'; this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
      this.playFirstAvailable(['Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false }); // 게임 데이터 SpinToWinLeave = Spell2
      this._champTimeout(() => { if (this.currentActionKey === 'wukongRLeave') { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); } }, 350);
    } else this._resumeAfterAction();
  } else if (reason === 'ability' && !this.currentActionKey && !this._dashState) this._resumeAfterAction();
};
CharacterController.prototype._wukongStartRCooldown = function() {
  const s = this._wukong;
  s.rWindowUntil = 0; s.rSecondFrom = 0;
  if (s.rCdSec > 0) this.cooldowns.R = abilityHasteCooldown(this, s.rCdSec, 'R');
  s.rCdSec = 0;
};
CharacterController.prototype._wukongCastR = function(mouseWorldPoint, free = false) {
  if (!this._wukongCastGate()) return;
  const r = this._champData().R, s = this._wukong, now = performance.now();
  // 도는 중 다시 누름 = 회전 끝(0.5초 뒤부터)
  if (s.spin) {
    if (now - s.spin.start >= r.endRecastAfterSec * 1000) { this._wukongEndSpin('recast'); debugSkillHit('Wukong R(회전격 - 끝냄)', this); }
    return;
  }
  if (s.rWindowUntil > now && s.rCdSec > 0) {
    // 두 번째 사용(비용 없음) - 첫 회전이 끝나고 1초 뒤부터, 첫 사용 8초 안
    if (!s.rSecondFrom || now < s.rSecondFrom) { if (typeof showSkillToast === 'function' && s.rSecondFrom) showSkillToast(`R - ${((s.rSecondFrom - now) / 1000).toFixed(1)}초 뒤 다시 사용 가능`); return; }
    s.rWindowUntil = now; // 두 번째를 썼다 - 이 회전이 끝나면 재사용 대기시간
    this._wukongStartSpin(2);
    debugSkillHit('Wukong R(회전격 - 두 번째)', this);
    return;
  }
  if (!this._payCost('R', free)) return;
  s.rLvl = Math.max(1, this.skillLevels.R || 1);
  s.rCdSec = skillVal(r.cooldown, s.rLvl);
  this.cooldowns.R = 0; // 재사용 대기시간은 효과가 다 끝난 뒤
  s.rWindowUntil = now + r.recastWindowSec * 1000;
  s.rSecondFrom = 0;
  this._wukongStartSpin(1);
  debugSkillHit('Wukong R(회전격)', this);
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._wukongUpdate = function(dt) {
  if (this.championId !== 'wukong' || !this._wukong) return;
  if (typeof wukongLolVfxUpdate === 'function') wukongLolVfxUpdate(this);
  const s = this._wukong, now = performance.now(), p = this._champData().passive;
  // 패시브: 지속이 끝나면 1초마다 1중첩씩 사라진다(FallOffRate 1)
  if (s.stacks > 0 && now >= s.stackUntil) { s.stacks--; s.stackUntil = now + p.fallOffSec * 1000; this.recomputeStats(); }
  // 패시브 회복(5초마다 최대 체력 0.35% × 중첩 배율)
  if (this._wukongIsAlive() && this.hp < this.maxHp) {
    const heal = this.maxHp * p.hpPercentPer5 * this._wukongStackMult() * dt / 5 * (typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(this) : 1);
    this.hp = Math.min(this.maxHp, this.hp + heal);
  }
  if (s.qUntil && s.qUntil <= now) this._wukongConsumeQ();
  // 투명: 평타 선딜이 끝나 맞는 순간 깨진다. 자기 팀 화면에서는 반투명
  this._wukongApplyTranslucent(unitIsInvisible(this) && (this.team || PLAYER_TEAM) === _wukongViewTeam());
  // R
  if (s.spin) {
    this._wukongTickSpin(s.spin, this.root.position, 1, false);
    if (s.ring) s.ring.position.set(this.root.position.x, 0.06, this.root.position.z);
    // 도는 동안 E 공격 속도 지속시간을 새로 고친다(위키 Cyclone)
    const as = getStatus(this, 'wukongE_as');
    if (as && as.expiresAt - now < this._champData().E.attackSpeedSec * 1000 - 50) as.expiresAt = now + this._champData().E.attackSpeedSec * 1000;
    if (s.spin && now >= s.spin.until) this._wukongEndSpin('time');
  }
  // 두 번째를 안 쓰고 8초가 지나면 재사용 대기시간 시작
  if (!s.spin && s.rCdSec > 0 && s.rWindowUntil && now >= s.rWindowUntil) this._wukongStartRCooldown();
  if (s.clone) this._wukongTickClone(dt);
  if (s.ghosts.length) this._wukongTickGhosts(dt);
};
CharacterController.prototype._wukongReset = function() {
  const s = this._wukong;
  if (s) {
    this._wukongRemoveClone();
    for (const g of s.ghosts) if (g.body && g.body.parent) g.body.parent.remove(g.body);
    _wukongDispose(s.ring);
    _wkFxStop(this, 'rSpin', true); _wkFxStop(this, 'qA', true); _wkFxStop(this, 'qB', true); _wkFxStop(this, 'eRide', true);
    this._wukongApplyTranslucent(false);
    if (typeof this.clearAttackOverride === 'function') this.clearAttackOverride('wukongQ');
  }
  this._wukong = { stacks: 0, stackUntil: 0, qUntil: 0, qLvl: 1, stealthUntil: 0, translucent: false, clone: null, ghosts: [], lastHit: null, lastHitAt: 0,
    spin: null, ring: null, rWindowUntil: 0, rSecondFrom: 0, rCdSec: 0, rLvl: 1 };
};
// 죽으면: 투명·회전·분신·E 분신을 거둔다. 남은 R 두 번째 사용 창도 닫고 재사용 대기시간을 시작한다.
CharacterController.prototype._wukongOnDeath = function() {
  const s = this._wukong; if (!s) return;
  s.stealthUntil = 0; this._wukongApplyTranslucent(false);
  if (s.spin) this._wukongEndSpin('death');
  _wukongDispose(s.ring); s.ring = null;
  this._wukongRemoveClone();
  for (const g of s.ghosts) if (g.body && g.body.parent) g.body.parent.remove(g.body);
  s.ghosts = [];
  _wkFxStop(this, 'eRide', true);
  if (s.rCdSec > 0) this._wukongStartRCooldown();
  this._wukongConsumeQ();
};
if (typeof window !== 'undefined') { window.wukongCloneNet = wukongCloneNet; window.wukongCloneNetTick = wukongCloneNetTick; }

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.wukong = {
  // 186차: R 도는 중엔 평타 없음(192차: 투명은 선딜이 끝나 맞는 순간 깨진다 - _wukongOnBasicAttackHit)
  canStartAttackSwing(c) { return typeof c._wukongBeforeAttack !== 'function' || c._wukongBeforeAttack(); },
  onHit(c, target, ctx) { c._wukongOnBasicAttackHit(target, ctx.overrideId, ctx.isCritical); }, // 186차: 파쇄격 강화 평타·바위 피부 중첩·Q 재사용 대기시간 감소
  deferOverrideConsume: ['wukongQ'], // 186차: 파쇄격도 실제로 맞힐 때 소모(_wukongConsumeQ)
  // 264차: 파쇄격 내려치기 금빛 자국(공식 Q1 영상 4.85~4.95초) - 맞기 직전 0.18초 동안만 여의봉 양 끝을 따라간다(선딜 내내 내면 들어 올리는 동작에도 줄이 남는다)
  onAttackSwingStart(c, info) { if (info && info.overrideId === 'wukongQ') c._wukongQSwingFx(info.windup, info.key); },
  onStructureHit(c, target, applyFn) { if (typeof c._wukongOnStructureHit === 'function') c._wukongOnStructureHit(target, applyFn); }, // 186차: 파쇄격 추가 피해는 구조물에도
};

// 196차: 캐릭터 본체(character_controller.js) 안의 오공 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.wukong = {
  adjustResists(c) { c.stats.armor += c._wukongPassiveArmor(); }, // 186차: 패시브(바위 피부)
  bonusAttackRangeLol(c) { return c._wukongRangeBonusLol(); }, // 186차: Q 강화 평타 사거리 +135~175
  update(c, dt) { c._wukongUpdate(dt); },
  onDeath(c) { if (typeof c._wukongOnDeath === 'function') c._wukongOnDeath(); }, // 186차: 투명·회전·분신 정리(197차에 옮김)
};

// ---------------- 200차: 행동 데이터(action_timing.js buildActionData)에서 옮겨 온 클립 선택 ----------------
// 192차: 치명타 평타는 Spell3(게임 데이터 MonkeyKingCritAttack의 애니메이션). 이름이 Crit인 클립은 Q(파쇄격) 강화 평타다.
CHAMPION_ACTION_DATA_HOOKS.wukong = {
  adjust(data, resolver) {
    if (!resolver.clipByName('Spell3')) return;
    const timing = deriveActionTiming(resolver.clipByName('Spell3'), { fireRatio: 0.5 });
    data.crit = { clips: ['Spell3'], timeScale: 1.0, ...timing, cancelable: true, cancelToMove: true, cancelToSpell: true, dmg: 24 };
  },
};
