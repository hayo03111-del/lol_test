/* ============================================================
   리산드라(Lissandra) 전투 로직 - 181차
   ------------------------------------------------------------
   수치는 전부 champion_data.js의 lissandra 항목(출처·추정 표시도 그쪽 주석).
   183차: 원작 형식 이펙트(lissandra_lol_vfx.js). 데이터를 못 읽으면 단순 도형(얼음색 창·갈퀴·얼음 지대·얼음 덩어리)으로 보여 준다.

   - 패시브(냉기의 지배): 리산드라 근처(1350)에서 적 챔피언이 죽으면 그 자리에 얼음 노예가 생긴다.
     노예는 가까운 적을 쫓아가며(점점 빨라진다) 주변 적을 25% 둔화시키고, 4초 뒤 부서져 반경 450에 마법 피해.
   - Q(얼음 파편): 0.25초 시전 뒤 얼음창이 725 직선으로 날아간다. 처음 맞은 적(미니언 포함)에게 마법 피해·1.5초 둔화,
     그 자리에서 부서진 파편이 같은 방향으로 계속 날아가 뒤쪽 적에게도 같은 피해·둔화.
   - W(서릿발): 즉시. 반경 450 적에게 마법 피해 + 속박.
   - E(얼음갈퀴 길): 0.25초 시전 뒤 갈퀴가 1025 직선으로 날아가며 닿는 적에게 마법 피해.
     갈퀴가 날아가는 동안 다시 쓰면 갈퀴 자리로 순간이동(비용·시전 시간 없음).
   - R(얼음 무덤): 커서 근처 적 챔피언(사거리 550)이 있으면 그 적을 1.5초 기절, 없으면 자신에게 써서 2.5초 경직(무적·대상 지정 불가)
     + 체력 회복(잃은 체력 1%당 1% 증가). 어느 쪽이든 대상에게서 검은 얼음이 퍼져 반경 550에 마법 피해,
     얼음은 3초 남아 그 위의 적을 둔화시킨다.
   ============================================================ */

CharacterController.prototype._lissIsAlive = function() {
  return this.hp > 0 && this.state !== STATE.DEAD && this.state !== STATE.RESPAWN;
};
CharacterController.prototype._lissAimDir = function(mouseWorldPoint) {
  const dir = mouseWorldPoint
    ? new THREE.Vector3().subVectors(mouseWorldPoint, this.root.position).setY(0)
    : new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion);
  if (dir.lengthSq() < 1e-8) dir.set(0, 0, 1).applyQuaternion(this.root.quaternion);
  return dir.setY(0).normalize();
};
CharacterController.prototype._lissCastGate = function() {
  return this._lissIsAlive() && !isSilenced(this) && !isCrowdControlled(this);
};
CharacterController.prototype._lissMagic = function(u, raw, isUltimate = false) {
  if (!u || u.hp <= 0 || u.isStructure) return 0;
  return applyDamage(u, { isUltimate, rawDamage: raw, damageType: DAMAGE_TYPE.MAGICAL, isCritical: false, critMultiplier: 1, source: this }) || 0;
};
// 스킬이 맞힐 수 있는 적(구조물·와드·대상 지정 불가 제외)
function _lissHittable(c, u) {
  if (!u || u.hp <= 0 || u.isStructure || u.isWard || u.isUntargetable || u.isDead) return false;
  return !(typeof canRealmInteract === 'function' && !canRealmInteract(c, u));
}

/* ---------------- 원작 형식 이펙트(183차) / 단순 도형(데이터를 못 읽을 때) ---------------- */
const LISS_ICE = 0x9fe4ff, LISS_DARK = 0x3b2f8f;
const _lissLolOn = () => typeof lissLolPlay === 'function' && typeof lissLolVfxActive === 'function' && (lissLolVfxLoad(), lissLolVfxActive());
const _lissLol = (c, name, at, opts) => typeof lissLolPlay === 'function' && lissLolPlay(c, name, at, opts);
const _lissLolStop = (c, key, hard) => { if (typeof lissLolStop === 'function') lissLolStop(c, key, hard); };
const _lissFxY = () => BASE_UNIT * 0.7; // 날아가는 것의 높이(예전 단순 도형과 같다)
let _lissUSeq = 0;
const _lissUKey = (u) => u._lissFxId || (u._lissFxId = ++_lissUSeq); // 유닛마다 이펙트 이름표
const _lissFxPos = (u) => (getWorldPosition(u) || new THREE.Vector3()).clone();
function _lissAdd(m) {
  if (typeof scene !== 'undefined' && scene) scene.add(m);
  if (typeof netMirror === 'function') netMirror(m); // 100차 방식: 온라인 대전 참가자 화면에도
  return m;
}
function _lissDispose(m) {
  if (!m) return;
  if (m.parent) m.parent.remove(m);
  m.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
}
function _lissIceMat(color = LISS_ICE, opacity = 0.85) {
  return new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.45, transparent: true, opacity, metalness: 0.1, roughness: 0.25, depthWrite: false });
}
// 얼음창(Q) - 앞(+Z)으로 뾰족한 길쭉한 결정
function _lissMakeSpear(lenLol, thickLol) {
  const g = new THREE.Group();
  const geo = new THREE.ConeGeometry(1, 1, 6); geo.rotateX(Math.PI / 2);
  const m = new THREE.Mesh(geo, _lissIceMat(0xc8f2ff, 0.9));
  m.scale.set(lolRangeToWorld(thickLol), lolRangeToWorld(thickLol), lolRangeToWorld(lenLol));
  g.add(m);
  return _lissAdd(g);
}
// 바닥 원판(W 서릿발·R 검은 얼음)
function _lissMakeDisc(center, radiusLol, color, opacity) {
  const r = lolRangeToWorld(radiusLol);
  const g = new THREE.Group();
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.93, r, 64), new THREE.MeshBasicMaterial({ color: 0xd8f6ff, transparent: true, opacity: Math.min(1, opacity + 0.35), depthWrite: false, side: THREE.DoubleSide }));
  disc.rotation.x = ring.rotation.x = -Math.PI / 2;
  g.add(disc, ring);
  g.position.set(center.x, 0.05, center.z);
  return _lissAdd(g);
}
// 얼음 덩어리(R 대상·자신을 감싼다) - 대상 크기에 맞춘 반투명 결정
function _lissMakeTomb(unit) {
  const r = Math.max(lolRangeToWorld(60), getCollisionRadius(unit) * 1.25);
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const m = new THREE.Mesh(geo, _lissIceMat(0xb8ecff, 0.45));
  m.scale.set(r, r * 2.1, r);
  return _lissAdd(m);
}
// 얼음 노예 - 반투명 얼음 기둥(머리·몸). 원작은 죽은 챔피언 모습을 얼린 것
function _lissMakeThrall() {
  const g = new THREE.Group();
  const mat = _lissIceMat(0xa8e6ff, 0.7);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 1.3, 8), mat);
  body.position.y = 0.65;
  const head = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), mat.clone());
  head.position.y = 1.55;
  g.add(body, head);
  g.scale.setScalar(BASE_UNIT * 0.85);
  return _lissAdd(g);
}
function _lissFx(pos, color = LISS_ICE) {
  if (typeof vfx !== 'undefined' && vfx) vfx.spawn('hit', pos.clone().add(new THREE.Vector3(0, BASE_UNIT * 0.7, 0)), undefined, { color });
}

/* ---------------- 시전 공통 ---------------- */
// 시전 시간 동안 잠그고(clip 재생) fire()를 부른 뒤, 남은 모션은 이동으로 끊을 수 있는 후딜(럭스·블리츠크랭크와 같은 처리).
CharacterController.prototype._lissBeginCast = function(slot, dir, castTimeSec, clipNames, fire) {
  const key = 'liss' + slot;
  if (dir) this.faceDirectionInstant(dir);
  this._clearActionTimers();
  this.targetPos = null; this.isChasing = false;
  this.currentActionKey = key; this.currentPhase = 'STARTUP'; this.phaseCancelable = false;
  this.setState(STATE[slot + '_CAST']);
  const clip = this.resolveClip(clipNames);
  this.playFirstAvailable(clipNames, { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: true });
  const fireTimer = this._champTimeout(() => {
    if (this.currentActionKey !== key || !this._lissIsAlive()) return;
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

// 직선으로 날아가는 것(Q 창·파편, E 갈퀴)이 이번 프레임에 지나간 구간 [prev, cur]에 닿은 적.
// 노틸러스 Q·블리츠크랭크 Q와 같은 기준: 진행 방향 거리 ± 충돌 반경, 옆 거리 ≤ 반폭 + 충돌 반경. contact = 닿은 진행 거리.
CharacterController.prototype._lissSweep = function(origin, dir, prev, cur, halfWidth, skip) {
  const out = [];
  for (const u of getAllEnemyUnits()) {
    if (!_lissHittable(this, u) || (skip && skip.has(u))) continue;
    const up = getWorldPosition(u); if (!up) continue;
    const r = getCollisionRadius(u);
    const rx = up.x - origin.x, rz = up.z - origin.z;
    const along = rx * dir.x + rz * dir.z;
    if (along < -r || along < prev - r || along > cur + r) continue;
    if (Math.abs(rx * dir.z - rz * dir.x) > halfWidth + r) continue;
    out.push({ u, contact: Math.max(0, along - r) });
  }
  out.sort((a, b) => a.contact - b.contact);
  return out;
};

/* ---------------- 패시브 - 냉기의 지배 ---------------- */
// controller_lifecycle.js _die()에서 모든 챔피언 죽음마다 부른다: 근처의 적 리산드라에게 얼음 노예를 예약한다
// (적 목록이 "지금 행동 중인 챔피언" 기준이라 노예는 리산드라 자신의 매 프레임 처리에서 만든다).
function lissandraOnChampionDeath(dead) {
  if (!dead || typeof listChampionUnits !== 'function') return;
  const dp = getWorldPosition(dead); if (!dp) return;
  for (const c of listChampionUnits()) {
    if (!c || c === dead || c.championId !== 'lissandra' || !c._liss || !isChampionAlive(c)) continue;
    if ((c.team || PLAYER_TEAM) === (dead.team || PLAYER_TEAM)) continue;
    if (typeof canRealmInteract === 'function' && !canRealmInteract(c, dead)) continue;
    const p = c._champData().passive;
    if (getHorizontalDistance(c.root.position, dp) > lolRangeToWorld(p.rangeLol)) continue;
    c._liss.pendingThralls.push({ pos: dp.clone().setY(0), dead });
  }
}
// 183차: 얼음 노예의 몸 - 죽은 챔피언(this) 모델을 지금 자세 그대로 복제(요네 E 육체와 같은 방식)하고 원작 얼음 덧칠
// (Passive_Freeze_Stasis: 얼음 텍스처로 몸 전체를 덮는다)·발밑 검은 기운·폭발 범위 표시(Passive_Freeze·Passive_self)를 붙인다.
// 온라인: 참가자 쪽은 같은 유닛에서 이 함수를 불러 만든다(netMirror via) - 이펙트도 함께 생긴다.
CharacterController.prototype._lissThrallBody = function(pos) {
  if (!this.model || typeof cloneSkeleton !== 'function' || typeof lolVfx === 'undefined' || !lolVfx || typeof lissLolVfxActive !== 'function' || !lissLolVfxActive() || typeof scene === 'undefined' || !scene) return null;
  try {
    const clone = cloneSkeleton(this.model);
    clone.traverse((o) => {
      if (!o.isMesh || !o.material) return;
      o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone();
      for (const m of (Array.isArray(o.material) ? o.material : [o.material])) { // 덧칠이 늦게 뜨는 순간에도 얼음빛으로 보이게
        if (m.color) m.color.lerp(new THREE.Color(0x9fd4ff), 0.55);
        if ('emissive' in m) { m.emissive = new THREE.Color(0x1d3f7a); m.emissiveIntensity = 0.6; }
      }
    });
    const wrap = new THREE.Group();
    wrap.scale.copy((this.model.parent && this.model.parent.scale) || new THREE.Vector3(1, 1, 1));
    wrap.add(clone);
    const outer = new THREE.Group();
    outer.add(wrap);
    outer.position.set((pos || this.root.position).x, this.root.position.y, (pos || this.root.position).z);
    outer.quaternion.copy(this.root.quaternion);
    scene.add(outer);
    if (typeof netMirror === 'function') netMirror(outer, { via: [this, '_lissThrallBody', pos] });
    outer.userData.lissFx = ['Lissandra_Base_Passive_Freeze', 'Lissandra_Base_Passive_self', 'Lissandra_Base_Passive_Freeze_Stasis']
      .map((n) => lolVfx.spawn(n, { attach: outer, attachModel: clone, groundY: outer.position.y, boundObject: { size: 130, height: 130 } })).filter(Boolean);
    return outer;
  } catch (err) { console.error('[Lissandra] 얼음 노예 몸 오류(무시):', err); return null; }
};
function _lissThrallBodyDispose(o) {
  if (!o) return;
  for (const sys of o.userData.lissFx || []) sys.stop(true);
  if (o.parent) o.parent.remove(o);
  o.traverse((x) => { if (x.isMesh && x.material) for (const m of (Array.isArray(x.material) ? x.material : [x.material])) m.dispose(); }); // 지오메트리는 원본 모델과 같이 쓴다 - 재질만
}
CharacterController.prototype._lissPassiveLevelDamage = function() {
  const p = this._champData().passive;
  const lvl = Math.max(1, Math.min(18, this.champLevel || 1));
  const early = Math.min(lvl, p.damageBreakLevel - 1) - 1;          // 2~12레벨: 레벨마다 +20
  const late = Math.max(0, lvl - (p.damageBreakLevel - 1));          // 13레벨부터: 레벨마다 +30
  return p.damageLevel1 + p.damagePerLevel * early + p.damagePerLevelAfterBreak * late;
};
CharacterController.prototype._lissTickThralls = function(dt) {
  const s = this._liss, p = this._champData().passive, now = performance.now();
  while (s.pendingThralls.length) {
    const item = s.pendingThralls.shift(), pos = item.pos || item, dead = item.dead || null;
    // 183차: 원작처럼 죽은 챔피언의 모습을 얼린 노예(모델 복제 + 얼음 덧칠). 모델이 없거나 이펙트 데이터를 못 읽으면 단순 얼음 기둥.
    const body = _lissLolOn() && dead && typeof dead._lissThrallBody === 'function' ? dead._lissThrallBody(pos) : null;
    s.thralls.push({ pos, bornAt: now, explodeAt: now + p.explosionDelaySec * 1000, mesh: body ? null : _lissMakeThrall(), body });
    debugSkillHit('Lissandra 패시브(얼음 노예)', this);
  }
  for (let i = s.thralls.length - 1; i >= 0; i--) {
    const t = s.thralls[i];
    // 가장 가까운 살아 있는 적(챔피언 우선)을 쫓는다 - 점점 빨라진다
    let best = null, bestD = Infinity, bestChamp = false;
    for (const u of getAllEnemyUnits()) {
      if (!_lissHittable(this, u)) continue;
      const up = getWorldPosition(u); if (!up) continue;
      const d = getHorizontalDistance(up, t.pos), champ = !!u.isChampion;
      if ((champ && !bestChamp) || (champ === bestChamp && d < bestD)) { best = u; bestD = d; bestChamp = champ; }
    }
    const k = Math.min(1, (now - t.bornAt) / (p.explosionDelaySec * 1000));
    if (best && bestD > getCollisionRadius(best)) {
      const to = getWorldPosition(best);
      const step = Math.min(bestD - getCollisionRadius(best), lolRangeToWorld(p.thrallSpeedStart + (p.thrallSpeedEnd - p.thrallSpeedStart) * k) * dt);
      const dir = new THREE.Vector3(to.x - t.pos.x, 0, to.z - t.pos.z).normalize();
      t.pos.addScaledVector(dir, Math.max(0, step));
      if (t.mesh) t.mesh.rotation.y = Math.atan2(dir.x, dir.z);
      if (t.body) t.body.rotation.y = Math.atan2(dir.x, dir.z);
    }
    if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, t.pos);
    if (t.mesh) t.mesh.position.set(t.pos.x, 0, t.pos.z);
    if (t.body) t.body.position.set(t.pos.x, t.body.position.y, t.pos.z);
    for (const { unit } of findEnemiesInRadius(t.pos, p.slowRadius)) {
      if (_lissHittable(this, unit)) applyStatus(unit, { id: 'lissP_slow', type: 'SLOW', duration: 0.25, value: p.slowPercent / 100, source: this });
    }
    if (now >= t.explodeAt) {
      const raw = this._lissPassiveLevelDamage() + p.apRatio * (this.stats.abilityPower || 0);
      let hits = 0;
      for (const { unit } of findEnemiesInRadius(t.pos, p.radius)) {
        if (!_lissHittable(this, unit)) continue;
        this._lissMagic(unit, raw); hits++;
      }
      _lissDispose(t.mesh); _lissThrallBodyDispose(t.body);
      s.thralls.splice(i, 1);
      // 183차: 얼음 조각이 사방으로 터지고(Passive_Death_AOE) 바닥에 서릿발 고리(Passive_Freeze_Nova)
      if (_lissLol(this, 'Lissandra_Base_Passive_Death_AOE', 'fixed', { position: t.pos.clone() })) _lissLol(this, 'Lissandra_Base_Passive_Freeze_Nova', 'fixed', { position: t.pos.clone() });
      else if (typeof vfx !== 'undefined' && vfx && vfx.groundShockwave) vfx.groundShockwave(t.pos.clone(), lolRangeToWorld(p.radius), LISS_ICE, 0.45);
      debugSkillHit('Lissandra 패시브(얼음 노예 폭발)', this, { dmg: raw.toFixed(1), hits });
    }
  }
};

/* ---------------- Q - 얼음 파편 ---------------- */
CharacterController.prototype._lissCastQ = function(mouseWorldPoint, free = false) {
  if (!this._lissCastGate()) return;
  const q = this._champData().Q;
  const dir = this._lissAimDir(mouseWorldPoint);
  if (!this._payCost('Q', free)) return;
  const lvl = Math.max(1, this.skillLevels.Q || 1);
  this._lissBeginCast('Q', dir, q.castTimeSec, ['Spell1'], () => {
    const origin = this.root.position.clone();
    const m = {
      kind: 'spear', origin, dir: dir.clone(), traveled: 0, maxDist: lolRangeToWorld(q.range), speed: lolRangeToWorld(q.missileSpeed),
      halfWidth: lolRangeToWorld(q.width) * 0.5, lvl, ap: this.stats.abilityPower || 0, hit: new Set(), mesh: null, fxKey: 'qMis' + (++this._liss.serial),
    };
    this._liss.missiles.push(m);
    if (!_lissLol(this, 'Lissandra_Base_Q_mis', 'path', { position: origin.clone().setY(origin.y + _lissFxY()), dir, speed: m.speed, length: m.maxDist, key: m.fxKey, stopAfter: m.maxDist / m.speed + 0.05 })) m.mesh = _lissMakeSpear(110, 16);
  });
};
CharacterController.prototype._lissQHit = function(m, u) {
  const q = this._champData().Q;
  const raw = skillVal(q.damageByLevel, m.lvl) + q.apRatio * m.ap;
  this._lissMagic(u, raw);
  if (u.hp > 0) applyStatus(u, { id: 'lissQ_slow', type: 'SLOW', duration: q.slowSec, value: skillVal(q.slowPercentByLevel, m.lvl) / 100, source: this });
  // 183차: 얼음 폭발(Q_tar)·푸른 섬광(Q_tar2), 둔화 동안 얼음 안개(Q_slow)
  if (_lissLol(this, 'Lissandra_Base_Q_tar', 'fixed', { position: _lissFxPos(u), dir: m.dir })) {
    _lissLol(this, 'Lissandra_Base_Q_tar2', 'fixed', { position: _lissFxPos(u), dir: m.dir });
    if (u.hp > 0) _lissLol(this, 'Lissandra_Base_Q_slow', 'unit', { unit: u, key: 'qSlow' + _lissUKey(u), stopAfter: q.slowSec });
  } else _lissFx(getWorldPosition(u));
  debugSkillHit(m.kind === 'spear' ? 'Lissandra Q(얼음 파편)' : 'Lissandra Q(파편)', u, { dmg: raw.toFixed(1) });
};
CharacterController.prototype._lissEHit = function(m, u) {
  const e = this._champData().E;
  const raw = skillVal(e.damageByLevel, m.lvl) + e.apRatio * m.ap;
  this._lissMagic(u, raw);
  if (!_lissLol(this, 'Lissandra_Base_E_tar', 'fixed', { position: _lissFxPos(u), dir: m.dir })) _lissFx(getWorldPosition(u));
  debugSkillHit('Lissandra E(얼음갈퀴 길)', u, { dmg: raw.toFixed(1) });
};
// 날아가는 것 전부(창·파편·갈퀴)를 움직이고 판정한다
CharacterController.prototype._lissTickMissiles = function(dt) {
  const s = this._liss, q = this._champData().Q;
  for (let i = s.missiles.length - 1; i >= 0; i--) {
    const m = s.missiles[i];
    const prev = m.traveled;
    m.traveled = Math.min(m.maxDist, m.traveled + m.speed * dt);
    let done = m.traveled >= m.maxDist - 1e-6;
    if (m.kind === 'spear') {
      const first = this._lissSweep(m.origin, m.dir, prev, m.traveled, m.halfWidth, m.hit)[0];
      if (first) {
        // 처음 맞은 적에서 부서진다 - 파편이 그 자리부터 같은 방향으로 날아가 뒤쪽 적을 맞힌다(맞은 적은 다시 맞지 않는다)
        m.traveled = first.contact;
        this._lissQHit(m, first.u);
        const shardHit = new Set([first.u]);
        const sh = {
          kind: 'shard', origin: m.origin, dir: m.dir, traveled: first.contact, maxDist: Math.max(first.contact, lolRangeToWorld(q.shardTotalRange)),
          speed: lolRangeToWorld(q.shardSpeed), halfWidth: lolRangeToWorld(q.shardWidth) * 0.5, lvl: m.lvl, ap: m.ap, hit: shardHit, mesh: null,
        };
        s.missiles.push(sh);
        // 183차: 창은 그 자리에서 사라지고(Q_mis 끔) 부서진 검은 파편(Q_Shards)이 같은 방향으로 날아간다
        _lissLolStop(this, m.fxKey, true);
        const at = new THREE.Vector3(m.origin.x + m.dir.x * first.contact, m.origin.y + _lissFxY(), m.origin.z + m.dir.z * first.contact), len = sh.maxDist - first.contact;
        if (!(len > 1e-6 && _lissLol(this, 'Lissandra_Base_Q_Shards', 'path', { position: at, dir: m.dir, yForward: true, speed: sh.speed, length: len, stopAfter: len / sh.speed + 0.05 })) && !_lissLolOn()) sh.mesh = _lissMakeSpear(60, 22);
        done = true;
      } else if (done) debugSkillMiss('Lissandra Q(얼음 파편)', '맞은 대상 없음');
    } else {
      for (const { u } of this._lissSweep(m.origin, m.dir, prev, m.traveled, m.halfWidth, m.hit)) {
        m.hit.add(u);
        if (m.kind === 'shard') this._lissQHit(m, u); else this._lissEHit(m, u);
      }
    }
    if (m.mesh) {
      m.mesh.position.set(m.origin.x + m.dir.x * m.traveled, m.origin.y + BASE_UNIT * (m.kind === 'claw' ? 0.15 : 0.7), m.origin.z + m.dir.z * m.traveled);
      m.mesh.lookAt(m.mesh.position.x + m.dir.x, m.mesh.position.y, m.mesh.position.z + m.dir.z);
    }
    if (done) {
      _lissDispose(m.mesh);
      s.missiles.splice(i, 1);
      if (m === s.claw) s.claw = null;
    }
  }
};

/* ---------------- W - 서릿발 ---------------- */
CharacterController.prototype._lissCastW = function(mouseWorldPoint, free = false) {
  if (!this._lissCastGate()) return;
  if (!this._payCost('W', free)) return;
  const w = this._champData().W;
  const lvl = Math.max(1, this.skillLevels.W || 1);
  const center = this.root.position.clone();
  const raw = skillVal(w.damageByLevel, lvl) + w.apRatio * (this.stats.abilityPower || 0);
  const rootSec = skillVal(w.rootSecByLevel, lvl);
  let hits = 0;
  for (const { unit } of findEnemiesInRadius(center, w.radius)) {
    if (!_lissHittable(this, unit)) continue;
    this._lissMagic(unit, raw);
    if (unit.hp > 0) applyStatus(unit, { id: 'lissW_root', type: 'ROOT', duration: rootSec, value: 1, source: this });
    // 183차: 발밑 얼음 결정 고리(챔피언은 속박 동안, 미니언은 원작 1.5초)
    if (unit.hp > 0 && _lissLol(this, unit.isChampion ? 'Lissandra_Base_W_root_champion' : 'Lissandra_Base_W_root_minion', 'unit', { unit, key: 'wRoot' + _lissUKey(unit), stopAfter: rootSec, stopHard: true })) {
      // 속박이 풀리면 결정이 검은 조각으로 부서진다(공식 영상 W1 - 원작 정의 Lissandra_Base_shards)
      if (unit.isChampion) this._champTimeout(() => { if (unit.hp > 0) _lissLol(this, 'Lissandra_Base_shards', 'fixed', { position: _lissFxPos(unit) }); }, rootSec * 1000);
    } else if (!_lissLolOn()) _lissFx(getWorldPosition(unit));
    hits++;
  }
  // 즉시 시전 - 평타·이동 중이 아니면 동작만 보여 준다(행동을 끊지 않는다)
  if (!this.currentActionKey && !this._dashState) this.playFirstAvailable(['Lissandra_Spell2.anm', 'Spell2_ICE', 'Spell2'], { loop: THREE.LoopOnce, fade: 0.06, clampWhenFinished: false });
  const nova = _lissLol(this, 'Lissandra_Base_W_nova', 'fixed', { position: center, dir: new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion) }); // 183차: 서릿발 고리
  this._liss.fields.push({ kind: 'w', center, until: performance.now() + 600, mesh: nova ? null : _lissMakeDisc(center, w.radius, LISS_ICE, 0.35) });
  debugSkillHit('Lissandra W(서릿발)', this, { hits, dmg: raw.toFixed(1) });
};

/* ---------------- E - 얼음갈퀴 길 ---------------- */
CharacterController.prototype._lissCastE = function(mouseWorldPoint, free = false) {
  if (this._liss.claw) { this._lissTeleportToClaw(); return; } // 재사용: 갈퀴 자리로 순간이동
  if (!this._lissCastGate()) return;
  const e = this._champData().E;
  const dir = this._lissAimDir(mouseWorldPoint);
  if (!this._payCost('E', free)) return;
  const lvl = Math.max(1, this.skillLevels.E || 1);
  this._lissBeginCast('E', dir, e.castTimeSec, ['Spell3'], () => {
    const claw = {
      kind: 'claw', origin: this.root.position.clone(), dir: dir.clone(), traveled: 0, maxDist: lolRangeToWorld(e.range), speed: lolRangeToWorld(e.missileSpeed),
      halfWidth: lolRangeToWorld(e.width) * 0.5, lvl, ap: this.stats.abilityPower || 0, hit: new Set(), mesh: null,
    };
    claw.clawUntil = performance.now() + (claw.maxDist / claw.speed) * 1000; // 재사용 창(HUD)
    // 183차: 손 앞 섬광(E_Cast), 얼음 손 갈퀴(E_Missile), 날아갈 끝 자리에 세 갈래 표시(E_End - 갈퀴가 날아가는 동안)
    const flight = claw.maxDist / claw.speed, o = claw.origin;
    if (_lissLol(this, 'Lissandra_Base_E_Missile', 'path', { position: o.clone(), dir, speed: claw.speed, length: claw.maxDist, key: 'eMis', stopAfter: flight + 0.05 })) {
      _lissLol(this, 'Lissandra_Base_E_Cast', 'fixed', { position: o.clone(), dir });
      _lissLol(this, 'Lissandra_Base_E_End', 'fixed', { position: o.clone().addScaledVector(dir, claw.maxDist), dir, key: 'eEnd', stopAfter: flight });
    } else claw.mesh = _lissMakeSpear(70, 40);
    this._liss.missiles.push(claw);
    this._liss.claw = claw;
  });
};
CharacterController.prototype._lissClawPos = function() {
  const m = this._liss && this._liss.claw;
  return m ? new THREE.Vector3(m.origin.x + m.dir.x * m.traveled, this.root.position.y, m.origin.z + m.dir.z * m.traveled) : null;
};
CharacterController.prototype._lissTeleportToClaw = function() {
  const s = this._liss, m = s.claw;
  if (!m || !this._lissCastGate() || (typeof isRooted === 'function' && isRooted(this))) return;
  const from = this.root.position.clone();
  let to = this._lissClawPos();
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && howlingAbyssMap.clampPosition) to = howlingAbyssMap.clampPosition(to);
  if (typeof constrainUnitPosition === 'function') constrainUnitPosition(this, to);
  to.y = from.y;
  // 갈퀴는 순간이동과 함께 사라진다
  const idx = s.missiles.indexOf(m);
  if (idx >= 0) s.missiles.splice(idx, 1);
  _lissDispose(m.mesh);
  s.claw = null;
  _lissLolStop(this, 'eMis', true); _lissLolStop(this, 'eEnd', false);
  this._clearActionTimers();
  this.currentActionKey = null; this.currentPhase = null;
  this.targetPos = null; this.isChasing = false;
  this.root.position.copy(to);
  this.faceDirectionInstant(m.dir);
  this.playFirstAvailable(['Spell3_Port'], { loop: THREE.LoopOnce, fade: 0.04, clampWhenFinished: false });
  // 183차: 떠난 자리 검은 연기·섬광(E_Departure), 도착 자리 얼음 소용돌이(E_Arrival)
  if (_lissLol(this, 'Lissandra_Base_E_Departure', 'fixed', { position: from, dir: m.dir })) _lissLol(this, 'Lissandra_Base_E_Arrival', 'unit', { dir: m.dir });
  else { _lissFx(from); _lissFx(to); }
  this._resumeAfterAction();
  debugSkillHit('Lissandra E(순간이동)', this, { dist: worldDistanceToLol(getHorizontalDistance(from, to)).toFixed(0) });
};

/* ---------------- R - 얼음 무덤 ---------------- */
// 대상: 커서 근처(또는 봇이 고른)의 적 챔피언. 커서가 다른 곳이면(예전 대상이 남아 있어도) 자신에게 쓴다.
CharacterController.prototype._lissPickRTarget = function(mouseWorldPoint) {
  const r = this._champData().R;
  const t = this.currentTarget;
  if (!t || !t.isChampion || !isChampionAlive(t) || (t.team || ENEMY_TEAM) === (this.team || PLAYER_TEAM) || t.isUntargetable) return null;
  if (typeof canRealmInteract === 'function' && !canRealmInteract(this, t)) return null;
  if (mouseWorldPoint && getHorizontalDistance(getWorldPosition(t), mouseWorldPoint) > lolRangeToWorld(r.pickLol) + getCollisionRadius(t)) return null;
  return t;
};
CharacterController.prototype._lissCastR = function(mouseWorldPoint, free = false) {
  if (!this._lissCastGate()) return;
  const r = this._champData().R;
  const target = this._lissPickRTarget(mouseWorldPoint);
  if (target && !isInRange(this, target, r.range)) { debugSkillMiss('Lissandra R(얼음 무덤)', 'out of range'); return; }
  if (!this._payCost('R', free)) return;
  const lvl = Math.max(1, this.skillLevels.R || 1);
  const dir = target ? new THREE.Vector3().subVectors(getWorldPosition(target), this.root.position).setY(0) : null;
  this._lissBeginCast('R', dir && dir.lengthSq() > 1e-8 ? dir.normalize() : null, r.castTimeSec, target ? ['Spell4'] : ['Spell4_Self', 'Spell4'], () => {
    if (target) {
      if (!isChampionAlive(target) || target.isUntargetable) { debugSkillMiss('Lissandra R(얼음 무덤)', '대상 없음'); return; }
      applyStatus(target, { id: 'lissR_stun', type: 'STUN', duration: r.enemyStunSec, value: 1, source: this });
      // 183차: 대상을 가두는 얼음 첨탑(R_stun - 원작 Lissandra_Ult 메시), 끝나면 부서져 내린다(R_stun_Shatter)
      const lol = _lissLol(this, 'Lissandra_Base_R_stun', 'unit', { unit: target, key: 'rStun' + _lissUKey(target), stopAfter: r.enemyStunSec });
      this._liss.tombs.push({ unit: target, until: performance.now() + r.enemyStunSec * 1000, mesh: lol ? null : _lissMakeTomb(target), shatter: !!lol });
    } else {
      this._lissSelfStasis(lvl);
    }
    this._lissDarkIce((target ? getWorldPosition(target) : this.root.position).clone(), lvl);
  });
};
CharacterController.prototype._lissSelfStasis = function(lvl) {
  const r = this._champData().R, now = performance.now();
  // 경직: 무적 + 대상 지정 불가 + 행동 불가(존야의 모래시계와 같은 방식 - STASIS + isUntargetable)
  this.isUntargetable = true;
  this._liss.stasisUntil = now + r.selfStasisSec * 1000;
  applyStatus(this, { id: 'lissR_stasis', type: 'STASIS', duration: r.selfStasisSec });
  const missing = this.maxHp > 0 ? Math.max(0, 1 - this.hp / this.maxHp) : 0;
  const heal = (skillVal(r.healByLevel, lvl) + r.healApRatio * (this.stats.abilityPower || 0)) * (1 + missing * r.healMissingHpPerPercent);
  const healed = typeof healAlly === 'function' ? healAlly(this, this, heal) : 0;
  if (typeof updateBars === 'function') updateBars(this);
  const lol = _lissLol(this, 'Lissandra_Base_R_iceblock', 'unit', { key: 'rBlock', stopAfter: r.selfStasisSec }); // 183차: 자신을 감싼 얼음 덩어리
  this._liss.tombs.push({ unit: this, until: this._liss.stasisUntil, mesh: lol ? null : _lissMakeTomb(this) });
  debugSkillHit('Lissandra R(얼음 무덤 - 자신)', this, { heal: heal.toFixed(1), healed: (healed || 0).toFixed(1) });
};
CharacterController.prototype._lissDarkIce = function(center, lvl) {
  const r = this._champData().R;
  const raw = skillVal(r.damageByLevel, lvl) + r.apRatio * (this.stats.abilityPower || 0);
  let hits = 0;
  for (const { unit } of findEnemiesInRadius(center, r.iceRadius)) {
    if (!_lissHittable(this, unit)) continue;
    this._lissMagic(unit, raw, true);
    _lissLol(this, 'Lissandra_Base_R_tar', 'fixed', { position: _lissFxPos(unit) });
    hits++;
  }
  // 183차: 퍼지는 검은 얼음(R_expand - 바닥 조각·금·눈보라), 얼음이 남은 동안
  const ice = _lissLol(this, 'Lissandra_Base_R_expand', 'fixed', { position: center, dir: new THREE.Vector3(0, 0, 1).applyQuaternion(this.root.quaternion), key: 'rIce' + (++this._liss.serial), stopAfter: r.iceDurationSec });
  // 183차: 얼음 범위 테두리(R_ring_green - 팀 색을 파랗게 바꾼 근사 색 텍스처, tools/lissandra_vfx_authored.py)
  _lissLol(this, 'Lissandra_Base_R_ring_green', 'fixed', { position: center, key: 'rRing' + this._liss.serial, stopAfter: r.iceDurationSec });
  this._liss.fields.push({ kind: 'r', center, lvl, until: performance.now() + r.iceDurationSec * 1000, mesh: ice ? null : _lissMakeDisc(center, r.iceRadius, LISS_DARK, 0.4), slowFx: new Map() });
  debugSkillHit('Lissandra R(검은 얼음)', this, { hits, dmg: raw.toFixed(1) });
};
CharacterController.prototype._lissTickFields = function() {
  const s = this._liss, now = performance.now(), r = this._champData().R;
  for (let i = s.fields.length - 1; i >= 0; i--) {
    const f = s.fields[i];
    if (now >= f.until) { _lissDispose(f.mesh); s.fields.splice(i, 1); continue; }
    if (f.kind !== 'r') continue;
    const slow = skillVal(r.slowPercentByLevel, f.lvl) / 100;
    for (const { unit } of findEnemiesInRadius(f.center, r.iceRadius)) {
      if (!_lissHittable(this, unit)) continue;
      applyStatus(unit, { id: 'lissR_slow', type: 'SLOW', duration: 0.25, value: slow, source: this });
      // 183차: 둔화된 적에게 얼음 안개·반짝임(R_slow) - 1초짜리를 머무는 동안 다시 낸다
      if (f.slowFx && now - (f.slowFx.get(unit) || 0) > 900) { f.slowFx.set(unit, now); _lissLol(this, 'Lissandra_Base_R_slow', 'unit', { unit, stopAfter: 1 }); }
    }
  }
  for (let i = s.tombs.length - 1; i >= 0; i--) {
    const t = s.tombs[i];
    const up = getWorldPosition(t.unit);
    if (now >= t.until || !up || !(t.unit.hp > 0)) {
      _lissDispose(t.mesh); s.tombs.splice(i, 1);
      if (t.shatter && up) _lissLol(this, 'Lissandra_Base_R_stun_Shatter', 'fixed', { position: up.clone(), dir: new THREE.Vector3(0, 0, 1).applyQuaternion(t.unit.root ? t.unit.root.quaternion : this.root.quaternion) });
      continue;
    }
    if (t.mesh) t.mesh.position.set(up.x, (up.y || 0) + t.mesh.scale.y * 0.8, up.z);
  }
};

/* ---------------- 매 프레임 / 정리 ---------------- */
CharacterController.prototype._lissUpdate = function(dt) {
  if (this.championId !== 'lissandra' || !this._liss) return;
  if (typeof lissLolVfxUpdate === 'function') lissLolVfxUpdate(this); // 183차: 이펙트 데이터 미리 읽기·애니메이션 이벤트
  const s = this._liss;
  if (s.stasisUntil && performance.now() >= s.stasisUntil) {
    s.stasisUntil = 0;
    if (!this._itemStasisUntil) this.isUntargetable = false;
  }
  if (s.missiles.length) this._lissTickMissiles(dt);
  if (s.fields.length || s.tombs.length) this._lissTickFields();
  if (s.thralls.length || s.pendingThralls.length) this._lissTickThralls(dt);
};
CharacterController.prototype._lissReset = function() {
  const s = this._liss;
  if (s) {
    for (const m of s.missiles) _lissDispose(m.mesh);
    for (const f of s.fields) _lissDispose(f.mesh);
    for (const t of s.tombs) _lissDispose(t.mesh);
    for (const t of s.thralls) { _lissDispose(t.mesh); _lissThrallBodyDispose(t.body); }
    for (const k of ['eMis', 'eEnd', 'rBlock']) _lissLolStop(this, k, true);
    if (s.stasisUntil && !this._itemStasisUntil) this.isUntargetable = false;
  }
  this._liss = { missiles: [], claw: null, fields: [], tombs: [], thralls: [], pendingThralls: [], stasisUntil: 0, serial: 0 };
};
// 죽으면: 갈퀴(순간이동)·자기 얼음 무덤을 거둔다. 이미 날아간 창·검은 얼음·얼음 노예는 그대로 끝까지 간다(원작과 같은지는 확인 못 함).
CharacterController.prototype._lissOnDeath = function() {
  const s = this._liss;
  if (!s) return;
  if (s.claw) { const i = s.missiles.indexOf(s.claw); if (i >= 0) s.missiles.splice(i, 1); _lissDispose(s.claw.mesh); s.claw = null; }
  _lissLolStop(this, 'eMis', true); _lissLolStop(this, 'eEnd', true); _lissLolStop(this, 'rBlock', true);
  for (let i = s.tombs.length - 1; i >= 0; i--) if (s.tombs[i].unit === this) { _lissDispose(s.tombs[i].mesh); s.tombs.splice(i, 1); }
  if (s.stasisUntil) { s.stasisUntil = 0; if (!this._itemStasisUntil) this.isUntargetable = false; }
};
// 183차: 평타 - 원작 형식 얼음 결정 탄(BasicAttack_mis)과 적중(BasicAttack_tar, 치명타는 crit_hit). controller_combat.js에서 원거리 평타 투사체를 만든 직후 부른다.
CharacterController.prototype._lissBasicAttackFx = function(proj, crit) {
  if (!proj || !_lissLol(this, 'Lissandra_Base_BasicAttack_mis', 'proj', { proj })) return;
  if (proj.mesh && proj.mesh.parent) proj.mesh.parent.remove(proj.mesh);
  proj.quietHit = true;
  const onHit = proj.onHit, self = this;
  proj.onHit = function(t) { const r = onHit ? onHit.apply(this, arguments) : undefined; if (t) _lissLol(self, crit ? 'Lissandra_Base_BasicAttack_crit_hit' : 'Lissandra_Base_BasicAttack_tar', 'fixed', { position: (getWorldPosition(t) || t.mesh.position).clone() }); return r; };
};

// ---------------- 195차: 공용 평타 파일(controller_combat.js)에서 옮겨 온 코드 ----------------
// 공용 평타 흐름 안의 동작(controller_combat.js CHAMPION_ATTACK_HOOKS 설명 참고).
CHAMPION_ATTACK_HOOKS.lissandra = {
  attackProjectileFx(c, proj, crit) { if (typeof c._lissBasicAttackFx === 'function') c._lissBasicAttackFx(proj, crit); }, // 183차
};

// 196차: 캐릭터 본체(character_controller.js) 안의 리산드라 동작(CHAMPION_CONTROLLER_HOOKS 설명 참고).
CHAMPION_CONTROLLER_HOOKS.lissandra = {
  update(c, dt) { c._lissUpdate(dt); },
  onDeath(c) { if (typeof c._lissOnDeath === 'function') c._lissOnDeath(); }, // 181차: 갈퀴·자기 얼음 무덤 정리(197차에 옮김)
};
