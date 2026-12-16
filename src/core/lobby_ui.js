/* ============================================================
   로비 화면 - 52차
   ------------------------------------------------------------
   게임 전에 챔피언·소환사 주문·룬 페이지를 고르고 "게임 시작". 처음 열면 뜨고(주소에 ?champ= 가 있거나 다른 경로로
   챔피언을 불러오면 닫힌다), 설정 창의 "로비" 버튼으로 다시 연다.
   룬 페이지 규칙(원작): 주 빌드 = 핵심 룬 1 + 1~3줄 한 개씩, 보조 빌드(주 빌드와 다른 것) = 1~3줄 중 서로 다른 두 줄에서
   하나씩(세 번째를 고르면 먼저 고른 것이 빠진다), 능력치 파편 3줄. 페이지는 챔피언마다 브라우저에 저장(rune_system.js).
   ============================================================ */
const LOBBY_CHAMP_KEY = 'lolsim.lobbyChamp', LOBBY_SPELLS_KEY = 'lolsim.spells';
const lobbyState = { champ: null, page: null, spells: ['flash', 'heal'], activeSpellSlot: 0, pendingSpells: null };

function _lobbyLoad(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v == null ? fallback : v; } catch (e) { return fallback; } }
function _lobbySave(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 저장 불가 */ } }
function _lobbyChampList() { return typeof CHAMPION_MODEL_LIBRARY !== 'undefined' ? CHAMPION_MODEL_LIBRARY : []; }
function _lobbyEl(id) { return document.getElementById(id); }
function _runeIcon(id) { return `assets/runes/${id}.png`; }

function openLobby() {
  const ov = _lobbyEl('lobbyOverlay'); if (!ov) return;
  const cur = (typeof controller !== 'undefined' && controller && controller.championId) || _lobbyLoad(LOBBY_CHAMP_KEY, 'garen');
  lobbyState.champ = _lobbyChampList().some(([k]) => k === cur) ? cur : 'garen';
  lobbyState.page = (typeof controller !== 'undefined' && controller && controller.championId === lobbyState.champ && controller.runePage)
    ? JSON.parse(JSON.stringify(controller.runePage)) : runePageFor(lobbyState.champ);
  const s = (typeof controller !== 'undefined' && controller && controller.summoners) ? [controller.summoners.D.id, controller.summoners.F.id] : _lobbyLoad(LOBBY_SPELLS_KEY, ['flash', 'heal']);
  lobbyState.spells = s; lobbyState.activeSpellSlot = 0;
  ov.classList.add('show');
  renderLobby();
  if (typeof championGlbPrefetch === 'function') championGlbPrefetch(lobbyState.champ); // 180차: 고른 챔피언 모델을 미리 받는다
  if (typeof renderLoadProgress === 'function') renderLoadProgress();
}
function closeLobby() { const ov = _lobbyEl('lobbyOverlay'); if (ov) ov.classList.remove('show'); }
function isLobbyOpen() { const ov = _lobbyEl('lobbyOverlay'); return !!(ov && ov.classList.contains('show')); }

function renderLobby() {
  _renderLobbyChamps(); _renderLobbyRunes(); _renderLobbySpells(); _renderLobbyPick();
}
function _renderLobbyPick() {
  const name = (_lobbyChampList().find(([k]) => k === lobbyState.champ) || [])[1] || lobbyState.champ;
  const icon = _lobbyEl('lobbyPickIcon'); if (icon) icon.src = `assets/champion_icons/${lobbyState.champ}/icon.png`;
  const nm = _lobbyEl('lobbyPickName'); if (nm) nm.textContent = name;
}
function _renderLobbyChamps() {
  const grid = _lobbyEl('lobbyChampGrid'); if (!grid) return;
  grid.innerHTML = '';
  for (const [id, name] of _lobbyChampList()) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lb-champ' + (id === lobbyState.champ ? ' sel' : ''); b.dataset.champ = id; b.title = name;
    b.innerHTML = `<img src="assets/champion_icons/${id}/icon.png" alt=""><span>${name}</span>`;
    b.addEventListener('click', () => {
      lobbyState.champ = id; lobbyState.page = runePageFor(id); renderLobby();
      if (typeof championGlbPrefetch === 'function') championGlbPrefetch(id);
      if (typeof renderLoadProgress === 'function') renderLoadProgress();
    });
    grid.appendChild(b);
  }
}
function _lobbyRuneButton(rune, selected, onClick, cls = '') {
  const b = document.createElement('button');
  b.type = 'button'; b.className = `lb-rune ${cls}${selected ? ' sel' : ''}${RUNE_IMPLEMENTED.has(rune.key) ? '' : ' noimpl'}`;
  b.dataset.rune = rune.id;
  b.innerHTML = `<img src="${_runeIcon(rune.id)}" alt="">`;
  b.title = `${rune.name}\n${rune.desc}${RUNE_IMPLEMENTED.has(rune.key) ? '' : '\n(이 연습장에서는 효과 없음)'}`;
  b.addEventListener('mouseenter', () => _lobbyRuneInfo(rune));
  b.addEventListener('click', onClick);
  return b;
}
function _lobbyRuneInfo(rune) {
  const el = _lobbyEl('lobbyRuneInfo'); if (!el) return;
  el.innerHTML = `<b>${rune.name}</b> ${RUNE_IMPLEMENTED.has(rune.key) ? '' : '<em>이 연습장에서는 효과 없음</em>'}<div>${rune.desc}</div>`;
}
function _lobbyTreeTabs(container, selectedId, excludeId, onPick) {
  const row = document.createElement('div'); row.className = 'lb-trees';
  for (const t of RUNE_TREES) {
    if (t.id === excludeId) continue;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lb-tree' + (t.id === selectedId ? ' sel' : ''); b.dataset.tree = t.id; b.title = t.name;
    b.innerHTML = `<img src="assets/runes/tree_${t.id}.png" alt=""><span>${t.name}</span>`;
    b.addEventListener('click', () => onPick(t));
    row.appendChild(b);
  }
  container.appendChild(row);
}
function _renderLobbyRunes() {
  const box = _lobbyEl('lobbyRunes'); if (!box || typeof RUNE_TREES === 'undefined') return;
  const p = lobbyState.page;
  box.innerHTML = '';
  // 주 빌드
  const prim = document.createElement('div'); prim.className = 'lb-col';
  prim.innerHTML = '<h3>주 빌드</h3>';
  _lobbyTreeTabs(prim, p.primary, null, (t) => {
    if (t.id === p.primary) return;
    if (t.id === p.secondary) { // 주·보조가 같아지면 보조를 다른 빌드로
      const other = RUNE_TREES.find((x) => x.id !== t.id);
      p.secondary = other.id; p.secondaryRunes = [other.slots[1][0].id, other.slots[2][0].id];
    }
    p.primary = t.id; p.keystone = t.slots[0][0].id; p.rows = [t.slots[1][0].id, t.slots[2][0].id, t.slots[3][0].id];
    _renderLobbyRunes();
  });
  const pt = runeTree(p.primary);
  pt.slots.forEach((runes, i) => {
    const row = document.createElement('div'); row.className = 'lb-row' + (i === 0 ? ' keystones' : '');
    for (const r of runes) {
      const sel = i === 0 ? p.keystone === r.id : p.rows[i - 1] === r.id;
      row.appendChild(_lobbyRuneButton(r, sel, () => { if (i === 0) p.keystone = r.id; else p.rows[i - 1] = r.id; _renderLobbyRunes(); _lobbyRuneInfo(r); }, i === 0 ? 'big' : ''));
    }
    prim.appendChild(row);
  });
  box.appendChild(prim);
  // 보조 빌드
  const sec = document.createElement('div'); sec.className = 'lb-col';
  sec.innerHTML = '<h3>보조 빌드</h3>';
  _lobbyTreeTabs(sec, p.secondary, p.primary, (t) => {
    if (t.id === p.secondary) return;
    p.secondary = t.id; p.secondaryRunes = [t.slots[1][0].id, t.slots[2][0].id];
    _renderLobbyRunes();
  });
  const st = runeTree(p.secondary);
  st.slots.forEach((runes, i) => {
    if (i === 0) return;
    const row = document.createElement('div'); row.className = 'lb-row';
    for (const r of runes) {
      row.appendChild(_lobbyRuneButton(r, p.secondaryRunes.includes(r.id), () => {
        const rowOf = (id) => (runeFind(id) || {}).row;
        const sameRow = p.secondaryRunes.findIndex((id) => rowOf(id) === i);
        if (sameRow >= 0) p.secondaryRunes[sameRow] = r.id; // 같은 줄이면 바꾸기
        else { p.secondaryRunes.push(r.id); if (p.secondaryRunes.length > 2) p.secondaryRunes.shift(); } // 세 번째면 먼저 고른 것 빼기
        _renderLobbyRunes(); _lobbyRuneInfo(r);
      }));
    }
    sec.appendChild(row);
  });
  // 능력치 파편
  const sh = document.createElement('div'); sh.className = 'lb-shards';
  RUNE_SHARD_ROWS.forEach((row, i) => {
    const r = document.createElement('div'); r.className = 'lb-row shard';
    for (const s of row) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'lb-shard' + (p.shards[i] === s.key ? ' sel' : ''); b.title = s.name; b.dataset.shard = s.key;
      b.innerHTML = `<img src="assets/runes/shard_${s.key}.png" alt="">`;
      b.addEventListener('mouseenter', () => { const el = _lobbyEl('lobbyRuneInfo'); if (el) el.innerHTML = `<b>능력치 파편</b><div>${s.name}</div>`; });
      b.addEventListener('click', () => { p.shards[i] = s.key; _renderLobbyRunes(); });
      r.appendChild(b);
    }
    sh.appendChild(r);
  });
  sec.appendChild(sh);
  box.appendChild(sec);
}
function _renderLobbySpells() {
  const box = _lobbyEl('lobbySpells'); if (!box || typeof SUMMONER_SPELL_DATA === 'undefined') return;
  box.innerHTML = '';
  const slots = document.createElement('div'); slots.className = 'lb-spell-slots';
  ['D', 'F'].forEach((k, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lb-spell-slot' + (lobbyState.activeSpellSlot === i ? ' active' : ''); b.dataset.slot = k;
    b.innerHTML = `<img src="assets/spells/${lobbyState.spells[i]}.png" alt=""><span>${k}</span>`;
    b.title = `${k}: ${SUMMONER_SPELL_DATA[lobbyState.spells[i]].nameKo}`;
    b.addEventListener('click', () => { lobbyState.activeSpellSlot = i; _renderLobbySpells(); });
    slots.appendChild(b);
  });
  box.appendChild(slots);
  const list = document.createElement('div'); list.className = 'lb-spell-list';
  for (const id of SUMMONER_SPELL_ORDER) {
    const d = SUMMONER_SPELL_DATA[id];
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'lb-spell' + (lobbyState.spells.includes(id) ? ' sel' : ''); b.dataset.spell = id; b.title = `${d.nameKo}\n${d.descKo}`;
    b.innerHTML = `<img src="assets/spells/${id}.png" alt="">`;
    b.addEventListener('click', () => {
      const i = lobbyState.activeSpellSlot, other = 1 - i;
      if (lobbyState.spells[other] === id) lobbyState.spells[other] = lobbyState.spells[i]; // 같은 주문 두 개는 못 든다 - 서로 바꾸기
      lobbyState.spells[i] = id; lobbyState.activeSpellSlot = other;
      _renderLobbySpells();
    });
    list.appendChild(b);
  }
  box.appendChild(list);
}
function lobbyStart() {
  if (typeof netPickActive === 'function' && netPickActive()) { netPickLock(); return; } // 99차: 온라인 픽창에서는 "확정"
  if (typeof netLobbyMode === 'function' && netLobbyCurrentMode() === 'online') return; // 온라인 탭(방 만들기·참가 화면)에서는 시작하지 않는다
  const champ = lobbyState.champ, page = lobbyState.page;
  if (!runeValidatePage(page)) { if (typeof showSkillToast === 'function') showSkillToast('룬 페이지가 올바르지 않습니다'); return; }
  runeSavePage(champ, page);
  _lobbySave(LOBBY_CHAMP_KEY, champ); _lobbySave(LOBBY_SPELLS_KEY, lobbyState.spells);
  closeLobby();
  if (typeof window !== 'undefined') window.__matchMode = true; // 117차: 로비 시작 = 실전 규칙
  if (typeof controller !== 'undefined' && controller && controller.championId === champ) { runeSetPage(controller, page); lobbyApplyPending(controller, lobbyState.spells); if (typeof applyMatchStart === 'function') applyMatchStart(controller); return; }
  lobbyState.pendingSpells = lobbyState.spells.slice();
  if (typeof loadChampionFromLibrary === 'function') loadChampionFromLibrary(champ);
}
// 챔피언을 다 불러온 뒤(로더가 부른다): 로비에서 고른 소환사 주문을 넣고 로비를 닫는다.
function lobbyApplyPending(ctrl, spells = null) {
  // 90차(QA): 로비를 거치지 않고(챔피언 목록·GLB·?champ=) 불러와도 저장해 둔 소환사 주문을 쓴다(예전엔 늘 점멸/회복으로 돌아갔다).
  const s = spells || lobbyState.pendingSpells || _lobbyLoad(LOBBY_SPELLS_KEY, null);
  if (ctrl && s && typeof setSummonerSpell === 'function') { setSummonerSpell(ctrl, 'D', s[0]); setSummonerSpell(ctrl, 'F', s[1]); }
  lobbyState.pendingSpells = null;
  closeLobby();
  if (typeof updateHudStats === 'function') updateHudStats(ctrl, true);
}

if (typeof document !== 'undefined') {
  const start = _lobbyEl('lobbyStartBtn'); if (start) start.addEventListener('click', lobbyStart);
  // 247차: 맵 선택(칼바람 나락 / 소환사의 협곡). 맵은 페이지를 열 때 만들어지므로 바꾸면 주소(?map=sr)를 바꿔 다시 연다.
  if (start && !_lobbyEl('lobbyMapSelect')) {
    const wrap = document.createElement('label'); wrap.id = 'lobbyMapRow';
    wrap.style.cssText = 'display:flex;align-items:center;gap:8px;font-size:13px;color:#c8aa6e;margin:6px 0;';
    wrap.textContent = '맵';
    const sel = document.createElement('select'); sel.id = 'lobbyMapSelect'; sel.style.cssText = 'flex:1;padding:4px;background:#0a1015;color:#f0e6d2;border:1px solid #785a28;';
    for (const [v, t] of [['ha', '칼바람 나락'], ['sr', '소환사의 협곡']]) { const o = document.createElement('option'); o.value = v; o.textContent = t; sel.appendChild(o); }
    sel.value = typeof GAME_MAP_ID !== 'undefined' ? GAME_MAP_ID : 'ha';
    sel.addEventListener('change', () => {
      const u = new URL(location.href);
      if (sel.value === 'sr') u.searchParams.set('map', 'sr'); else u.searchParams.delete('map');
      location.href = u.toString();
    });
    wrap.appendChild(sel);
    const status = _lobbyEl('lobbyLoadStatus');
    start.parentNode.insertBefore(wrap, status || start);
  }
  const reset = _lobbyEl('lobbyResetRunes'); if (reset) reset.addEventListener('click', () => { lobbyState.page = runeDefaultPage(lobbyState.champ); _renderLobbyRunes(); });
  const open = _lobbyEl('openLobbyBtn'); if (open) open.addEventListener('click', openLobby);
  const params = new URLSearchParams(location.search);
  if (!params.get('champ') && !params.has('nolobby')) openLobby();
  else if (!params.get('champ')) { const ge = _lobbyEl('glbEntry'); if (ge) ge.classList.add('show'); } // 180차: 로비 없이 열면 예전 시작 화면(파일 고르기)
}
