/* entity_registry.js — 93차(온라인 1:1 준비): 엔티티 고유 ID
 * 지금까지는 유닛을 객체 참조로만 구분했다(id 필드 없음). 명령·스냅샷·이벤트가 유닛을 "숫자 ID"로 가리킬 수 있게,
 * 기존 객체를 건드리지 않고(필드 추가·생성 함수 수정 없음) 처음 조회할 때 ID를 붙이는 WeakMap 레지스트리를 둔다.
 *  - entityId(unit): 그 유닛의 ID(처음이면 새로 발급). 같은 객체는 항상 같은 ID, 지워진 유닛의 ID는 재사용하지 않는다.
 *  - entityKind(unit): 'champion' | 'dummy' | 'allyDummy' | 'minion' | 'turret' | 'inhibitor' | 'nexus' | 'ward' | 'unknown'
 *  - listEntities(): 지금 월드에 있는 유닛 전부(기존 전역 배열을 읽기만 한다 - 새 목록을 따로 저장하지 않는다).
 *  - findEntityById(id): ID → 유닛(없으면 null).
 * 서버 권위 구조로 갈 때는 생성 함수(createMinion 등)에서 ID를 발급하고 객체 참조 대신 ID를 저장하는 쪽으로 옮긴다(README 93차).
 */
// var + 초기값 없음: 파일 순서와 무관하게 쓸 수 있게 처음 부를 때 만든다(초기값을 두면 이 줄이 늦게 실행될 때 번호가 되감긴다).
var _entityIds;
var _entityNextId;
function entityId(unit) {
  if (!unit || (typeof unit !== 'object' && typeof unit !== 'function')) return null;
  if (!_entityIds) { _entityIds = new WeakMap(); _entityNextId = 1; }
  let id = _entityIds.get(unit);
  if (id == null) { id = _entityNextId++; _entityIds.set(unit, id); }
  return id;
}
// 97차(온라인 대전): 게스트 화면은 방장이 정한 ID를 그대로 쓴다 - 구조물·미니언·챔피언에 방장 쪽 ID를 붙인다.
// reserveEntityIds(n): 이 브라우저가 새로 발급하는 ID를 n부터 시작하게 한다(방장 ID와 겹치지 않게).
function assignEntityId(unit, id) {
  if (!unit || !Number.isInteger(id)) return null;
  if (!_entityIds) { _entityIds = new WeakMap(); _entityNextId = 1; }
  _entityIds.set(unit, id);
  return id;
}
function reserveEntityIds(n) {
  if (!_entityIds) { _entityIds = new WeakMap(); _entityNextId = 1; }
  if (_entityNextId < n) _entityNextId = n;
}
function entityKind(unit) {
  if (!unit) return 'unknown';
  if (typeof CharacterController !== 'undefined' && unit instanceof CharacterController) return 'champion';
  if (unit.isWard) return 'ward';
  if (unit.isMinion) return 'minion';
  if (unit.isJunglePlant) return 'plant'; // 254차
  if (unit.isJungleMonster) return 'monster'; // 248차
  if (unit.isTurret) return 'turret';
  if (unit.isInhibitor) return 'inhibitor';
  if (unit.isNexus) return 'nexus';
  if (unit.isAlly) return 'allyDummy';
  if (unit.isTrainingDummy || unit.isChampion) return 'dummy';
  return 'unknown';
}
// 기존 전역 배열들을 순서대로 모은다(중복 제거). 죽은 미니언·파괴된 와드는 목록에서 빠진다(기존 배열 규칙 그대로).
function listEntities() {
  const out = [], seen = new Set();
  const add = (u) => { if (u && !seen.has(u)) { seen.add(u); out.push(u); } };
  if (typeof controller !== 'undefined') add(controller);
  if (typeof enemyBots !== 'undefined' && enemyBots) enemyBots.forEach(add); // 97차: 챔피언 봇·원격 챔피언(예전엔 빠져 있어 우클릭 공격 명령이 대상을 못 찾았다)
  if (typeof dummy !== 'undefined') add(dummy);
  if (typeof placedDummies !== 'undefined' && placedDummies) placedDummies.forEach(add);
  if (typeof placedAllies !== 'undefined' && placedAllies) placedAllies.forEach(add);
  if (typeof minions !== 'undefined' && minions) minions.forEach(add);
  if (typeof jungleMonsters !== 'undefined' && jungleMonsters) jungleMonsters.forEach(add); // 248차
  if (typeof junglePlants !== 'undefined' && junglePlants) junglePlants.forEach(add); // 254차
  if (typeof turrets !== 'undefined' && turrets) turrets.forEach(add);
  if (typeof inhibitorBuildings !== 'undefined' && inhibitorBuildings) inhibitorBuildings.forEach(add);
  if (typeof nexusBuildings !== 'undefined' && nexusBuildings) nexusBuildings.forEach(add);
  if (typeof wardSystem !== 'undefined' && wardSystem && wardSystem.wards) wardSystem.wards.forEach((w) => { if (!w.destroyed) add(w); });
  return out;
}
// 153차: 목록 배열·Set을 만들지 않고 listEntities와 같은 순서로 바로 찾는다(온라인 대전·명령 처리에서 자주 불린다).
function _findIn(arr, id) {
  if (!arr) return null;
  for (let i = 0; i < arr.length; i++) { const u = arr[i]; if (u && entityId(u) === id) return u; }
  return null;
}
function findEntityById(id) {
  if (id == null) return null;
  let u;
  if (typeof controller !== 'undefined' && controller && entityId(controller) === id) return controller;
  if (typeof enemyBots !== 'undefined' && (u = _findIn(enemyBots, id))) return u;
  if (typeof dummy !== 'undefined' && dummy && entityId(dummy) === id) return dummy;
  if (typeof placedDummies !== 'undefined' && (u = _findIn(placedDummies, id))) return u;
  if (typeof placedAllies !== 'undefined' && (u = _findIn(placedAllies, id))) return u;
  if (typeof minions !== 'undefined' && (u = _findIn(minions, id))) return u;
  if (typeof jungleMonsters !== 'undefined' && (u = _findIn(jungleMonsters, id))) return u; // 248차
  if (typeof junglePlants !== 'undefined' && (u = _findIn(junglePlants, id))) return u; // 254차
  if (typeof turrets !== 'undefined' && (u = _findIn(turrets, id))) return u;
  if (typeof inhibitorBuildings !== 'undefined' && (u = _findIn(inhibitorBuildings, id))) return u;
  if (typeof nexusBuildings !== 'undefined' && (u = _findIn(nexusBuildings, id))) return u;
  if (typeof wukongCloneUnits !== 'undefined' && (u = _findIn(wukongCloneUnits, id))) return u; // 192차: 오공 분신
  if (typeof wardSystem !== 'undefined' && wardSystem && wardSystem.wards) for (const w of wardSystem.wards) if (!w.destroyed && entityId(w) === id) return w;
  return null;
}
