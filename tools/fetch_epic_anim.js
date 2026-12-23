#!/usr/bin/env node
// 265차: 드래곤(원소 6종·장로)·내셔 남작의 원작 뼈대 메시·뼈대·동작을 받는다. 268차: 협곡의 전령·공허 유충·진드기, 프레임 구간·동작 이벤트.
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
  // 268차: 협곡의 전령·공허 유충·공허 진드기. SpinAttack = {19dac8a1}(FNV1a로 찾음)
  sru_riftherald: ['Idle1', 'Run', 'Attack1', 'Attack2', 'Attack3', 'SpinAttack', 'Dash_Windup', 'Dash', 'Dash_Hit', 'Eye_Open', 'Death', 'Spawn'],
  sru_horde: ['Idle1', 'Run', 'Attack1', 'Hatch', 'Death', 'Spawn'],
  sru_horde_mini: ['Idle1', 'Run', 'Attack1', 'Hatch', 'Death'],
};
// 268차: 동작 이벤트(원작 파티클·메시 숨기기)를 그대로 재생하는 몬스터
const EVENTS = new Set(['sru_riftherald', 'sru_horde', 'sru_horde_mini']);
const fnv = (s) => { let h = 0x811c9dc5; for (const c of Buffer.from(s.toLowerCase(), 'utf8')) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h; };
const hex = (h) => '{' + h.toString(16).padStart(8, '0') + '}';
async function cached(name, fn) { const f = path.join(CACHE, name); if (fs.existsSync(f)) return fs.readFileSync(f); const b = await fn(); fs.writeFileSync(f, b); return b; }

(async () => {
  const plan = {}, wadWant = new Set();
  for (const [id, entries] of Object.entries(KINDS)) {
    const skin = JSON.parse((await cached(id + '_skin0.json', () => cdn.get(CD + `data/characters/${id}/skins/skin0.bin.json`))).toString('utf8'));
    const graphRoot = JSON.parse((await cached(id + '_anim.json', () => cdn.get(CD + `data/characters/${id}/animations/skin0.bin.json`))).toString('utf8'));
    const sp = Object.values(skin).find((v) => v && v.skinMeshProperties).skinMeshProperties;
    // 이펙트 키(mEffectKey) → 원작 이펙트 정의 이름(ResourceResolver resourceMap의 마지막 경로 조각)
    const rr = Object.values(skin).find((v) => v && v.__type === 'ResourceResolver');
    const fxKey = {}; for (const [k, v] of Object.entries((rr && rr.resourceMap) || {})) fxKey[k] = v.split('/').pop();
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
      // 268차: 프레임 구간(startFrame·EndFrame)과 한 프레임 시간(mTickDuration)
      if (c.startFrame != null) o.start = c.startFrame;
      if (c.EndFrame != null) o.end = c.EndFrame;
      if (c.mTickDuration != null) o.tick = c.mTickDuration;
      if (EVENTS.has(id) && c.mEventDataMap) {
        const ev = [];
        for (const e of Object.values(c.mEventDataMap)) {
          if (!e || typeof e !== 'object') continue;
          if (e.__type === 'ParticleEventData') {
            // .troy(옛 파티클 형식) 이름만 있는 이벤트는 원작 정의가 공개 자료에 없어 기록만 한다(legacy)
            // 옛 .troy 이름도 확장자를 뗀 이름으로 같은 표(resourceMap)에서 찾는다
            const key = e.mEffectKey || (e.mEffectName ? path.basename(e.mEffectName).replace(/\.troy$/i, '') : null);
            const fx = key ? fxKey[key] || null : null;
            ev.push({ type: 'fx', frame: e.mStartFrame || 0, fx, legacy: e.mEffectName ? path.basename(e.mEffectName) : undefined,
              bones: (e.mParticleEventDataPairList || []).map((q) => q.mBoneName || null), detach: !!e.mIsDetachable, loop: !!e.mIsLoop, kill: !!e.mIsKillEvent });
          } else if (e.__type === 'SubmeshVisibilityEventData' || e.mHideSubmeshList) {
            ev.push({ type: 'hide', frame: e.mStartFrame || 0, subs: e.mHideSubmeshList || [], show: e.mShowSubmeshList || [] });
          }
        }
        if (ev.length) o.events = ev;
      }
      clips[n] = o;
    }
    const tracks = {}; for (const [n, t] of Object.entries(g.mTrackDataMap || {})) tracks[n] = { priority: t.mPriority || 0, blendMode: t.mBlendMode || 0 };
    const masks = {}; for (const [n, m] of Object.entries(g.mMaskDataMap || {})) if (Object.values(clips).some((c) => c.mask === n)) masks[n] = (m.mWeightList || []).map((w) => Math.round(w * 1000) / 1000);
    plan[id] = { skn: sp.simpleSkin.toLowerCase(), skl: sp.skeleton.toLowerCase(), hide: (sp.initialSubmeshToHide || '').split(/\s+/).filter(Boolean), anms, out: { alias, clips, tracks, masks, blend } };
    for (const p of [plan[id].skn, plan[id].skl, ...anms]) wadWant.add(p);
  }
  // 파일 이름만으로 저장한다. 268차: 이름이 같은데 경로가 다르면(진드기 sru_horde_idle1.anm ↔ 유충) 캐릭터 폴더 이름을 앞에 붙인다.
  const byBase = {}; for (const p of wadWant) (byBase[path.basename(p)] = byBase[path.basename(p)] || new Set()).add(p);
  const fname = (p) => { const b = path.basename(p); if (byBase[b].size < 2) return b; const m = /characters\/([^/]+)\//.exec(p); return (m ? m[1] : 'x') + '__' + b; };
  for (const P of Object.values(plan)) {
    const full = {}; for (const a of P.anms) full[path.basename(a)] = a;
    for (const c of Object.values(P.out.clips)) if (c.anm) c.anm = fname(full[c.anm]);
  }
  const missing = [...wadWant].filter((p) => !fs.existsSync(path.join(CACHE, fname(p))));
  if (missing.length) {
    const m = await cdn.latestGameManifestUrl(); console.log('게임 본편', m.version);
    const man = cdn.parseManifest(await cdn.get(m.url));
    const wad = man.files.find((f) => f.path === 'DATA/FINAL/Maps/Shipping/Map11.wad.client');
    const got = await cdn.extractFromWad(man, wad, missing);
    for (const [k, v] of Object.entries(got)) fs.writeFileSync(path.join(CACHE, fname(k)), v);
    const lost = missing.filter((p) => !got[p]); if (lost.length) throw new Error('WAD에 없음 ' + lost.join(', '));
  }
  let bytes = 0;
  for (const p of wadWant) { const b = fs.readFileSync(path.join(CACHE, fname(p))); fs.writeFileSync(path.join(OUT, fname(p)), b); bytes += b.length; }
  for (const [id, P] of Object.entries(plan)) {
    const o = { skn: fname(P.skn), skl: fname(P.skl), hide: P.hide, ...P.out };
    fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(o));
    console.log(id, '클립', Object.keys(o.clips).length, '동작 파일', P.anms.size, '섞기', Object.keys(o.blend).length);
  }
  console.log('원작 파일', wadWant.size, '개,', (bytes / 1048576).toFixed(2), 'MB');
})().catch((e) => { console.error(e); process.exit(1); });
