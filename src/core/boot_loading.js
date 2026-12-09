/* ============================================================
   boot_loading.js - 180차: 로딩 화면과 내려받기 진행률
   ------------------------------------------------------------
   - 페이지를 열면 index.html의 #bootScreen("게임을 불러오는 중")이 바로 보인다(스크립트가 내려오기 전에도 보이게
     HTML·CSS만으로 그린다). 이 파일이 실행되면 로비나 챔피언 로딩 화면으로 넘어갈 때 닫는다.
   - fetchWithProgress(): 큰 파일(GLB)을 받으며 받은 양을 묶음별로 모은다. 묶음 'world' = 미니언·구조물 모델,
     'champ:<id>' = 챔피언 모델.
   - 로비 아래쪽 줄(#lobbyLoadStatus)에 경기장·챔피언 준비 상태를, 게임 시작 뒤 #loading에 막대와 MB를 보여 준다.
   - championGlbFetch(): 챔피언 모델을 한 번만 받아 플레이어·봇이 같이 쓴다. 로비에서 챔피언을 고르면 미리 받기 시작한다.
   ============================================================ */
const assetProgress = { items: new Map(), dirty: false };

function _apItem(key, group) {
  let it = assetProgress.items.get(key);
  if (!it) { it = { group, loaded: 0, total: 0, done: false, failed: false }; assetProgress.items.set(key, it); }
  return it;
}
function _apChanged() {
  if (assetProgress.dirty || typeof globalThis.requestAnimationFrame !== 'function') return;
  assetProgress.dirty = true;
  globalThis.requestAnimationFrame(() => { assetProgress.dirty = false; try { renderLoadProgress(); } catch (e) { /* 표시 실패는 무시 */ } });
}
// groupPrefix로 시작하는 묶음들의 합계: { loaded, total(하나라도 크기를 모르면 0), count, doneCount, frac(0~1) }
function assetProgressSummary(groupPrefixes) {
  const prefixes = Array.isArray(groupPrefixes) ? groupPrefixes : [groupPrefixes];
  let loaded = 0, total = 0, count = 0, doneCount = 0, fracSum = 0, allKnown = true;
  for (const it of assetProgress.items.values()) {
    if (!prefixes.some((p) => it.group === p || it.group.startsWith(p + ':'))) continue;
    count++; if (it.done || it.failed) doneCount++;
    loaded += it.loaded; total += Math.max(it.total, it.loaded);
    if (!(it.total > 0 || it.done || it.failed)) allKnown = false;
    fracSum += it.done || it.failed ? 1 : it.total > 0 ? Math.min(1, it.loaded / it.total) : 0;
  }
  // 크기를 모두 알면 바이트 기준, 아니면 파일 수 기준
  const frac = count === 0 ? 1 : allKnown && total > 0 ? loaded / total : fracSum / count;
  return { loaded, total: allKnown ? total : 0, count, doneCount, frac: Math.max(0, Math.min(1, frac)) }; // total 0 = 전체 크기를 아직 모름
}

// 받은 양을 세며 ArrayBuffer로 받는다. 스트림을 못 쓰는 브라우저는 그냥 받는다.
async function fetchWithProgress(url, key, group, opts = {}) {
  const it = _apItem(key, group); it.done = false; it.failed = false; it.loaded = 0;
  _apChanged();
  try {
    const res = await fetch(url, { signal: opts.signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const len = +(res.headers.get('content-length') || 0);
    // 압축 전송(gzip 등)이면 content-length는 압축된 크기라 받은 양과 단위가 다르다 - 그때는 크기를 모르는 것으로 둔다
    it.total = res.headers.get('content-encoding') ? 0 : len;
    let buf;
    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader(); const chunks = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value); it.loaded += value.byteLength; _apChanged();
      }
      const out = new Uint8Array(it.loaded); let o = 0;
      for (const c of chunks) { out.set(c, o); o += c.byteLength; }
      buf = out.buffer;
    } else {
      buf = await res.arrayBuffer(); it.loaded = buf.byteLength;
    }
    it.total = it.loaded; it.done = true; _apChanged();
    return buf;
  } catch (e) {
    if (opts.signal && opts.signal.aborted) assetProgress.items.delete(key); else it.failed = true;
    _apChanged();
    throw e;
  }
}

// 챔피언 모델: 한 번만 받아 같이 쓴다(플레이어·봇·로비 미리 받기). 실패하거나 취소되면 다음에 다시 받는다.
const _champGlbCache = new Map(); // id → { promise, ctrl, claimed }
function championGlbFetch(id, opts = {}) {
  let e = _champGlbCache.get(id);
  if (!e) {
    const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
    e = { ctrl, claimed: false };
    e.promise = fetchWithProgress('assets/champions/' + id + '.glb', 'champ:' + id, 'champ:' + id, { signal: ctrl ? ctrl.signal : undefined })
      .catch((err) => { _champGlbCache.delete(id); throw err; });
    _champGlbCache.set(id, e);
  }
  if (!opts.prefetch) e.claimed = true; // 게임이 실제로 쓰는 모델은 취소하지 않는다
  return e.promise.then((buf) => buf.slice(0));
}
// 로비에서 챔피언을 고르면 잠깐(0.6초) 그대로일 때 미리 받는다. 다른 챔피언으로 바꾸면 아직 덜 받은 미리 받기는 취소한다.
let _champPrefetchTimer = null;
function championGlbPrefetch(id) {
  if (typeof location !== 'undefined' && location.protocol === 'file:') return;
  globalThis.clearTimeout(_champPrefetchTimer);
  for (const [k, e] of _champGlbCache) {
    const it = assetProgress.items.get('champ:' + k);
    if (k !== id && !e.claimed && it && !it.done && e.ctrl) { e.ctrl.abort(); _champGlbCache.delete(k); }
  }
  _champPrefetchTimer = globalThis.setTimeout(() => { championGlbFetch(id, { prefetch: true }).catch(() => {}); }, 600);
}

function _mb(b) { return (b / 1e6).toFixed(1); }
// 로딩 화면(#loading)에 보일 챔피언 - loadChampionFromLibrary가 정한다
let loadingChampId = null, loadingChampName = '';
function renderLoadProgress() {
  if (typeof document === 'undefined') return;
  const world = assetProgressSummary('world');
  // 로비 아래 줄
  const st = document.getElementById('lobbyLoadStatus');
  if (st) {
    // lobbyState는 이 파일보다 뒤(lobby_ui.js)의 const라 모듈이 다 실행되기 전엔 읽을 수 없다 - 로비 화면의 선택 표시를 본다
    const selBtn = document.querySelector('#lobbyChampGrid .lb-champ.sel'); const champ = selBtn ? selBtn.dataset.champ : null;
    const ci = champ ? assetProgress.items.get('champ:' + champ) : null;
    const parts = [];
    if (world.count && world.doneCount < world.count) parts.push(`경기장 준비 중 ${Math.round(world.frac * 100)}%`);
    if (ci && !ci.done && !ci.failed) parts.push(`챔피언 모델 ${ci.total ? Math.round(100 * ci.loaded / ci.total) + '%' : '받는 중'}`);
    st.textContent = parts.length ? parts.join(' · ') : '준비 완료';
    st.classList.toggle('ready', !parts.length);
  }
  // 게임 시작 뒤 로딩 화면
  const fill = document.getElementById('loadingBarFill');
  if (fill && loadingChampId) {
    const s = assetProgressSummary(['world', 'champ:' + loadingChampId]);
    fill.style.width = (s.frac * 100).toFixed(1) + '%';
    const det = document.getElementById('loadingDetail');
    if (det) det.textContent = s.doneCount >= s.count ? '게임을 준비하는 중...' : `${_mb(s.loaded)}${s.total ? ' / ' + _mb(s.total) : ''} MB 받는 중`;
  }
}
function setLoadingChampion(id, name) {
  loadingChampId = id; loadingChampName = name || id;
  const t = document.getElementById('loadingTitle'); if (t) t.textContent = `${loadingChampName} 불러오는 중`;
  const fill = document.getElementById('loadingBarFill'); if (fill) fill.style.width = '0%';
  renderLoadProgress();
}
// 처음 화면(#bootScreen)을 닫는다 - 모듈 실행이 끝나면(로비·챔피언 로딩 화면·시작 화면 중 하나가 이미 떠 있다) 닫는다.
function bootScreenHide() {
  const el = typeof document !== 'undefined' && document.getElementById('bootScreen');
  if (el) el.classList.add('hide');
}
if (typeof window !== 'undefined') globalThis.setTimeout(bootScreenHide, 0); // 00_game_clock.js가 setTimeout을 게임 시계용으로 다시 정의한다(이 파일이 먼저라 원래 것을 쓴다)
