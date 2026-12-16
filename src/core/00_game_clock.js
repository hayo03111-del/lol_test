/* 00_game_clock.js — 95차: 게임 시계와 전투 행위자 문맥
 *
 * 1) 게임 시계 = 실제 시간 − (일시정지한 시간 + 시뮬레이션이 버린 시간). 메인 루프는 긴 프레임을 0.05초 조각으로 최대 3번(0.15초)까지
 *    나눠 돌리고(96차 고정 간격), 그보다 긴 멈춤(탭 전환·큰 끊김)만 버린다.
 *    - 페이지 전체의 performance.now()를 이 시계로 바꾼다(96차) - 번들 코드·three.js 시계·브라우저 점검 스크립트가 모두 같은 시계를 본다.
 *      보통 화면(20fps 이상)에서 일시정지하지 않으면 실제 시간과 같다.
 *    - 그래서 상태 효과 만료·재사용 대기·스킬 타이머가 일시정지 중에 흐르지 않고(95차), 아주 느린 화면(20fps 미만)에서도
 *      이동과 같은 빠르기로 흐른다(96차 - 예전엔 dt가 0.05초로 잘려 이동은 느려지고 타이머만 실제 시간으로 앞서 갔다).
 *    - setTimeout(페이지 전체, 96차): 예약한 게임 시각이 될 때 실행한다(일시정지·느린 화면이면 그만큼 늦게). setInterval: 일시정지 중의 실행은 건너뛴다.
 *    - 메인 루프가 매 프레임 gameClockFrame()을 불러 버린 시간을 센다.
 *
 * 2) 전투 행위자: "지금 누구의 입장에서 판정하는가". 판정 함수(getAllEnemyUnits 등)와 피해 출처 기본값이 이것을 본다.
 *    플레이어 차례면 null(= 전역 controller), 적 챔피언 봇이 움직이거나 스킬을 쓰는 동안에는 그 봇이다.
 *    setTimeout/setInterval은 예약하던 순간의 행위자를 기억했다가 실행할 때 되살린다 - 봇 스킬의 지연 피해도 봇의 것이 된다.
 *    투사체는 projectile_system.js가 발사 순간의 행위자를 기억한다.
 */
// 104차: 전용 서버가 띄운 시뮬레이션 페이지(index.html?sim=…)는 화면을 그리지 않는다 - 번들 맨 앞에서 정해 둔다(메인 루프가 시작되기 전).
if (typeof window !== 'undefined' && typeof location !== 'undefined' && /[?&]sim=/.test(location.search || '')) window.__netSimMode = true;
// 232차: 전용 서버 시뮬레이션 페이지는 화면을 그리지 않는다 - 미니언·건물의 뼈대 애니메이션(믹서)·체력 바 그리기를 건너뛴다(게임 규칙은 타이머라 영향 없음).
//   무료 서버(CPU 0.1개)에서 미니언이 쌓이면 이 갱신이 시뮬레이션 시간의 큰 몫이어서 프레임이 밀리고 핑이 치솟았다.
const NET_SIM_SKIP_VISUALS = typeof window !== 'undefined' && !!window.__netSimMode;
let __combatActor = null;
function withCombatActor(actor, fn) {
  const prev = __combatActor;
  __combatActor = actor || null;
  try { return fn(); } finally { __combatActor = prev; }
}

const __gcRealNow = (() => { const p = globalThis.performance; const f = p.now; return () => f.call(p); })(); // 실제 시간(덮어쓰기 전 원본)
let __gcLostMs = 0, __gcPauseStartedAt = null, __gcLastRaw = null;
function __gcUnpinnedNow() { return (__gcPauseStartedAt != null ? __gcPauseStartedAt : __gcRealNow()) - __gcLostMs; }
// 153차: 시뮬레이션 단계 안에서는 그 단계의 게임 시각을 돌려준다(아래 gameClockStepBegin). 밖에서는 지금 게임 시각.
let __gcPinned = null, __gcLastHanded = -Infinity;
function gameClockNow() {
  if (__gcPinned != null) return __gcPinned;
  const t = __gcUnpinnedNow();
  if (t > __gcLastHanded) __gcLastHanded = t;
  return t;
}
function gameClockSetPaused(p) {
  const t = __gcRealNow();
  if (p && __gcPauseStartedAt == null) __gcPauseStartedAt = t;
  else if (!p && __gcPauseStartedAt != null) { __gcLostMs += t - __gcPauseStartedAt; __gcPauseStartedAt = null; }
}
function gameClockIsPaused() { return __gcPauseStartedAt != null; }
// 메인 루프가 매 프레임(시계 dt를 읽기 전에) 부른다 - 지난 프레임에서 maxStepMs를 넘은 만큼은 시뮬레이션이 진행하지 않았으므로 게임 시계에서도 뺀다.
function gameClockFrame(maxStepMs = 50) {
  const raw = __gcRealNow();
  if (__gcLastRaw != null && __gcPauseStartedAt == null) { const d = raw - __gcLastRaw; if (d > maxStepMs) __gcLostMs += d - maxStepMs; }
  __gcLastRaw = raw;
}
/* 153차: 타이머를 시뮬레이션 단계 안에서 실행한다.
 * 예전엔 setTimeout으로 예약한 일(스킬 지연 피해·상태 해제 등)이 브라우저 타이머로 프레임 사이 아무 때나 실행됐다. 그래서
 *  - 한 프레임을 여러 단계(0.05초씩 최대 3번)로 나눠 돌릴 때 모든 단계가 같은 시각을 보고, 그 사이에 끼어야 할 타이머는
 *    단계 순서와 상관없이 프레임 밖에서 실행됐다(느린 화면일수록 판정 순서가 어긋남).
 *  - 같은 시각의 이동·충돌·피해 처리와 타이머의 앞뒤가 매번 달랐다.
 * 이제 simulateStep이 단계마다 gameClockStepBegin(dt)을 불러 그 단계의 게임 시각을 정하고(앞 단계 + dt, 지금 시각을 넘지 않게,
 * 뒤로 가지 않게), 시각이 된 타이머를 예약 시각·예약 순서대로 그 자리에서 실행한다. 단계 안에서는 performance.now()가 그 단계 시각이다.
 * 시뮬레이션이 돌지 않을 때(로비·온라인 대전 참가자 화면·단위 테스트)는 예전처럼 브라우저 타이머에서 바로 실행한다. */
const __gcReady = []; // 시각이 됐고 다음 단계에서 실행할 타이머 {id, due, fn, args, actor}(due·id 순)
let __gcSimCursor = null, __gcSimLastRealAt = -Infinity, __gcReadyWatch = null;
const __GC_SIM_ALIVE_MS = 250;
function __gcSimRunning() { return __gcRealNow() - __gcSimLastRealAt < __GC_SIM_ALIVE_MS; }
function __gcRunTimer(e) {
  try { withCombatActor(e.actor, () => e.fn(...e.args)); } catch (err) { console.error('[게임 타이머] 실행 중 오류', err); }
}
function __gcEnqueueReady(e) {
  let i = __gcReady.length;
  while (i > 0 && (__gcReady[i - 1].due > e.due || (__gcReady[i - 1].due === e.due && __gcReady[i - 1].id > e.id))) i--;
  __gcReady.splice(i, 0, e);
  // 시뮬레이션이 멈춘 채(일시정지가 아닌데) 단계가 오지 않으면 여기서 실행한다 - 로비로 나가거나 참가자 화면으로 바뀐 경우.
  if (!__gcReadyWatch) __gcReadyWatch = __hostSetTimeout(__gcReadyWatchdog, __GC_SIM_ALIVE_MS + 50);
}
function __gcReadyWatchdog() {
  __gcReadyWatch = null;
  if (!__gcReady.length) return;
  if (!__gcSimRunning() && !gameClockIsPaused()) { const list = __gcReady.splice(0); for (const e of list) { __gcTimers.delete(e.id); __gcRunTimer(e); } }
  if (__gcReady.length) __gcReadyWatch = __hostSetTimeout(__gcReadyWatchdog, __GC_SIM_ALIVE_MS + 50);
}
function gameClockStepBegin(dtSec) {
  const raw = __gcUnpinnedNow();
  let c = __gcSimCursor == null ? raw : __gcSimCursor + Math.max(0, dtSec) * 1000;
  if (c > raw) c = raw;
  // 밖(입력 처리 등)에서 이미 본 시각보다 뒤로 가지 않는다. 단 탭을 오래 가렸다 돌아와 게임 시계가 버린 시간만큼 당겨진
  // 경우(본 시각이 지금보다 한참 뒤)는 지금 시각을 따른다 - 그러지 않으면 가렸던 시간만큼 게임이 멈춘다.
  if (__gcLastHanded > raw + __GC_SIM_ALIVE_MS) __gcLastHanded = raw;
  if (c < __gcLastHanded) c = __gcLastHanded;
  if (raw - c > __GC_SIM_ALIVE_MS) c = raw;    // 오래 멈췄다 다시 돌면 지금 시각부터
  __gcSimCursor = c; __gcPinned = c; __gcSimLastRealAt = __gcRealNow();
  while (__gcReady.length && __gcReady[0].due <= c) { const e = __gcReady.shift(); __gcTimers.delete(e.id); __gcRunTimer(e); }
}
function gameClockStepEnd() {
  if (__gcPinned != null && __gcPinned > __gcLastHanded) __gcLastHanded = __gcPinned;
  __gcPinned = null;
}
const performance = { now: gameClockNow };
try { globalThis.performance.now = gameClockNow; } catch (e) { /* 덮어쓸 수 없으면 번들 안에서만 게임 시계 */ }

// 아래 네 함수는 const로 둔다 - 함수 선언이면 일반 스크립트에서 전역(globalThis.setTimeout)을 덮어써 자기 자신을 부르게 된다.
// 96차: 페이지 전체의 setTimeout/setInterval도 이것으로 바꾼다(아래) - 그래서 원래 브라우저 타이머는 먼저 잡아 둔다.
const __hostSetTimeout = globalThis.setTimeout.bind(globalThis), __hostClearTimeout = globalThis.clearTimeout.bind(globalThis);
const __hostSetInterval = globalThis.setInterval.bind(globalThis), __hostClearInterval = globalThis.clearInterval.bind(globalThis);
const __gcTimers = new Map();
// 게임 타이머 번호는 10억부터 - 브라우저 타이머 번호(1부터)와 겹치지 않게. 겹치면 이미 끝난 게임 타이머를 지울 때 같은 번호의 다른
// 브라우저 타이머가 지워졌다(96차 점검에서 발견 - 점검 스크립트의 대기 타이머가 사라져 멈춤).
const __GC_TIMER_BASE = 1e9;
let __gcTimerSeq = __GC_TIMER_BASE;
const setTimeout = function setTimeout(fn, ms = 0, ...args) {
  if (typeof fn !== 'function') return __hostSetTimeout(fn, ms, ...args);
  const id = ++__gcTimerSeq, actor = __combatActor;
  const wait = Math.max(0, Number(ms) || 0);
  const due = gameClockNow() + wait;
  const fire = () => {
    // 일시정지 중이거나(멈춘 시간만큼 뒤로 밀렸다) 아직 게임 시각이 안 됐으면 다시 기다린다.
    if (gameClockIsPaused()) { __gcTimers.set(id, __hostSetTimeout(fire, 50)); return; }
    const left = due - __gcUnpinnedNow(); // 153차: 내부 확인용 - '이미 본 시각'으로 치지 않는다
    if (left > 1) { __gcTimers.set(id, __hostSetTimeout(fire, left)); return; }
    if (__gcSimRunning()) { __gcTimers.set(id, null); __gcEnqueueReady({ id, due, fn, args, actor }); return; } // 153차: 다음 시뮬레이션 단계에서 실행
    __gcTimers.delete(id);
    withCombatActor(actor, () => fn(...args));
  };
  __gcTimers.set(id, __hostSetTimeout(fire, wait));
  return id;
};
const setInterval = function setInterval(fn, ms = 0, ...args) {
  if (typeof fn !== 'function') return __hostSetInterval(fn, ms, ...args);
  const id = ++__gcTimerSeq, actor = __combatActor;
  __gcTimers.set(id, __hostSetInterval(() => { if (!gameClockIsPaused()) withCombatActor(actor, () => fn(...args)); }, ms));
  return id;
};
const clearTimeout = function clearTimeout(id) {
  const h = __gcTimers.get(id);
  if (h !== undefined) {
    if (h === null) { const i = __gcReady.findIndex((e) => e.id === id); if (i >= 0) __gcReady.splice(i, 1); } // 실행 대기 중이던 타이머
    else __hostClearTimeout(h);
    __gcTimers.delete(id);
  } else if (!(id >= __GC_TIMER_BASE)) __hostClearTimeout(id);
};
const clearInterval = function clearInterval(id) {
  const h = __gcTimers.get(id);
  if (h === null) { clearTimeout(id); return; } // setTimeout 번호를 clearInterval로 지운 경우(브라우저도 허용)
  if (h !== undefined) { __hostClearInterval(h); __gcTimers.delete(id); } else if (!(id >= __GC_TIMER_BASE)) __hostClearInterval(id);
};
// 96차: 페이지 전체 타이머도 게임 시계로 - 번들 밖 코드(브라우저 점검 스크립트 등)의 대기도 같은 시계로 잰다.
try {
  globalThis.setTimeout = setTimeout; globalThis.clearTimeout = clearTimeout;
  globalThis.setInterval = setInterval; globalThis.clearInterval = clearInterval;
} catch (e) { /* 바꿀 수 없으면 번들 안에서만 */ }
