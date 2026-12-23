/* ============================================================
   254차: 정글 식물(Living Jungle) - 폭발 꽃·꿀열매·정찰 식물
   ------------------------------------------------------------
   원작 파츠:
   - 자리: 원작 지도 Map11 MapGeometry "Chunks/Plants"의 MapLocator(PlantLoc0~63) 좌표 그대로.
   - 모습: SRU_Plant_Satchel/Health/Vision 원작 .skn 메시 + 스킨0 텍스처 + skinScale(0.7/0.7/0.5).
   - 능력치: CharacterRecords(체력 1, 선택 반경 60) + unitTags "Special_UntargetableBySpells"(스킬 대상 아님 - 기본 공격만).
   - 폭발 꽃 착지 표시: 원작 LaunchAreaData.IndicatorTextureName(sru_plant_satchel_indicator).
   - 수치·타이머: 위키 Jungle plants(봉오리 60초, 첫 생성·재생성 시간, 반경 325·밀쳐냄 900, 열매 5개·30초,
     6% 최대 마나 + max(3.5% 최대 체력, 8 + 6×레벨), 35% 둔화 0.25초, 챔피언 3초·그 밖 12초 드러냄, 유닛 반경 80).
   근사(원작 자료가 공개되지 않은 부분 - README 254차):
   - 원작 스크립트(ElementalPlantManager_*)는 내용이 공개되지 않았다. 로케이터 → 식물 종류는 위키 식물 지도와 맞춰 나눴다.
   - 폭발 꽃: 날아가는 시간 1초, 착지 = 꽃에서 900 떨어진 자리(위키 "최대 900 - 추정"), 안쪽/바깥쪽 구분은 지도 가운데에 가까운 쪽.
   - 정찰 식물 꽃가루 부채꼴 크기(길이 1300, 반각 30°).
   - 꿀열매 바닥 열매: 원작은 따로 메시가 없어(식물 전체가 한 메시) 원작 꿀열매 텍스처를 입힌 작은 구로 그린다. 꽃 둘레 175에 고르게.
   - 꿀열매 자리 늘어나는 속도(6:00에 둥지 가까운 2곳, 4분마다 1곳씩 라인 쪽으로).
   - 폭발·꽃가루 파티클(원작 공용 파티클 bin 미공개)은 없다.
   ============================================================ */

const JUNGLE_PLANT_RULES = {
  budSec: 60,
  blast: { radius: 325, distance: 900, flightSec: 1.0, firstInner: [75, 85], firstOuter: [540, 570], respawnInner: [300, 420], respawnOuter: [330, 390] },
  honey: { fruits: 5, fruitLifeSec: 30, manaPct: 0.06, hpPct: 0.035, hpFlat: 8, hpPerLevel: 6, slow: 0.35, slowSec: 0.25,
    first: [360, 390], respawn: [330, 420], maxPerHalf: 2, ring: 175, fruitRadius: 25, unlockStartCount: 2, unlockEverySec: 240 },
  // 258차(V26.01): 재생성 200~260초(예전 260~350·300~390). 15:00 또는 원소 협곡 변화 때 새 자리 10곳(재생성 90~120초).
  scryer: { first: [180, 210], respawn: [200, 260], champSec: 3, otherSec: 12, length: 1300, halfAngleDeg: 30, lateOpenSec: 900, lateRespawn: [90, 120] },
};

// Map11 PlantLoc 좌표(LoL 단위). inner: 첫 1:15에 나오는 안쪽 꽃(지도 가운데에 가까운 쪽).
const SR_PLANT_SPOTS = {
  blast: [
    { id: 'blastL1', lol: [4386, 7245], inner: true }, { id: 'blastL2', lol: [3215, 9392], inner: false },
    { id: 'blastT1', lol: [5991, 11123], inner: true }, { id: 'blastT2', lol: [8659, 11535], inner: false },
    { id: 'blastR1', lol: [10373, 7628], inner: true }, { id: 'blastR2', lol: [11862, 5289], inner: false },
    { id: 'blastB1', lol: [8848, 3669], inner: true }, { id: 'blastB2', lol: [6141, 3402], inner: false },
  ],
  // 사분면마다 하나. 첫 번째 자리가 첫 생성 자리(사이드 라인에 가까운 쪽), 그 뒤는 두 자리 중 아무 곳.
  scryer: [
    { id: 'scryerL', spots: [[3651, 8581], [4900, 7847]] },
    { id: 'scryerT', spots: [[6924, 9779]] },
    { id: 'scryerR', spots: [[11192, 6189], [9922, 6786]] },
    { id: 'scryerB', spots: [[8865, 4701]] },
  ],
  // 258차: 원작 Map11 "Chunks/Plants" MapLocator PlantLocLateBloom0~9 - 15:00(또는 원소 협곡 변화)부터 열리는 정찰 식물 자리
  // (위키 V26.01: 사이드 라인 강가 2·사이드 라인 내부 포탑 뒤 4·기지 순간이동 관문 바위 근처 4).
  scryerLate: [[3153, 11795], [11783, 3266], [2531, 3725], [3715, 2488], [12294, 11328], [11164, 12381], [1573, 6329], [6585, 1501], [13225, 8573], [8259, 13290]],
  // 강 벽을 따라 4개씩 묶인 자리. 둥지(바론·드래곤)에 가까운 묶음부터 라인 쪽으로 늘어난다.
  honey: {
    top: [
      [[5707, 9454], [5405, 9527], [5139, 9651], [4929, 9369]],
      [[4081, 10378], [3834, 10090], [3882, 10582], [3566, 10428]],
      [[4425, 9042], [4618, 9329], [4156, 9207], [4363, 9453]],
      [[3376, 9984], [3823, 10044], [3249, 10292], [3610, 10394]],
      [[3883, 11829], [2891, 10974], [3585, 11982], [2680, 11174]],
      [[5574, 8245], [6020, 8582], [5453, 8314], [5738, 8784]],
    ],
    bottom: [
      [[9259, 5387], [9007, 5440], [9476, 5303], [9572, 5374]],
      [[10955, 4158], [11194, 4250]],
      [[10533, 5678], [10170, 5572], [10831, 5486], [10418, 5449]],
      [[11402, 4918], [11255, 4765], [11561, 4702], [11375, 4467]],
      [[11122, 3299], [12005, 3915], [11296, 3160], [12070, 3725]],
      [[9336, 6600], [8952, 6231], [9488, 6554], [9209, 6138]],
    ],
  },
};
const JUNGLE_PLANT_KIND = { blast: 'sru_plant_satchel', honey: 'sru_plant_health', scryer: 'sru_plant_vision' };

let _plantSlots = [];     // { type, id, spot(s), nextAt, plant, bud, budUntil, inner, half }
let _plantFruits = [];    // { pos(Vector3), expiresAt, mesh }
let _plantIndicator = null;
let _plantRand = Math.random;

function _plantRange([a, b]) { return a + (b - a) * _plantRand(); }
function _plantGameTime() { return typeof getTurretGameTimeSec === 'function' ? getTurretGameTimeSec() : 0; }
function _plantAlive(c) { return !!c && !c.isDead && !c._removed && (typeof isChampionAlive !== 'function' || isChampionAlive(c)); }

function junglePlantsInit() {
  _plantSlots = [];
  const B = JUNGLE_PLANT_RULES.blast, S = JUNGLE_PLANT_RULES.scryer, H = JUNGLE_PLANT_RULES.honey;
  for (const b of SR_PLANT_SPOTS.blast) _plantSlots.push({ type: 'blast', id: b.id, spots: [b.lol], inner: b.inner, first: true, nextAt: _plantRange(b.inner ? B.firstInner : B.firstOuter), plant: null });
  for (const q of SR_PLANT_SPOTS.scryer) _plantSlots.push({ type: 'scryer', id: q.id, spots: q.spots, first: true, nextAt: _plantRange(S.first), plant: null });
  SR_PLANT_SPOTS.scryerLate.forEach((lol, i) => _plantSlots.push({ type: 'scryer', id: 'scryerLate' + i, spots: [lol], late: true, first: true, nextAt: Infinity, plant: null }));
  for (const half of ['top', 'bottom']) _plantSlots.push({ type: 'honey', id: 'honey_' + half, half, nextAt: _plantRange(H.first), plants: [] });
}

// 꿀열매: 지금 열린 묶음(둥지 가까운 순) 중 비어 있는 묶음 하나에서 아무 자리.
function honeyUnlockedClusters(gt) {
  const H = JUNGLE_PLANT_RULES.honey;
  return Math.max(H.unlockStartCount, Math.min(SR_PLANT_SPOTS.honey.top.length, H.unlockStartCount + Math.floor(Math.max(0, gt - H.first[0]) / H.unlockEverySec)));
}
function _honeyPickSpot(slot, gt) {
  const clusters = SR_PLANT_SPOTS.honey[slot.half].slice(0, honeyUnlockedClusters(gt));
  const used = new Set(slot.plants.map((p) => p._cluster));
  const free = clusters.map((c, i) => i).filter((i) => !used.has(i));
  if (!free.length) return null;
  const ci = free[Math.floor(_plantRand() * free.length)];
  const c = clusters[ci];
  return { ci, lol: c[Math.floor(_plantRand() * c.length)] };
}

function _plantSpawnBud(slot, type, lol, extra = {}) {
  if (typeof createJungleMonster !== 'function') return null;
  const kind = JUNGLE_PLANT_KIND[type];
  const ang = _plantRand() * Math.PI * 2;
  const face = [lol[0] + Math.cos(ang) * 100, lol[1] + Math.sin(ang) * 100];
  const bud = createJungleMonster(kind, lol, face, { def: { leash: 0, units: [], plant: true }, alive: [], bud: true }, 1);
  bud._plantSlot = slot; bud._plantLol = lol; bud._growAt = _plantGameTime() + JUNGLE_PLANT_RULES.budSec; bud._plantFace = face;
  Object.assign(bud, extra);
  return bud;
}
// animate: 원작 동작이 붙어 있으면 터지는 동작(Trigger)을 끝까지 보여 준 뒤 치운다(270차 - jungle_system의 죽음 목록)
function _plantRemove(u, animate) {
  if (!u) return;
  u.isDead = true; u.destroyed = true; u.hp = 0;
  junglePlants = junglePlants.filter((m) => m !== u);
  if (animate && u._ska && typeof _jungleDying !== 'undefined') {
    if (u.healthBar && u.healthBar.sprite) u.healthBar.sprite.visible = false;
    u._dieAt = _jungleSimTime; _jungleDying.push(u);
  } else if (u.mesh && u.mesh.parent) u.mesh.parent.remove(u.mesh);
  if (typeof controller !== 'undefined' && controller && controller.currentTarget === u) { controller.currentTarget = null; if (typeof targetRing !== 'undefined' && targetRing) targetRing.clear(); }
  if (typeof enemyBots !== 'undefined') for (const b of enemyBots) if (b && b.currentTarget === u) { b.currentTarget = null; b.attackOrderActive = false; }
}
// 봉오리 60초 뒤 다 자란 식물(대상 지정 가능)로 바꾼다 - 새 개체라 온라인 참가자 화면도 봉오리를 지우고 식물을 그린다.
function _plantGrow(bud) {
  const slot = bud._plantSlot, lol = bud._plantLol;
  _plantRemove(bud);
  const p = createJungleMonster(bud.kind, lol, bud._plantFace, { def: { leash: 0, units: [], plant: true }, alive: [] }, 1);
  p._plantSlot = slot; p._plantLol = lol; p._cluster = bud._cluster;
  return p;
}
function _plantReplace(slot, from, to) {
  if (slot.plants) slot.plants = slot.plants.map((x) => (x === from ? to : x));
  else if (slot.plant === from) slot.plant = to;
}

function junglePlantsTick(dt, gt) {
  if (typeof jungleActive === 'function' && !jungleActive()) return;
  if (gt == null) gt = _plantGameTime();
  if (!_plantSlots.length) junglePlantsInit();
  // 258차: 늦게 열리는 정찰 식물 자리 - 15:00 또는 원소 협곡 변화 순간 열린다(열리면 바로 봉오리).
  const lateOpen = gt >= JUNGLE_PLANT_RULES.scryer.lateOpenSec || (typeof srRiftShift !== 'undefined' && !!srRiftShift.element);
  if (!(typeof gameEnded !== 'undefined' && gameEnded)) for (const s of _plantSlots) {
    if (s.late && !s.opened) { if (!lateOpen) continue; s.opened = true; s.nextAt = gt; }
    if (s.type === 'honey') {
      // 위키: 꿀열매 재생성 타이머는 먹었는지와 상관없이 돈다 - 먹히지 않았으면 두 번째가 생길 수 있다(강 절반마다 최대 2개).
      if (gt >= s.nextAt) {
        s.nextAt = gt + _plantRange(JUNGLE_PLANT_RULES.honey.respawn);
        s.plants = s.plants.filter((p) => !p.isDead);
        if (s.plants.length < JUNGLE_PLANT_RULES.honey.maxPerHalf) {
          const pick = _honeyPickSpot(s, gt);
          if (pick) { const b = _plantSpawnBud(s, 'honey', pick.lol, { _cluster: pick.ci }); if (b) s.plants.push(b); }
        }
      }
    } else if (!s.plant && gt >= s.nextAt) {
      const lol = s.first ? s.spots[0] : s.spots[Math.floor(_plantRand() * s.spots.length)];
      s.first = false;
      s.plant = _plantSpawnBud(s, s.type, lol);
      s.nextAt = Infinity;
    }
  }
  for (const u of [...junglePlants]) if (u._bud && !u._netGuest && u._growAt != null && gt >= u._growAt) _plantReplace(u._plantSlot, u, _plantGrow(u));
  _plantTickFruits(gt);
  _plantTickIndicator();
}

// 평타 대상 후보(클릭) - 다 자란 식물 중 그 팀이 볼 수 있는 것(시야 밖 식물은 고를 수 없다).
function junglePlantsTargetableFor(team) {
  const vs = typeof visionSystem !== 'undefined' ? visionSystem : null;
  return junglePlants.filter((u) => !u._bud && !u.isDead && !u.isUntargetable && (!vs || !vs.enabled || typeof vs.isPointVisibleTo !== 'function' || vs.isPointVisibleTo(team, u.mesh.position)));
}

// 기본 공격 한 번에 체력 1 - 식물이 터진다. 처치로 세지 않는다(보상·처치 이벤트 없음).
function junglePlantHit(u, attacker) {
  if (!u || u.isDead || u._bud || !u.isJunglePlant) return false;
  if (u._netGuest) return false; // 참가자 화면: 방장이 판정한다
  const slot = u._plantSlot;
  _plantRemove(u, true);
  const gt = _plantGameTime();
  if (slot && slot.type !== 'honey') {
    slot.plant = null;
    const R = slot.type === 'blast' ? (slot.inner ? JUNGLE_PLANT_RULES.blast.respawnInner : JUNGLE_PLANT_RULES.blast.respawnOuter) : slot.late ? JUNGLE_PLANT_RULES.scryer.lateRespawn : JUNGLE_PLANT_RULES.scryer.respawn;
    slot.nextAt = gt + _plantRange(R);
  } else if (slot) slot.plants = slot.plants.filter((p) => p !== u);
  if (u.plantType === 'blast') junglePlantBlast(u, attacker);
  else if (u.plantType === 'honey') junglePlantDropFruits(u, gt);
  else if (u.plantType === 'scryer') junglePlantPollen(u, attacker);
  if (typeof emitGameEvent === 'function') emitGameEvent('plant', { type: u.plantType, by: attacker && typeof entityId === 'function' ? entityId(attacker) : null });
  return true;
}

// ---------------- 폭발 꽃 ----------------
function _plantBlastUnits() {
  const out = [];
  if (typeof listChampionUnits === 'function') for (const c of listChampionUnits()) if (_plantAlive(c) && !c.isTrainingDummy) out.push(c);
  if (typeof minions !== 'undefined' && minions) for (const m of minions) if (m && !m.isDead && m.hp > 0) out.push(m);
  if (typeof jungleMonsters !== 'undefined') for (const m of jungleMonsters) if (m && !m.isDead && !m.isEpicMonster && !(JUNGLE_UNIT_DATA[m.kind] || {}).immobile) out.push(m);
  return out;
}
// 착지 자리: 꽃에서 대상 쪽으로 distance만큼(대상이 꽃 한가운데면 때린 쪽에서 본 방향). 끝 자리는 걸을 수 있는 칸으로 맞춘다.
function junglePlantBlastLanding(plantPos, unitPos, fallbackFrom) {
  const B = JUNGLE_PLANT_RULES.blast;
  let dx = unitPos.x - plantPos.x, dz = unitPos.z - plantPos.z;
  if (dx * dx + dz * dz < 1e-8 && fallbackFrom) { dx = fallbackFrom.x - plantPos.x; dz = fallbackFrom.z - plantPos.z; }
  if (!(Math.hypot(dx, dz) > 1e-6)) { dx = 0; dz = 1; }
  const l = Math.hypot(dx, dz);
  const d = lolRangeToWorld(B.distance);
  const to = new THREE.Vector3(plantPos.x + dx / l * d, 0, plantPos.z + dz / l * d);
  if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && typeof howlingAbyssMap.clampPosition === 'function') howlingAbyssMap.clampPosition(to);
  return to;
}
function junglePlantBlast(u, attacker) {
  const B = JUNGLE_PLANT_RULES.blast;
  const c = u.mesh.position, r = lolRangeToWorld(B.radius);
  const ap = attacker ? getWorldPosition(attacker) : null;
  const hit = [];
  for (const t of _plantBlastUnits()) {
    const p = getWorldPosition(t);
    if (!p || Math.hypot(p.x - c.x, p.z - c.z) > r + (getCollisionRadius(t) || 0)) continue;
    if (t._pullState) continue; // 이미 날아가는 중
    const to = junglePlantBlastLanding(c, p, ap);
    to.y = p.y;
    t._pullState = { from: p.clone(), to, duration: B.flightSec, elapsed: 0, overTerrain: true, airborneHeight: lolRangeToWorld(220) };
    hit.push(t);
  }
  return hit;
}

// ---------------- 꿀열매 ----------------
function junglePlantHoneyHeal(c) {
  const H = JUNGLE_PLANT_RULES.honey;
  const lv = c.champLevel || c.level || 1;
  return Math.max(H.hpPct * (c.maxHp || 0), H.hpFlat + H.hpPerLevel * lv);
}
function junglePlantDropFruits(u, gt) {
  const H = JUNGLE_PLANT_RULES.honey;
  const c = u.mesh.position, r = lolRangeToWorld(H.ring);
  const a0 = _plantRand() * Math.PI * 2;
  const out = [];
  for (let i = 0; i < H.fruits; i++) {
    const a = a0 + (i / H.fruits) * Math.PI * 2;
    const pos = new THREE.Vector3(c.x + Math.cos(a) * r, 0, c.z + Math.sin(a) * r);
    if (typeof howlingAbyssMap !== 'undefined' && howlingAbyssMap && typeof howlingAbyssMap.clampPosition === 'function') howlingAbyssMap.clampPosition(pos);
    const f = { pos, expiresAt: gt + H.fruitLifeSec, mesh: _plantFruitMesh(pos) };
    _plantFruits.push(f); out.push(f);
  }
  return out;
}
let _plantFruitGeo = null, _plantFruitMat = null;
function _plantFruitMesh(pos) {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene || typeof document === 'undefined') return null;
  if (!_plantFruitGeo) {
    _plantFruitGeo = new THREE.SphereGeometry(lolRangeToWorld(JUNGLE_PLANT_RULES.honey.fruitRadius), 12, 8);
    const tex = new THREE.TextureLoader().load('assets/jungle/sru_plant_health_tx_cm.webp');
    tex.flipY = false;
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    _plantFruitMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, metalness: 0 });
  }
  const m = new THREE.Mesh(_plantFruitGeo, _plantFruitMat);
  m.position.set(pos.x, lolRangeToWorld(JUNGLE_PLANT_RULES.honey.fruitRadius), pos.z);
  scene.add(m);
  return m;
}
function _plantFruitRemove(f) { if (f.mesh && f.mesh.parent) f.mesh.parent.remove(f.mesh); f.mesh = null; }
// 챔피언이 열매 위를 지나가면 먹는다(전투 상태로 만들지 않는다 - 위키).
function junglePlantEatFruit(c, f) {
  const H = JUNGLE_PLANT_RULES.honey;
  const heal = junglePlantHoneyHeal(c) * (typeof getHealReceivedMultiplier === 'function' ? getHealReceivedMultiplier(c) : 1);
  c.hp = Math.min(c.maxHp, c.hp + heal);
  if ((c.maxMp || 0) > 0) c.mp = Math.min(c.maxMp, (c.mp || 0) + H.manaPct * c.maxMp);
  if (typeof applyStatus === 'function') applyStatus(c, { id: 'honeyfruitSlow', type: 'SLOW', duration: H.slowSec, value: H.slow });
  if (typeof updateBars === 'function') updateBars(c);
  _plantFruitRemove(f);
  return heal;
}
function _plantTickFruits(gt) {
  if (!_plantFruits.length) return;
  const champs = typeof listChampionUnits === 'function' ? listChampionUnits().filter((c) => _plantAlive(c) && !c.isTrainingDummy) : [];
  const fr = lolRangeToWorld(JUNGLE_PLANT_RULES.honey.fruitRadius);
  _plantFruits = _plantFruits.filter((f) => {
    if (gt >= f.expiresAt) { _plantFruitRemove(f); return false; }
    for (const c of champs) {
      const p = getWorldPosition(c);
      if (c._pullState || !p) continue;
      if (Math.hypot(p.x - f.pos.x, p.z - f.pos.z) <= (getCollisionRadius(c) || 0) + fr) { junglePlantEatFruit(c, f); return false; }
    }
    return true;
  });
}

// ---------------- 정찰 식물 ----------------
// 때린 챔피언이 바라보는 쪽(식물을 향한 방향)으로 꽃가루 부채꼴 - 맞은 적 챔피언 3초, 그 밖의 적 12초 드러냄.
function junglePlantPollen(u, attacker) {
  const S = JUNGLE_PLANT_RULES.scryer;
  if (!attacker) return [];
  const team = attacker.team || (typeof PLAYER_TEAM !== 'undefined' ? PLAYER_TEAM : 'BLUE');
  const o = u.mesh.position, ap = getWorldPosition(attacker);
  let dx = o.x - ap.x, dz = o.z - ap.z;
  if (Math.hypot(dx, dz) < 1e-6) { const y = attacker.root ? attacker.root.rotation.y : 0; dx = Math.sin(y); dz = Math.cos(y); }
  const l = Math.hypot(dx, dz); dx /= l; dz /= l;
  const len = lolRangeToWorld(S.length), cosHalf = Math.cos(S.halfAngleDeg * Math.PI / 180);
  const inCone = (p, rad) => {
    const rx = p.x - o.x, rz = p.z - o.z, d = Math.hypot(rx, rz);
    if (d > len + rad) return false;
    if (d <= rad) return true;
    return (rx * dx + rz * dz) / d >= cosHalf;
  };
  const cands = [];
  if (typeof listChampionUnits === 'function') for (const c of listChampionUnits()) if (_plantAlive(c) && c.team !== team) cands.push(c);
  if (typeof minions !== 'undefined' && minions) for (const m of minions) if (m && !m.isDead && m.team !== team) cands.push(m);
  if (typeof jungleMonsters !== 'undefined') for (const m of jungleMonsters) if (m && !m.isDead) cands.push(m);
  if (typeof wardSystem !== 'undefined' && wardSystem && wardSystem.wards) for (const w of wardSystem.wards) if (!w.destroyed && w.team !== team) cands.push(w);
  const hit = [];
  for (const t of cands) {
    const p = getWorldPosition(t);
    if (!p || !inCone(p, getCollisionRadius(t) || 0)) continue;
    const champ = t.isChampion || typeof t.championId === 'string';
    const sec = champ ? S.champSec : S.otherSec;
    if (typeof visionSystem !== 'undefined' && visionSystem && typeof visionSystem.revealUnit === 'function') visionSystem.revealUnit(t, sec, team);
    hit.push({ unit: t, sec });
  }
  return hit;
}

// ---------------- 폭발 꽃 착지 표시(나에게만 - 위키) ----------------
function _plantTickIndicator() {
  if (typeof THREE === 'undefined' || typeof scene === 'undefined' || !scene || typeof document === 'undefined') return;
  const me = typeof controller !== 'undefined' ? controller : null;
  let show = null;
  if (me && _plantAlive(me)) {
    const p = getWorldPosition(me), r = lolRangeToWorld(JUNGLE_PLANT_RULES.blast.radius) + (getCollisionRadius(me) || 0);
    for (const u of junglePlants) {
      if (u._bud || u.plantType !== 'blast' || u.isDead) continue;
      if (Math.hypot(p.x - u.mesh.position.x, p.z - u.mesh.position.z) <= r) { show = junglePlantBlastLanding(u.mesh.position, p, p); break; }
    }
  }
  if (!show) { if (_plantIndicator) _plantIndicator.visible = false; return; }
  if (!_plantIndicator) {
    const tex = new THREE.TextureLoader().load('assets/jungle/sru_plant_satchel_indicator.png');
    if ('colorSpace' in tex && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
    const s = lolRangeToWorld(280); // [근사] 착지 표시 크기(원작 LaunchAreaData InnerAreaTargetDistance 140 × 2)
    _plantIndicator = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    _plantIndicator.rotation.x = -Math.PI / 2;
    _plantIndicator.renderOrder = 3;
    scene.add(_plantIndicator);
  }
  _plantIndicator.position.set(show.x, 0.03, show.z);
  _plantIndicator.visible = true;
}

function junglePlantsClear() {
  for (const u of [...junglePlants]) _plantRemove(u);
  junglePlants = [];
  for (const f of _plantFruits) _plantFruitRemove(f);
  _plantFruits = [];
  _plantSlots = [];
  if (_plantIndicator) _plantIndicator.visible = false;
}
function junglePlantsState() {
  return { slots: _plantSlots, fruits: _plantFruits, plants: junglePlants };
}
