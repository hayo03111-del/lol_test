// 256차: 에픽 몬스터(내셔 남작·협곡의 전령·공허 유충·공허 진드기·드래곤) 원작 이펙트 정의를 뽑는다.
// 원작 파츠
//   - skin0.bin.json(CommunityDragon): 스킨 정의·ResourceResolver(이펙트 이름 → 정의 경로)·__linked(연결 파일 목록)
//   - 연결 파일 *_Multi_Skins_*.bin: CommunityDragon에 없어 Riot 공식 패치 CDN의 Map11.wad.client에서 꺼내(tools/riot_cdn.js)
//     tools/ritobin.js로 푼다(이펙트 정의 VfxSystemDefinitionData가 여기에 있다).
//   - animations/skin0.bin.json(CommunityDragon): 동작 클립의 이펙트 이벤트
//   - 텍스처: 정의에 적힌 경로의 CommunityDragon .png → assets/lolvfx/<경로>
// 출력: assets/lolvfx/data/<id>_skin0.json (tools/extract_lol_vfx.py 형식: { vfx, animEvents })
// 사용법: NODE_USE_ENV_PROXY=1 node tools/fetch_epic_vfx.js <해시 폴더(CommunityDragon/Data hashes/lol)> <캐시 폴더> [몬스터,…]
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const cdn = require('./riot_cdn.js');
const { parseBin, loadHashes } = require('./ritobin.js');

const ALL_IDS = ['sru_baron', 'sru_riftherald', 'sru_horde', 'sru_horde_mini', 'sru_dragon_fire', 'sru_dragon_earth', 'sru_dragon_water', 'sru_dragon_air', 'sru_dragon_hextech', 'sru_dragon_chemtech', 'sru_dragon_elder',
  // 270차: 나머지 정글 몬스터·식물(동작 이벤트 이펙트용)
  'sru_blue', 'sru_red', 'sru_gromp', 'sru_murkwolf', 'sru_murkwolfmini', 'sru_razorbeak', 'sru_razorbeakmini', 'sru_krug', 'sru_krugmini', 'sru_krugminimini', 'sru_crab',
  'sru_plant_satchel', 'sru_plant_health', 'sru_plant_vision'];
// 세 번째 인자(쉼표 목록)로 일부만 뽑을 수 있다
const IDS = process.argv[4] ? process.argv[4].split(',') : ALL_IDS;
const CD = 'https://raw.communitydragon.org/latest/game/';
const ROOT = path.join(__dirname, '..');
const [hashDir, CACHE] = process.argv.slice(2);
if (!CACHE) { console.error('사용법: node tools/fetch_epic_vfx.js <해시 폴더> <캐시 폴더>'); process.exit(1); }
fs.mkdirSync(CACHE, { recursive: true });
async function cached(name, fn) { const f = path.join(CACHE, name); if (fs.existsSync(f)) return fs.readFileSync(f); const b = await fn(); fs.writeFileSync(f, b); return b; }

(async () => {
  const H = loadHashes(hashDir);
  const skins = {}, anims = {}, want = new Set();
  for (const id of IDS) {
    skins[id] = JSON.parse((await cached(id + '_skin0.bin.json', () => cdn.get(CD + `data/characters/${id}/skins/skin0.bin.json`))).toString('utf8'));
    try { anims[id] = JSON.parse((await cached(id + '_anim.bin.json', () => cdn.get(CD + `data/characters/${id}/animations/skin0.bin.json`))).toString('utf8')); } catch (e) { anims[id] = {}; }
    for (const l of skins[id].__linked || []) if (/_multi_skins_/i.test(l)) want.add(l.toLowerCase());
  }
  // 연결 파일을 WAD에서 한 번에 꺼낸다
  const missing = [...want].filter((p) => !fs.existsSync(path.join(CACHE, path.basename(p))));
  if (missing.length) {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((f) => f.path === 'DATA/FINAL/Maps/Shipping/Map11.wad.client');
    const out = await cdn.extractFromWad(man, wad, missing);
    for (const [k, v] of Object.entries(out)) fs.writeFileSync(path.join(CACHE, path.basename(k)), v);
    const lost = missing.filter((p) => !out[p]); if (lost.length) console.warn('WAD에 없는 연결 파일', lost);
  }
  const texs = new Set();
  for (const id of IDS) {
    const merged = { ...skins[id] };
    for (const l of skins[id].__linked || []) {
      const f = path.join(CACHE, path.basename(l.toLowerCase())); if (!/_multi_skins_/i.test(l) || !fs.existsSync(f)) continue;
      const j = parseBin(fs.readFileSync(f), H);
      for (const [k, v] of Object.entries(j)) if (k !== '__linked' && v && v.__type === 'VfxSystemDefinitionData' && /\/skin0\//i.test(k)) merged[k] = v;
    }
    const skinPath = path.join(CACHE, id + '_merged.json'), animPath = path.join(CACHE, id + '_anim.bin.json');
    if (!fs.existsSync(animPath)) fs.writeFileSync(animPath, '{}');
    fs.writeFileSync(skinPath, JSON.stringify(merged));
    const outPath = path.join(ROOT, 'assets/lolvfx/data', id + '_skin0.json');
    execFileSync('python3', ['-I', path.join(__dirname, 'extract_lol_vfx.py'), skinPath, animPath, outPath], { stdio: 'inherit' });
    const d = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    for (const t of JSON.stringify(d.vfx).match(/"[^"]+\.(?:tex|dds)"/gi) || []) texs.add(t.slice(1, -1));
  }
  let ok = 0, bad = 0;
  for (const t of [...texs].sort()) {
    const rel = t.replace(/\\/g, '/').toLowerCase().replace(/^\/+/, '').replace(/\.(tex|dds)$/, '.png');
    const dst = path.join(ROOT, 'assets/lolvfx', rel);
    if (fs.existsSync(dst)) { ok++; continue; }
    try { const b = await cdn.get(CD + rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.writeFileSync(dst, b); ok++; }
    catch (e) { bad++; console.warn('텍스처 없음', rel); }
  }
  console.log('텍스처', ok, '없음', bad);
})().catch((e) => { console.error(e); process.exit(1); });
