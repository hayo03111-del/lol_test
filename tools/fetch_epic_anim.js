#!/usr/bin/env node
// 264차: 드래곤(원소 6종·장로)·내셔 남작의 원작 뼈대 메시·뼈대·동작을 받는다.
// 원작 파츠:
//   - 캐릭터 정의: CommunityDragon latest data/characters/<몬스터>/skins/skin0.bin.json(skeleton·simpleSkin·initialSubmeshToHide)
//   - 동작 그래프: data/characters/<몬스터>/animations/skin0.bin.json(mClipDataMap·mTrackDataMap·mMaskDataMap·mBlendDataTable)
//   - .skn·.skl·.anm: CommunityDragon에는 .skl·.anm이 없어 Riot 공식 패치 CDN의 Map11.wad.client에서 꺼낸다(tools/riot_cdn.js).
// 출력: assets/jungle/anim/<몬스터>.json(동작 그래프에서 게임이 부르는 클립과 그 아래 클립만), 원작 파일 *.skn·*.skl·*.anm 그대로.
// 사용법: NODE_USE_ENV_PROXY=1 node tools/fetch_epic_anim.js <캐시 폴더>
//   (프록시를 거치는 환경에서는 NODE_USE_ENV_PROXY=1이 있어야 Node https가 프록시를 쓴다)
const fs = require('fs'), path = require('path');
const cdn = require('./riot_cdn.js');
const CD = 'https://raw.communitydragon.org/latest/game/';
const OUT = path.join(__dirname, '..', 'assets/jungle/anim');
const CACHE = process.argv[2];
if (!CACHE) { console.error('사용법: node tools/fetch_epic_anim.js <캐시 폴더>'); process.exit(1); }
fs.mkdirSync(CACHE, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });

// 게임이 부르는 클립 이름(원작 그래프 이름 그대로)
const DRAGON = ['Idle1', 'Run', 'Attack1', 'Spell1', 'Spell2', 'Landing', 'Death', 'Spawn'];
const KINDS = {
  sru_dragon_fire: DRAGON, sru_dragon_earth: DRAGON, sru_dragon_water: DRAGON, sru_dragon_air: DRAGON,
  sru_dragon_hextech: DRAGON, sru_dragon_chemtech: DRAGON, sru_dragon_elder: DRAGON,
  sru_baron: ['Idle1', 'Attack1', 'Attack1_Melee', 'Attack2', 'Spell2_Windup', 'Spell2', 'Spell3_Windup', 'Spell3', 'Spell5_Windup', 'Spell5',
    'Spell6_Windup', 'Spell6', 'Spell7', 'Spell8', 'Spell9', 'Death', 'Spawn'],
};
const fnv = (s) => { let h = 0x811c9dc5; for (const c of Buffer.from(s.toLowerCase(), 'utf8')) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h; };
const hex = (h) => '{' + h.toString(16).padStart(8, '0') + '}';
async function cached(name, fn) { const f = path.join(CACHE, name); if (fs.existsSync(f)) return fs.readFileSync(f); const b = await fn(); fs.writeFileSync(f, b); return b; }

(async () => {
  const plan = {}, wadWant = new Set();
  for (const [id, entries] of Object.entries(KINDS)) {
    const skin = JSON.parse((await cached(id + '_skin0.json', () => cdn.get(CD + `data/characters/${id}/skins/skin0.bin.json`))).toString('utf8'));
    const graphRoot = JSON.parse((await cached(id + '_anim.json', () => cdn.get(CD + `data/characters/${id}/animations/skin0.bin.json`))).toString('utf8'));
    const sp = Object.values(skin).find((v) => v && v.skinMeshProperties).skinMeshProperties;
    const g = Object.values(graphRoot)[0], C = g.mClipDataMap;
    const byHash = {}; for (const n of Object.keys(C)) byHash[n.startsWith('{') ? parseInt(n.slice(1, -1), 16) : fnv(n)] = n;
    const keep = new Set(), anms = new Set();
    const children = (c) => [...(c.mClipNameList || []), ...['mSelectorPairDataList', 'mConditionFloatPairDataList', 'mParametricPairDataList'].flatMap((k) => (c[k] || []).map((p) => p.mClipName))];
    const visit = (n) => { if (!C[n] || keep.has(n)) return; keep.add(n); const c = C[n]; if (c.mAnimationResourceData) anms.add(c.mAnimationResourceData.mAnimationFilePath.toLowerCase()); for (const x of children(c)) visit(x); };
    // 이름이 해시로만 남은 클립(예: Spell7 = {b8f641da})은 FNV1a(소문자)로 찾는다
    const alias = {};
    for (const e of entries) { const k = C[e] ? e : C[hex(fnv(e))] ? hex(fnv(e)) : null; if (!k) { console.warn(id, '그래프에 없는 클립', e); continue; } alias[e] = k; visit(k); }
    // 섞기 표(64비트 키 = 앞 클립 FNV1a << 32 | 뒤 클립): 남긴 클립 사이만. 전환 클립(TransitionClipBlendData)도 함께 남긴다.
    const blend = {};
    for (const [k, v] of Object.entries(g.mBlendDataTable || {})) {
      const K = BigInt(k), a = byHash[Number(K >> 32n)], b = byHash[Number(K & 0xffffffffn)];
      if (!a || !b || !keep.has(a) || !keep.has(b)) continue;
      if (v.__type === 'TimeBlendData') blend[a + '|' + b] = { time: v.mTime || 0 };
      else if (v.__type === 'TransitionClipBlendData' && C[v.mClipName]) { visit(v.mClipName); blend[a + '|' + b] = { clip: v.mClipName }; }
    }
    const clips = {};
    for (const n of keep) {
      const c = C[n], o = { type: c.__type.replace('ClipData', '') };
      if (c.mFlags != null) o.flags = c.mFlags;
      if (c.mTrackDataName) o.track = c.mTrackDataName;
      if (c.mMaskDataName) o.mask = c.mMaskDataName;
      if (c.mAnimationResourceData) o.anm = path.basename(c.mAnimationResourceData.mAnimationFilePath.toLowerCase());
      if (c.mClipNameList) o.list = c.mClipNameList;
      if (c.mSelectorPairDataList) o.pairs = c.mSelectorPairDataList.map((p) => [p.mClipName, p.mProbability || 0]);
      if (c.mConditionFloatPairDataList) o.pairs = c.mConditionFloatPairDataList.map((p) => [p.mClipName, p.mValue || 0, p.mHoldAnimationToHigher || 0]);
      if (c.mParametricPairDataList) o.pairs = c.mParametricPairDataList.map((p) => [p.mClipName, p.mValue || 0]);
      if (c.Updater) o.updater = c.Updater.__type.replace('ParametricUpdater', '');
      if (c.mChangeAnimationMidPlay) o.midPlay = true;
      clips[n] = o;
    }
    const tracks = {}; for (const [n, t] of Object.entries(g.mTrackDataMap || {})) tracks[n] = { priority: t.mPriority || 0, blendMode: t.mBlendMode || 0 };
    const masks = {}; for (const [n, m] of Object.entries(g.mMaskDataMap || {})) if (Object.values(clips).some((c) => c.mask === n)) masks[n] = (m.mWeightList || []).map((w) => Math.round(w * 1000) / 1000);
    plan[id] = { skn: sp.simpleSkin.toLowerCase(), skl: sp.skeleton.toLowerCase(), hide: (sp.initialSubmeshToHide || '').split(/\s+/).filter(Boolean), anms, out: { alias, clips, tracks, masks, blend } };
    for (const p of [plan[id].skn, plan[id].skl, ...anms]) wadWant.add(p);
  }
  // 같은 이름 다른 경로가 있으면 안 된다(파일 이름만으로 저장)
  const base = {}; for (const p of wadWant) { const b = path.basename(p); if (base[b] && base[b] !== p) throw new Error('이름 겹침 ' + p + ' ' + base[b]); base[b] = p; }
  const missing = [...wadWant].filter((p) => !fs.existsSync(path.join(CACHE, path.basename(p))));
  if (missing.length) {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((f) => f.path === 'DATA/FINAL/Maps/Shipping/Map11.wad.client');
    const got = await cdn.extractFromWad(man, wad, missing);
    for (const [k, v] of Object.entries(got)) fs.writeFileSync(path.join(CACHE, path.basename(k)), v);
    const lost = missing.filter((p) => !got[p]); if (lost.length) throw new Error('WAD에 없음 ' + lost.join(', '));
  }
  let bytes = 0;
  for (const p of wadWant) { const b = fs.readFileSync(path.join(CACHE, path.basename(p))); fs.writeFileSync(path.join(OUT, path.basename(p)), b); bytes += b.length; }
  for (const [id, P] of Object.entries(plan)) {
    const o = { skn: path.basename(P.skn), skl: path.basename(P.skl), hide: P.hide, ...P.out };
    fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(o));
    console.log(id, '클립', Object.keys(o.clips).length, '동작 파일', P.anms.size, '섞기', Object.keys(o.blend).length);
  }
  console.log('원작 파일', wadWant.size, '개,', (bytes / 1048576).toFixed(2), 'MB');
})().catch((e) => { console.error(e); process.exit(1); });
