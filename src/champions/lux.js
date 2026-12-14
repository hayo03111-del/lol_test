/* ============================================================
   럭스(Lux) 전투 로직 - 47차
   ------------------------------------------------------------
   사용자가 만든 럭스 확장(별도 HTML에 붙여 넣은 코드 + 임베드 GLB)을 저장소 구조로 옮기며 다시 짰다. 수치는 전부
   champion_data.js의 lux 항목(출처·추정 표시도 그쪽 주석).

   - 패시브(광채): 공격 스킬에 맞은 적에게 6초 표식. 기본 공격·R이 표식을 터뜨려 추가 마법 피해.
   - Q(빛의 속박): 피할 수 있는 직선 스킬샷(투사체 line 모드, maxHits 2) - 처음 맞은 둘에게 피해 + 속박.
   - W(프리즘 보호막): 지팡이가 사거리 끝까지 갔다가 럭스에게 돌아온다. 지나가며 닿은 아군(과 럭스)에게 갈 때·올 때 각각 보호막.
   - E(광휘의 특이점): 지정 위치(최대 1100)로 날아가 반경 310 영역을 만든다 - 안의 적 둔화. 다시 누르거나 5초가 지나면 터져
     피해 + 1초 추가 둔화. 날아가는 중에 다시 누르면 도착하자마자 터진다.
     (사용자 확장의 E 문제: 매 프레임 바닥 원을 새로 만들어 깜빡이고 무거웠다, 조준 표시 값이 함수가 아닌 숫자라 표시가 안 맞았다,
      재사용이 시전 게이트·마나 검사에 막힐 수 있었다 - 영역·투사체 메시를 하나씩 만들어 옮기고, 재사용은 게이트 없이 바로 처리한다.)
   - R(최후의 섬광): 1초 시전 뒤 3400 직선 전체에 피해. 맞은 적의 표식을 먼저 터뜨리고 새 표식을 남긴다.
   ============================================================ */

// 169차: 원작 형식 이펙트(lux_lol_vfx.js) - 데이터를 읽었으면 true(예전 단순 이펙트는 건너뛴다)
const _luxLolPlay = (c, name, at, opts) => typeof luxLolPlay === 'function' && luxLolPlay(c, name, at, opts);
const _luxLolOn = () => typeof luxLolVfxActive === 'function' && luxLolVfxActive();
const _luxLolStop = (c, key, hard) => { if (typeof luxLolStop === 'function') luxLolStop(c, key, hard); };
let _luxFxSerial = 0;
const _luxFxKey = (prefix, u) => prefix + ':' + (u._luxFxId || (u._luxFxId = ++_luxFxSerial)); // 대상마다 따로 끄는 이펙트(표식·보호막)
const _luxFxY = () => BASE_UNIT * 0.8; // 탄 높이(예전 구체 메시와 같다)

CharacterController.prototype._luxIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._luxAimDir = function(mouseWorldPoint) {
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  return dir.setY(0).normalize();
};
CharacterController.prototype._luxSpellDamage = function(u, raw, isUltimate = false) {
  if (!u || u.hp <= 0 || u.isStructure) return 0;
  return applyDamage(u, { isUltimate, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
};

/* ---------------- 패시브 - 광채 ---------------- */
CharacterController.prototype._luxMark = function(u) {
  if (!u || u.hp <= 0 || u.isStructure) return;
  const had = (this._lux.marks.get(u) || 0) > performance.now();
  this._lux.marks.set(u, performance.now() + this._champData().passive.durationSec * 1000);
  if (!had) _luxLolPlay(this, 'Lux_Base_P_debuff', 'unit', { unit: u, key: _luxFxKey('p', u) }); // 169차: 머리 위 무지개 별
};
// 표식이 있으면 터뜨린다(추가 마법 피해). 기본 공격 적중과 R에서 부른다.
CharacterController.prototype._luxDetonateMark = function(u, byBasicAttack = false) {
  const until = this._lux.marks.get(u);
  if (until == null) return false;
  this._lux.marks.delete(u);
  if (u) _luxLolStop(this, _luxFxKey('p', u), true);
  if (until <= performance.now() || !u || u.hp <= 0) return false;
  const p = this._champData().passive;
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  const raw = p.base + p.perLevel * lvl + p.apRatio * (this.stats.abilityPower || 0);
  // 91차: 평타로 터뜨리면 평타 추가 피해로 분류(스킬 증폭 제외). R 등 스킬로 터뜨리면 스킬 피해 그대로.
  if (byBasicAttack) { if (!u.isStructure) applyDamage(u, { rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, isBasicAttack: true, isOnHitBonus: true, isAbility: false, source: this }); }
  else this._luxSpellDamage(u, raw);
  if (!_luxLolPlay(this, 'Lux_Base_P_tar', 'unit', { unit: u }) && typeof vfx !== 'undefined') vfx.spawn('hit', getWorldPosition(u).clone().add(new THREE.Vector3(0, BASE_UNIT * 0.8, 0)), undefined, { color: 0xfff1a8 });
  return true;
};
CharacterController.prototype._luxOnBasicAttackHit = function(target) { this._luxDetonateMark(target, true); };

/* ---------------- 시전 공통 ---------------- */
// 시전 시간 동안 잠그고(clip 재생) fire()를 부른 뒤, 남은 모션은 이동으로 끊을 수 있는 후딜(이즈리얼과 같은 처리).
CharacterController.prototype._luxBeginCast = function(slot, dir, castTimeSec, fire) {
  const key = 'lux' + slot;
  this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clipName = 'Spell' + { Q: 1, W: 2, E: 3, R: 4 }[slot];
  const clip = this.findAnimation(clipName);
  this.playFirstAvailable([clipName], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._luxIsAlive()) return;
    this.currentPhase = 'ACTIVE';
    fire();
    if (this.currentActionKey !== key) return;
    this.currentPhase = 'RECOVERY'; this.phaseCancelable = true;
    if (this.pendingMove || this.pendingCast) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, castTimeSec * 1000);
  this._actionTimers.push(fireTimer);
  const doneTimer = this._champTimeout(() => {
    if (this.currentActionKey === key) { this.currentActionKey = null; this.currentPhase = null; this._resumeAfterAction(); }
  }, Math.max(castTimeSec + 0.05, clip ? clip.duration : castTimeSec + 0.3) * 1000);
  this._actionTimers.push(doneTimer);
};
CharacterController.prototype._luxCastGate = function(slot) {
  return this._luxIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
// 빛 구체 메시(Q 구체·W 지팡이·E 특이점) - 하나 만들어 옮기고 끝나면 지운다.
CharacterController.prototype._luxMakeOrb = function(color, size) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(BASE_UNIT * size, 14, 10), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false }));
  if (typeof scene !== 'undefined') scene.add(m);
  if (typeof netMirror === 'function') netMirror(m); // 100차: 온라인 대전 - 참가자 화면에도
  return m;
};
// 169차: 원작 형식 이펙트를 쓰면 구체 메시를 만들지 않는다(null)
CharacterController.prototype._luxMakeOrbUnlessLol = function(color, size) { return _luxLolOn() ? null : this._luxMakeOrb(color, size); };
CharacterController.prototype._luxDisposeMesh = function(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
};

/* ---------------- Q - 빛의 속박 ---------------- */
CharacterController.prototype._luxCastQ = function(mouseWorldPoint, free = false) {
  if (!this._luxCastGate('Q')) return;
  const q = this._champData().Q;
  const dir = this._luxAimDir(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  this._luxBeginCast('Q', dir, q.castTimeSec, () => {
    const from = this.root.position.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0));
    const raw = skillVal(q.damageByLevel, lvl) + q.apRatio * (this.stats.abilityPower || 0);
    const orb = this._luxMakeOrbUnlessLol(0xfff0a0, 0.16);
    const proj = projectiles.spawn({
      from, speed: lolRangeToWorld(q.missileSpeed), color: 0xfff0a0, realmId: this.realmId, hidden: true,
      line: { dir, maxDist: lolRangeToWorld(q.range), halfWidth: lolRangeToWorld(q.width) * 0.5, maxHits: q.maxTargets || 2,
        filter: (u) => !u.isStructure, onMiss: () => debugSkillMiss('Lux Q(빛의 속박)', '맞은 대상 없음') },
      onHit: (u) => {
        if (this.championId !== 'lux') return;
        this._luxSpellDamage(u, raw);
        if (u.hp > 0) {
          applyStatus(u, { id: 'luxQ_root', type: 'ROOT', duration: q.rootDurationSec, value: 1, source: this });
          _luxLolPlay(this, 'Lux_Base_Q_tar', 'unit', { unit: u }); // 169차: 속박 고리(2초)
          this._luxMark(u);
        }
        debugSkillHit('Lux Q(빛의 속박)', u);
      },
    });
    if (!orb && _luxLolPlay(this, 'Lux_Base_Q_mis', 'proj', { proj, dir })) proj.quietHit = true; // 169차: 원작 형식 탄(적중 이펙트는 Q_tar)
    this._lux.orbs.push({ mesh: orb, proj });
  });
};

/* ---------------- W - 프리즘 보호막 ---------------- */
CharacterController.prototype._luxCastW = function(mouseWorldPoint, free = false) {
  if (!this._luxCastGate('W')) return;
  const w = this._champData().W;
  const dir = this._luxAimDir(mouseWorldPoint);
  if (!this._payCost('W', free)) return;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  // 207차(위키 "Effect starts at beginning of cast time"): 시전 시간(0.25초)이 시작될 때 바로 던진다 - 예전엔 0.25초 뒤.
  this._luxBeginCast('W', dir, w.castTimeSec, () => {});
  const origin = this.root.position.clone();
  const id = ++this._lux.serial;
  const kin = luxWandKinematics(w);
  const wand = { id, lvl, origin, dir: dir.clone(), pos: origin.clone(), leg: 0, t: 0, backSpeed: kin.vBack0, hit: new Set(), maxDist: lolRangeToWorld(w.range), mesh: this._luxMakeOrbUnlessLol(0xa8f0ff, 0.13) };
  if (!wand.mesh) _luxLolPlay(this, 'Lux_Base_W_mis', 'path', { position: origin.clone().setY(origin.y + _luxFxY()), dir, speed: kin.vOut0, accel: kin.accOut, length: wand.maxDist, stopAfter: kin.outTime, key: 'wMis:' + id }); // 169차 · 207차: 나가며 느려진다
  this._luxShieldUnit(this, wand); // 던지는 순간 럭스 자신도 받는다
  wand.hit.add(this);
  this._lux.wands.push(wand);
};
// 207차(위키): 지팡이는 나갈 때 느려지고 돌아올 때 빨라진다(원래 속도 2400). 나갈 때는 등감속(처음 1.3배 → 끝 0.7배 - 평균이 2400이라
// 끝까지 가는 시간은 예전과 같다), 돌아올 때는 0.7배에서 0.5초 동안 1.3배까지 빨라진다. 배율은 추정(champion_data W.speedOutMul 등).
function luxWandKinematics(w) {
  const V = lolRangeToWorld(w.missileSpeed), L = lolRangeToWorld(w.range);
  const om = w.speedOutMul || [1, 1], bm = w.speedBackMul || [1, 1];
  const vOut0 = V * om[0], vOut1 = V * om[1];
  const accOut = (vOut1 * vOut1 - vOut0 * vOut0) / (2 * L);
  const outTime = Math.abs(accOut) > 1e-9 ? (vOut1 - vOut0) / accOut : L / vOut0;
  const vBack0 = V * bm[0], vBack1 = V * bm[1];
  const accBack = (vBack1 - vBack0) / Math.max(1e-3, w.speedBackAccelSec || 0.5);
  return { vOut0, vOut1, accOut, outTime, vBack0, vBack1, accBack, L };
}
CharacterController.prototype._luxShieldUnit = function(u, wand) {
  const w = this._champData().W;
  const amount = (skillVal(w.shieldByLevel, wand.lvl) + w.shieldApRatio * (this.stats.abilityPower || 0)) * getShieldReceivedMultiplier(u);
  // 207차(위키): 대상마다 최대 2번 겹친다 - 남은 보호막에 더하고 지속시간을 갱신한다. 그 뒤 통과는 양·지속시간 모두 바꾸지 않는다.
  // 예전엔 갈 때·올 때 보호막이 따로(각자 2.5초) 쌓였고 횟수 제한이 없었다.
  const id = 'luxW:' + _luxFxKey('c', this);
  const stacks = this._lux.wStacks || (this._lux.wStacks = new Map());
  const now = performance.now();
  let st = stacks.get(u);
  const left = typeof getShieldById === 'function' ? getShieldById(u, id) : 0;
  if (!st || st.until <= now || !(left > 0)) st = { count: 0, until: 0 };
  if (st.count >= (w.maxStacks || 2)) return false;
  addShield(u, id, left + amount, w.shieldDurationSec); // 같은 id - 앞 보호막을 바꿔 넣는다(합·새 지속시간)
  st.count++; st.until = now + w.shieldDurationSec * 1000;
  stacks.set(u, st);
  updateBars(u);
  if (!_luxLolPlay(this, 'Lux_Base_W_tar_shield', 'unit', { unit: u, key: _luxFxKey('w', u), stopAfter: w.shieldDurationSec }) && typeof vfx !== 'undefined') vfx.spawn('hit', getWorldPosition(u).clone().add(new THREE.Vector3(0, BASE_UNIT * 0.9, 0)), undefined, { color: 0xbff4ff }); // 169차: 무지개 → 금빛 거품
  return true;
};
CharacterController.prototype._luxTickWands = function(dt) {
  const w = this._champData().W;
  const kin = luxWandKinematics(w), halfW = lolRangeToWorld(w.width) * 0.5;
  const alive = this._luxIsAlive();
  for (let i = this._lux.wands.length - 1; i >= 0; i--) {
    const wand = this._lux.wands[i];
    const prev = wand.pos.clone();
    if (wand.leg === 1 && !alive) { this._luxFizzleWand(i); continue; } // 207차: 돌아오던 중 럭스가 죽으면 사라진다
    if (wand.leg === 0) {
      wand.t = (wand.t || 0) + dt;
      const tt = Math.min(wand.t, kin.outTime);
      const traveled = Math.min(wand.maxDist, kin.vOut0 * tt + 0.5 * kin.accOut * tt * tt);
      wand.pos.copy(wand.origin).addScaledVector(wand.dir, traveled);
      if (traveled >= wand.maxDist - 1e-6 || wand.t >= kin.outTime) {
        wand.pos.copy(wand.origin).addScaledVector(wand.dir, wand.maxDist);
        this._luxShieldWandSeg(prev, wand, halfW);
        // 207차(위키): 럭스가 죽었으면 끝에서 사라진다(돌아오지 않는다)
        if (!alive) { this._luxFizzleWand(i); continue; }
        wand.leg = 1; wand.hit.clear(); wand.backSpeed = kin.vBack0;
        if (!wand.mesh) _luxLolPlay(this, 'Lux_Base_W_mis_return', 'path', { position: wand.pos.clone().setY(this.root.position.y + _luxFxY()), toUnit: this, speed: kin.vBack0, accel: kin.accBack, speedMax: kin.vBack1, key: 'wRet:' + wand.id }); // 169차: 럭스를 쫓아 돌아온다 · 207차: 빨라진다
        if (wand.mesh) wand.mesh.position.set(wand.pos.x, BASE_UNIT * 0.8, wand.pos.z);
        continue;
      }
    } else {
      wand.backSpeed = Math.min(kin.vBack1, (wand.backSpeed || kin.vBack0) + kin.accBack * dt);
      const step = wand.backSpeed * dt;
      const to = this.root.position.clone().setY(prev.y);
      const d = to.clone().sub(prev); const len = d.length();
      if (len <= step + 1e-6) wand.pos.copy(to); else wand.pos.addScaledVector(d.divideScalar(len), step);
    }
    this._luxShieldWandSeg(prev, wand, halfW);
    if (wand.mesh) wand.mesh.position.set(wand.pos.x, BASE_UNIT * 0.8, wand.pos.z);
    if (wand.leg === 1 && wand.pos.distanceTo(this.root.position.clone().setY(wand.pos.y)) < 1e-4) {
      if (!wand.hit.has(this)) { wand.hit.add(this); this._luxShieldUnit(this, wand); } // 돌아와 럭스에게 닿으면 한 번 더
      // 207차(위키): 돌아온 자리 주변 아군도 받는다(중심 판정, 지름 = 지팡이 폭)
      const rr = lolRangeToWorld(w.returnRadius || w.width * 0.5);
      for (const a of getAllyChampions(this)) {
        if (!a || a.hp <= 0 || wand.hit.has(a)) continue;
        const p = getWorldPosition(a); if (!p || Math.hypot(p.x - wand.pos.x, p.z - wand.pos.z) > rr) continue;
        wand.hit.add(a); this._luxShieldUnit(a, wand);
      }
      this._luxDisposeMesh(wand.mesh);
      _luxLolStop(this, 'wRet:' + wand.id); // 207차: 이름표 정리(이펙트는 닿으며 스스로 끝난다)
      this._lux.wands.splice(i, 1);
    }
  }
};

// 이번 프레임에 지나간 선분(prev → wand.pos)에 닿은 아군(죽음의 세계 등 상호작용 불가 대상 제외 - getAllyChampions가 걸러 줌).
// 한 번 지나갈 때 대상마다 한 번(wand.hit). 럭스가 죽은 뒤 나가는 지팡이는 럭스 자신을 건너뛴다.
CharacterController.prototype._luxShieldWandSeg = function(prev, wand, halfW) {
  const seg = wand.pos.clone().sub(prev).setY(0); const segLen = seg.length(); if (segLen > 0) seg.divideScalar(segLen);
  for (const a of [this, ...getAllyChampions(this)]) {
    if (!a || a.hp <= 0 || wand.hit.has(a)) continue;
    const p = getWorldPosition(a); if (!p) continue;
    const v = new THREE.Vector3(p.x - prev.x, 0, p.z - prev.z);
    const along = segLen > 0 ? Math.max(0, Math.min(segLen, v.dot(seg))) : 0;
    const dist = v.addScaledVector(seg, -along).length();
    if (dist > halfW + getCollisionRadius(a)) continue;
    wand.hit.add(a);
    this._luxShieldUnit(a, wand);
  }
};
CharacterController.prototype._luxFizzleWand = function(i) {
  const wand = this._lux.wands[i];
  if (!wand) return;
  this._luxDisposeMesh(wand.mesh);
  _luxLolStop(this, 'wMis:' + wand.id); _luxLolStop(this, 'wRet:' + wand.id);
  this._lux.wands.splice(i, 1);
};
// 207차: 럭스가 죽을 때 - 나가던 W 지팡이는 끝까지 가서 사라지고(위키), 나머지(E 영역·표식·돌아오던 지팡이)는 예전처럼 정리한다.
CharacterController.prototype._luxOnDeath = function() {
  const keep = ((this._lux && this._lux.wands) || []).filter((w) => w.leg === 0);
  if (this._lux) this._lux.wands = this._lux.wands.filter((w) => w.leg !== 0);
  this._luxReset();
  this._lux.wands = keep;
};

/* ---------------- E - 광휘의 특이점 ---------------- */
CharacterController.prototype._luxCastE = function(mouseWorldPoint, free = false) {
  const z = this._lux.zone;
  if (z) { // 재사용: 비용·시전 시간 없이 터뜨린다(날아가는 중이면 도착하자마자)
    if (z.ready) this._luxDetonateE(); else z.detonateOnArrival = true;
    return;
  }
  if (!this._luxCastGate('E')) return;
  const e = this._champData().E;
  const dir = this._luxAimDir(mouseWorldPoint);
  const maxW = lolRangeToWorld(e.range);
  const dist = mouseWorldPoint ? Math.min(maxW, new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0).length()) : maxW;
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  this._luxBeginCast('E', dir, e.castTimeSec, () => {
    const from = this.root.position.clone();
    const end = from.clone().addScaledVector(dir, dist);
    if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, end);
    this._lux.zone = {
      from, end, pos: from.clone(), lvl, ap: this.stats.abilityPower || 0, ready: false, expiresAt: Infinity, detonateOnArrival: false,
      orb: this._luxMakeOrbUnlessLol(0xffe58a, 0.2), area: null,
    };
    if (!this._lux.zone.orb) { // 169차: 원작 형식 탄
      const len = from.distanceTo(end), sp = lolRangeToWorld(e.missileSpeed);
      if (len > 1e-6) _luxLolPlay(this, 'Lux_Base_E_mis', 'path', { position: from.clone().setY(from.y + _luxFxY() * 0.75), dir: end.clone().sub(from), speed: sp, length: len, key: 'eMis', stopAfter: len / sp + 0.05 });
    }
  });
};
CharacterController.prototype._luxMakeZoneMesh = function(center, radiusWorld) {
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(radiusWorld, 48), new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(radiusWorld * 0.94, radiusWorld, 64), new THREE.MeshBasicMaterial({ color: 0xfff2b0, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = ring.rotation.x = -Math.PI / 2;
  g.add(disc, ring);
  g.position.set(center.x, 0.06, center.z);
  if (typeof scene !== 'undefined') scene.add(g);
  if (typeof netMirror === 'function') netMirror(g); // 100차
  return g;
};
CharacterController.prototype._luxTickZone = function(dt) {
  const z = this._lux.zone;
  if (!z) return;
  const e = this._champData().E;
  if (!z.ready) {
    const total = z.from.distanceTo(z.end);
    const traveled = Math.min(total, z.pos.distanceTo(z.from) + lolRangeToWorld(e.missileSpeed) * dt);
    if (total > 1e-6) z.pos.copy(z.from).lerp(z.end, traveled / total); else z.pos.copy(z.end);
    if (z.orb) z.orb.position.set(z.pos.x, BASE_UNIT * 0.6, z.pos.z);
    if (traveled >= total - 1e-6) {
      z.ready = true;
      z.expiresAt = performance.now() + e.zoneDurationSec * 1000;
      if (z.orb) {
        z.area = this._luxMakeZoneMesh(z.end, lolRangeToWorld(e.radius));
        z.orb.position.set(z.end.x, BASE_UNIT * 0.35, z.end.z);
      } else { // 169차: 파란 테두리·소용돌이 빛 영역(터지면 끈다)
        _luxLolStop(this, 'eMis');
        _luxLolPlay(this, 'Lux_Base_E_tar_aoe_green', 'fixed', { position: z.end.clone(), key: 'eZone' });
      }
      if (z.detonateOnArrival) { this._luxDetonateE(); return; }
    }
    return;
  }
  // 영역 안 적 둔화(머무는 동안 갱신) - 원작처럼 영역 크기는 일정, 테두리만 살짝 숨쉬듯 밝기 변화
  const slow = skillVal(e.slowPercentByLevel, z.lvl) / 100;
  for (const { unit } of findEnemiesInRadius(z.end, e.radius)) {
    if (!unit || unit.isStructure || !canRealmInteract(this, unit)) continue;
    applyStatus(unit, { id: 'luxE_slow', type: 'SLOW', duration: e.slowLingerSec || 1, value: slow, source: this }); // 94차(원작): 영역을 벗어나도 1초 더 둔화(예전 0.25초)
  }
  if (z.area) z.area.children[1].material.opacity = 0.55 + 0.2 * Math.sin(performance.now() / 160);
  if (performance.now() >= z.expiresAt) this._luxDetonateE();
};
CharacterController.prototype._luxDetonateE = function() {
  const z = this._lux.zone;
  if (!z || !z.ready) return;
  this._lux.zone = null;
  const e = this._champData().E;
  const raw = skillVal(e.damageByLevel, z.lvl) + e.apRatio * z.ap;
  const slow = skillVal(e.slowPercentByLevel, z.lvl) / 100;
  let hits = 0;
  for (const { unit } of findEnemiesInRadius(z.end, e.radius)) {
    if (!unit || unit.isStructure || !canRealmInteract(this, unit)) continue;
    this._luxSpellDamage(unit, raw);
    if (unit.hp > 0) {
      applyStatus(unit, { id: 'luxE_slow', type: 'SLOW', duration: e.slowLingerSec, value: slow, source: this });
      this._luxMark(unit);
    }
    _luxLolPlay(this, 'Lux_Base_E_tar_hit', 'unit', { unit }); // 169차
    hits++;
  }
  this._luxDisposeMesh(z.orb); this._luxDisposeMesh(z.area);
  _luxLolStop(this, 'eZone', true); // 수명 60초 입자라 바로 지운다(폭발이 덮는다)
  if (!_luxLolPlay(this, 'Lux_Base_E_tar_nova', 'fixed', { position: z.end.clone() }) && typeof vfx !== 'undefined') vfx.groundShockwave(z.end.clone(), lolRangeToWorld(e.radius), 0xffe066, 0.4); // 169차
  debugSkillHit('Lux E(광휘의 특이점) 폭발', this, { hits });
};

/* ---------------- R - 최후의 섬광 ---------------- */
CharacterController.prototype._luxCastR = function(mouseWorldPoint, free = false) {
  if (!this._luxCastGate('R')) return;
  const r = this._champData().R;
  const dir = this._luxAimDir(mouseWorldPoint);
  if (!this._payCost('R', free)) return;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  this._luxRefreshMarksOnR(r);
  const lenW = lolRangeToWorld(r.range), widthW = lolRangeToWorld(r.width);
  // 1초 동안 발사 예고(얇은 선) - 끝나면 굵은 섬광
  const rLol = _luxLolPlay(this, 'Lux_Base_R_mis_beam_middle', 'fixed', { position: this.root.position.clone(), dir }); // 169차: 가운데 주황 선·양옆 연두 선 예고
  if (rLol) _luxLolPlay(this, 'Lux_Base_R_cas', 'bone', { bone: 'BUFFBONE_CSTM_WEAPON_6' }); // 지팡이 끝에 모이는 빛
  else if (typeof vfx !== 'undefined' && vfx.groundShapeFlash) vfx.groundShapeFlash(this.root.position.clone(), dir, { kind: 'line', length: lenW, width: widthW * 0.35, opacity: 0.35, hold: true }, 0xffc86b, r.castTimeSec);
  this._luxBeginCast('R', dir, r.castTimeSec, () => {
    const origin = this.root.position.clone();
    const raw = skillVal(r.damageByLevel, lvl) + r.apRatio * (this.stats.abilityPower || 0);
    const hits = typeof findEnemiesInLine === 'function' ? findEnemiesInLine(origin, dir, r.range, r.width) : [];
    for (const u of hits) {
      if (!u || u.hp <= 0 || u.isStructure || !canRealmInteract(this, u)) continue;
      this._luxDetonateMark(u); // 이전 표식을 먼저 터뜨리고
      this._luxSpellDamage(u, raw, true); // 83차: 궁극기(칼바람 원거리 감소 제외)
      _luxLolPlay(this, 'Lux_Base_R_tar', 'unit', { unit: u }); // 169차
      if (u.hp > 0) {
        this._luxMark(u); // 새 표식을 남긴다
        if (typeof visionSystem !== 'undefined' && visionSystem && visionSystem.revealUnit) visionSystem.revealUnit(u, r.revealSec, this.team);
      }
    }
    if (!_luxLolPlay(this, 'Lux_Base_R_mis_beam', 'fixed', { position: origin.clone(), dir }) && typeof vfx !== 'undefined' && vfx.groundShapeFlash) vfx.groundShapeFlash(origin, dir, { kind: 'line', length: lenW, width: widthW }, 0xfff1b8, 0.4); // 169차
    debugSkillHit('Lux R(최후의 섬광)', this, { hits: hits.length });
  });
};

// 207차(위키): R을 쓰면 시전 위치에서 5000 안, 남은 시간이 1초 미만인 표식을 1.25초로 늘린다(1초 시전 동안 꺼지지 않게).
CharacterController.prototype._luxRefreshMarksOnR = function(r) {
  const now = performance.now(), below = (r.markRefreshBelowSec || 0) * 1000, to = (r.markRefreshSec || 0) * 1000;
  if (!(to > 0)) return;
  const rangeW = lolRangeToWorld(r.markRefreshRange || 5000), me = this.root.position;
  for (const [u, until] of this._lux.marks) {
    if (!u || u.hp <= 0 || until <= now || until - now >= below) continue;
    const p = getWorldPosition(u); if (!p || Math.hypot(p.x - me.x, p.z - me.z) > rangeW) continue;
    this._lux.marks.set(u, now + to);
  }
};
// 207차(위키): 곧 끝날 표식(0.25초 미만)이 있는 대상에게 평타 선딜을 시작하면 표식을 0.25초로 늘린다(날아가는 동안 꺼지지 않게).
CharacterController.prototype._luxOnAttackSwingStart = function(target) {
  if (!this._lux || !target) return;
  const until = this._lux.marks.get(target), now = performance.now(), keep = (this._champData().passive.windupRefreshSec || 0) * 1000;
  if (until != null && until > now && until - now < keep) this._lux.marks.set(target, now + keep);
};
// 207차(위키): R 시전 중에는 Q·W를 쓸 수 없고 E는 영역이 있을 때 터뜨리기(재사용)만 된다 - 입력을 기억하지 않고 버린다
// (예전엔 선입력으로 기억했다가 섬광 직후 나갔다).
function luxSlotBlockedByR(c, slot) {
  if (!c || c.championId !== 'lux' || c.currentActionKey !== 'luxR' || c.currentPhase !== 'STARTUP') return false;
  if (slot === 'Q' || slot === 'W') return true;
  return slot === 'E' && !(c._lux && c._lux.zone);
}

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._luxUpdate = function(dt) {
  if (this.championId !== 'lux' || !this._lux) return;
  const now = performance.now();
  for (const [u, t] of this._lux.marks) if (t <= now || !u || u.hp <= 0) { this._lux.marks.delete(u); if (u) _luxLolStop(this, _luxFxKey('p', u), true); }
  // Q 구체 모양: 투사체(line)를 따라가다 끝나면 지운다
  for (let i = this._lux.orbs.length - 1; i >= 0; i--) {
    const o = this._lux.orbs[i];
    if (!o.proj.done) { if (o.mesh) o.mesh.position.copy(o.proj.mesh.position); continue; }
    this._luxDisposeMesh(o.mesh); this._lux.orbs.splice(i, 1);
  }
  this._luxTickWands(dt);
  this._luxTickZone(dt);
  if (typeof luxLolVfxTick === 'function') luxLolVfxTick(this); // 169차: 원작 애니메이션 이벤트(Q 지팡이 끝 무지개 고리)
};
CharacterController.prototype._luxReset = function() {
  const s = this._lux;
  if (s) {
    for (const o of s.orbs || []) this._luxDisposeMesh(o.mesh);
    for (const w of s.wands || []) { this._luxDisposeMesh(w.mesh); _luxLolStop(this, 'wMis:' + w.id); _luxLolStop(this, 'wRet:' + w.id); }
    if (s.zone) { this._luxDisposeMesh(s.zone.orb); this._luxDisposeMesh(s.zone.area); }
    for (const u of (s.marks ? s.marks.keys() : [])) if (u) _luxLolStop(this, _luxFxKey('p', u), true); // 169차: 원작 형식 이펙트도 끈다
    _luxLolStop(this, 'eZone', true); _luxLolStop(this, 'eMis', true);
  }
  this._lux = { marks: new Map(), orbs: [], wands: [], zone: null, serial: (s && s.serial) || 0, wStacks: new Map() };
};

// 169차: 평타 - 원작 형식 흰빛 별 탄(치명타도 같은 탄)과 적중 섬광. controller_combat.js에서 원거리 평타 투사체를 만든 직후 부른다.
CharacterController.prototype._luxBasicAttackFx = function(proj, crit) {
  if (!proj || !_luxLolPlay(this, 'Lux_Base_BA_mis', 'proj', { proj })) return;
  if (proj.mesh && proj.mesh.parent) proj.mesh.parent.remove(proj.mesh);
  proj.quietHit = true;
  const onHit = proj.onHit, self = this;
  proj.onHit = function(t) { const r = onHit ? onHit.apply(this, arguments) : undefined; if (t) _luxLolPlay(self, crit ? 'Lux_Base_BA_tar_crit' : 'Lux_Base_BA_tar', 'fixed', { position: (getWorldPosition(t) || t.mesh.position).clone() }); return r; };
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.lux = {
  onHit(c, target) { c._luxOnBasicAttackHit(target); }, // 47차: 광채 표식 터뜨리기
  onAttackSwingStart(c) { c._luxOnAttackSwingStart(c.currentTarget); }, // 207차: 곧 끝날 표식 0.25초로
  attackProjectileFx(c, proj, crit) { if (typeof c._luxBasicAttackFx === 'function') c._luxBasicAttackFx(proj, crit); }, // 169차
};

// 196차: 캐릭터 본체(character_controller.js) 안의 럭스 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.lux = {
  update(c, dt) { c._luxUpdate(dt); },
  onDeath(c) { if (typeof c._luxOnDeath === 'function') c._luxOnDeath(); }, // 197차에 옮김 · 207차: 나가던 W 지팡이는 남긴다
};
