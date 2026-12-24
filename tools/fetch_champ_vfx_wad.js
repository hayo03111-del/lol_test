#!/usr/bin/env node
// 275차: 챔피언 원작 이펙트 정의 모으기. CommunityDragon skin0.bin.json에는 이펙트 정의 일부만 있고(아트록스 3개),
// 나머지는 __linked의 *_Multi_Skins_*.bin(CommunityDragon에 없음)에 있다. 그 파일을 Riot 공식 패치 CDN의
// DATA/FINAL/Champions/<챔피언>.wad.client에서 꺼내(tools/riot_cdn.js) tools/ritobin.js로 풀고, 스킨0 이펙트 정의(Characters/<챔피언>/Skins/Skin0/Particles/)를
// skin0.bin.json에 합쳐 <캐시>/<id>_skin0_merged.json으로 쓴다. 애니메이션 정의도 <캐시>/<id>_anim.json으로 받아 둔다.
// 사용법: NODE_USE_ENV_PROXY=1 node tools/fetch_champ_vfx_wad.js <챔피언 id> <해시 폴더(CommunityDragon hashes/lol)> <캐시 폴더>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const cdn = require('./riot_cdn.js');
const { parseBin, loadHashes } = require('./ritobin.js');
const CD = 'https://raw.communitydragon.org/latest/game/';
const [id, hashDir, CACHE] = process.argv.slice(2);
if (!CACHE) { console.error('사용법: node tools/fetch_champ_vfx_wad.js <챔피언 id> <해시 폴더> <캐시 폴더>'); process.exit(1); }
fs.mkdirSync(CACHE, { recursive: true });
async function cached(name, fn) { const f = path.join(CACHE, name); if (fs.existsSync(f)) return fs.readFileSync(f); const b = await fn(); fs.writeFileSync(f, b); return b; }
(async () => {
  const skin = JSON.parse((await cached(id + '_skin0.json', () => cdn.get(CD + `data/characters/${id}/skins/skin0.bin.json`))).toString('utf8'));
  await cached(id + '_anim.json', () => cdn.get(CD + `data/characters/${id}/animations/skin0.bin.json`));
  const want = (skin.__linked || []).filter((l) => /_multi_skins_/i.test(l)).map((l) => l.toLowerCase());
  const fname = (p) => id + '_' + crypto.createHash('md5').update(p).digest('hex').slice(0, 12) + '.bin'; // 원래 이름은 너무 길다
  const missing = want.filter((p) => !fs.existsSync(path.join(CACHE, fname(p))));
  if (missing.length) {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((f) => f.path.toLowerCase() === `data/final/champions/${id}.wad.client`);
    if (!wad) throw new Error('챔피언 WAD 없음 ' + id);
    const got = await cdn.extractFromWad(man, wad, missing);
    for (const [k, v] of Object.entries(got)) fs.writeFileSync(path.join(CACHE, fname(k)), v);
    const lost = missing.filter((p) => !got[p]); if (lost.length) console.warn('WAD에 없는 연결 파일', lost.length);
  }
  const H = loadHashes(hashDir);
  const prefix = new RegExp(`^Characters/${id}/Skins/Skin0/Particles/`, 'i');
  let added = 0;
  for (const p of want) {
    const f = path.join(CACHE, fname(p)); if (!fs.existsSync(f)) continue;
    for (const [k, v] of Object.entries(parseBin(fs.readFileSync(f), H))) {
      if (!v || v.__type !== 'VfxSystemDefinitionData' || !prefix.test(k) || skin[k]) continue;
      skin[k] = v; added++;
    }
  }
  const out = path.join(CACHE, id + '_skin0_merged.json');
  fs.writeFileSync(out, JSON.stringify(skin));
  const n = Object.values(skin).filter((v) => v && v.__type === 'VfxSystemDefinitionData').length;
  console.log(`원작 정의 ${n}개(연결 파일에서 ${added}개) → ${out}`);
})().catch((e) => { console.error(e); process.exit(1); });
