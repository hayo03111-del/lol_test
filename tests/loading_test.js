// 180차: 로딩 - 처음 화면(#bootScreen), 진행률(fetchWithProgress·assetProgressSummary), 챔피언 모델 한 번만 받기,
// 압축 GLB(meshopt)·디코더, 맵 텍스처 저장소 사본(WebP).
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.resolve(__dirname, '..');
let pass = 0;
function assert(cond, msg) { if (!cond) { console.error('FAIL:', msg); process.exitCode = 1; } else { pass++; console.log('ok:', msg); } }
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const strip = (s) => s.replace(/\/\*[^]*?\*\/|\/\/.*$/gm, '');

const src = read('src/core/boot_loading.js');
const code = strip(src);
// 빌드는 모든 파일을 한 모듈로 잇는다 - 이 파일이 맨 앞이라 뒤 파일의 const(setTimeout 등을 다시 정의하는 00_game_clock.js,
// lobbyState)를 건드리면 "초기화 전 접근" 오류로 게임 전체가 멈춘다(작업 중 실제로 났다)
assert(!/(^|[^.\w])(setTimeout|clearTimeout|setInterval|requestAnimationFrame|performance)\s*\(/m.test(code), '뒤 파일이 다시 정의하는 setTimeout 등을 맨이름으로 부르지 않는다(globalThis.*)');
assert(!/\blobbyState\b/.test(code), 'lobbyState(뒤 파일의 const)를 읽지 않는다');
const man = JSON.parse(read('src/build_manifest.json')).parts;
assert(man[0] === 'src/core/boot_loading.js', '빌드 목록 맨 앞에 boot_loading.js');

// 진행률 계산(가짜 fetch·스트림)
const items = { 'a.glb': 1000, 'b.glb': 3000 };
const ctx = { console, globalThis: null, fetch: async (url) => {
  const n = items[url]; let sent = 0;
  return { ok: true, headers: { get: (h) => (h === 'content-length' ? String(n) : null) },
    body: { getReader: () => ({ read: async () => { if (sent >= n) return { done: true }; const k = Math.min(500, n - sent); sent += k; return { done: false, value: new Uint8Array(k) }; } }) } };
} };
ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);
(async () => {
  const p1 = ctx.fetchWithProgress('a.glb', 'world:a', 'world');
  const p2 = ctx.fetchWithProgress('b.glb', 'world:b', 'world');
  const [b1, b2] = await Promise.all([p1, p2]);
  assert(b1.byteLength === 1000 && b2.byteLength === 3000, '받은 데이터 크기 그대로');
  const s = vm.runInContext("assetProgressSummary('world')", ctx);
  assert(s.count === 2 && s.doneCount === 2 && s.frac === 1 && s.total === 4000 && s.loaded === 4000, `묶음 합계(2개, 4000바이트, 100%)`);
  vm.runInContext("assetProgress.items.set('champ:x', { group: 'champ:x', loaded: 250, total: 1000, done: false, failed: false })", ctx);
  const s2 = vm.runInContext("assetProgressSummary(['world', 'champ:x'])", ctx);
  assert(Math.abs(s2.frac - 4250 / 5000) < 1e-9, `여러 묶음 - 바이트 기준 진행률 ${s2.frac.toFixed(3)}`);
  vm.runInContext("assetProgress.items.set('champ:y', { group: 'champ:y', loaded: 100, total: 0, done: false, failed: false })", ctx);
  const s3 = vm.runInContext("assetProgressSummary(['champ:y'])", ctx);
  assert(s3.total === 0 && s3.frac === 0, '크기를 모르면 전체 크기 0(받은 양만 보인다)');
  const lsrc = strip(read('src/loader/champion_glb_loader.js')), bsrc = strip(read('src/world/enemy_bot.js'));
  assert(/championGlbFetch\(id\)/.test(lsrc) && /return championGlbFetch\(id\)/.test(bsrc), '플레이어·봇이 같은 챔피언 모델 저장소를 쓴다');
  assert(/fetchWithProgress\(url, 'world:' \+ key, 'world'\)/.test(lsrc), '미니언·구조물 모델 진행률');
  assert(/championGlbPrefetch\(id\)/.test(read('src/core/lobby_ui.js')), '로비에서 고른 챔피언 모델을 미리 받는다');

  // index.html: 처음 화면은 스크립트 없이도 보이고, 예전 GLB 시작 화면은 기본으로 숨긴다
  const html = read('index.html');
  assert(html.indexOf('id="bootScreen"') > 0 && html.indexOf('id="bootScreen"') < html.indexOf('id="canvas-container"'), '#bootScreen이 body 맨 앞');
  assert(/<div id="glbEntry">/.test(html), '예전 시작 화면(glbEntry)은 기본으로 숨김');
  assert(/id="loadingBarFill"/.test(html) && /id="lobbyLoadStatus"/.test(html), '로딩 막대·로비 준비 상태 줄');

  // 압축 GLB와 디코더
  assert(/setMeshoptDecoder\(MeshoptDecoder\)/.test(read('src/runtime_imports.js')), '모든 GLTFLoader에 meshopt 디코더');
  const glbs = ['champions', 'minions', 'structures'].flatMap((d) => fs.readdirSync(path.join(ROOT, 'assets', d)).filter((f) => f.endsWith('.glb')).map((f) => path.join('assets', d, f)));
  const notCompressed = glbs.filter((f) => { const b = fs.readFileSync(path.join(ROOT, f)); const n = b.readUInt32LE(12); return !JSON.parse(b.slice(20, 20 + n).toString()).extensionsUsed?.includes('EXT_meshopt_compression'); });
  assert(glbs.length >= 38 && notCompressed.length === 0, `GLB ${glbs.length}개 모두 압축됨${notCompressed.length ? ' - 안 됨: ' + notCompressed.join(',') + ' (bash tools/compress_glb.sh)' : ''}`);

  // 맵 텍스처: 코드가 쓰는 이름마다 WebP 사본
  const ha = read('src/world/howling_abyss.js');
  const names = [...ha.matchAll(/useOriginal\(\w+, '([a-z_0-9]+)\.png'/g)].map((m) => m[1]);
  const missing = names.filter((n) => !fs.existsSync(path.join(ROOT, 'assets/maps/howling_abyss', n + '.webp')));
  assert(names.length >= 9 && missing.length === 0, `맵 텍스처 ${names.length}개 WebP 사본${missing.length ? ' - 없음: ' + missing.join(',') : ''}`);
  console.log(`\n${pass} passed`);
})();
