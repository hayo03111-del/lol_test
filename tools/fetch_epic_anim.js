#!/usr/bin/env node
// 265차: 드래곤(원소 6종·장로)·내셔 남작의 원작 뼈대 메시·뼈대·동작을 받는다. 268차: 협곡의 전령·공허 유충·진드기, 프레임 구간·동작 이벤트.
// 270차: 나머지 정글 몬스터(파수꾼·덩굴정령·두꺼비·늑대·칼날부리·돌거북·바위게)와 식물, 원작 평타 목록·서브메시 텍스처.
// 273차: 신속의 성소(Sru_CrabWard).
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
  // 270차: 나머지 정글 몬스터·식물. 평타 클립은 원작 캐릭터 정의(평타 주문 mAnimationName)에서 더 붙인다(attacks).
  sru_blue: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_red: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_gromp: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_murkwolf: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_murkwolfmini: ['Idle1', 'Run', 'Death', '{99fc01f8}', '{06891e07}'], // 이름이 해시로만 남은 등장 클립(원작 파일 sru_murkwolfmini_spawn_left·right.anm)
  sru_razorbeak: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_razorbeakmini: ['Idle1', 'Run', 'Death', 'Spawn2', 'Spawn3', 'Spawn4'],
  sru_krug: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_krugmini: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_krugminimini: ['Idle1', 'Run', 'Death', 'Spawn'],
  sru_crab: ['Idle1', 'Run', 'Crab_Spawn', 'Crab_Stun', 'Crab_Hide', 'Crab_Idle_toRun'],
  sru_plant_satchel: ['Idle1', 'Grow_Idle', 'Trigger', 'Death_Idle', 'Death'],
  sru_plant_health: ['Idle1', 'Grow_Idle', 'Trigger', 'Death_Idle', 'Death'],
  sru_plant_vision: ['Idle1', 'Grow_Idle', 'Trigger', 'Death_Idle', 'Death'],
  // 273차: 신속의 성소(원작 Sru_CrabWard - 바위게 메시·뼈대, 자기 동작 그래프). 등장 {57fa74ad}(sru_crab_ward_spawn.anm),
  //   대기 {6bc66d7e}(sru_crab_ward_idle.anm + 그림자 이벤트), 끝 Crab_Burrow(땅속으로 - 원작 Ward_DeSpawn 이벤트)
  sru_crabward: ['{57fa74ad}', '{6bc66d7e}', 'Crab_Burrow'],
};
// 273차: 스킨 정의에 이펙트 표(ResourceResolver)가 없는 캐릭터는 원작 대체 캐릭터(mFallbackCharacterName)의 표를 쓴다
const FX_RR = { sru_crabward: 'sru_crab' };
// 268차: 동작 이벤트(원작 파티클·메시 숨기기)를 그대로 재생하는 몬스터
const EVENTS = new Set(['sru_riftherald', 'sru_horde', 'sru_horde_mini', ...Object.keys(KINDS).filter((k) => !/^sru_(dragon_|baron)/.test(k))]);
// 270차: 원작 평타 목록(캐릭터 정의 basicAttack·extraAttacks의 확률, 평타 주문 <이름>BasicAttack·BasicAttack2…의 mAnimationName·castFrame)을 함께 적는 몬스터
const ATTACKS = new Set([...EVENTS].filter((k) => !/^sru_(riftherald|horde|plant_|crab)/.test(k)));
const fnv = (s) => { let h = 0x811c9dc5; for (const c of Buffer.from(s.toLowerCase(), 'utf8')) h = Math.imul(h ^ c, 0x01000193) >>> 0; return h; };
const hex = (h) => '{' + h.toString(16).padStart(8, '0') + '}';
async function cached(name, fn) { const f = path.join(CACHE, name); if (fs.existsSync(f)) return fs.readFileSync(f); const b = await fn(); fs.writeFileSync(f, b); return b; }

(async () => {
  const plan = {}, wadWant = new Set();
  for (let [id, entries] of Object.entries(KINDS)) {
    const skin = JSON.parse((await cached(id + '_skin0.json', () => cdn.get(CD + `data/characters/${id}/skins/skin0.bin.json`))).toString('utf8'));
    const graphRoot = JSON.parse((await cached(id + '_anim.json', () => cdn.get(CD + `data/characters/${id}/animations/skin0.bin.json`))).toString('utf8'));
    const sp = Object.values(skin).find((v) => v && v.skinMeshProperties).skinMeshProperties;
    // 270차: 평타 목록. 평타 슬롯 i(0 = basicAttack)는 주문 <캐릭터>BasicAttack, BasicAttack2, …(i+1) - mAnimationName이 없으면 Attack1.
    let attacks = null;
    if (ATTACKS.has(id)) {
      const ch = JSON.parse((await cached(id + '_char.json', () => cdn.get(CD + `data/characters/${id}/${id}.bin.json`))).toString('utf8'));
      const rec = Object.values(ch).find((v) => v && v.__type === 'CharacterRecord');
      const spells = {}; for (const v of Object.values(ch)) if (v && v.__type === 'SpellObject') spells[(v.mScriptName || '').toLowerCase()] = v.mSpell || {};
      const slots = [rec.basicAttack || {}, ...(rec.extraAttacks || [])];
      const prefix = Object.keys(spells).find((n) => /basicattack$/.test(n));
      attacks = slots.map((a, i) => { const sp2 = spells[prefix + (i ? i + 1 : '')] || {}; return { name: sp2.mAnimationName || 'Attack1', p: a.mAttackProbability != null ? a.mAttackProbability : 1, castFrame: sp2.castFrame || null }; });
      for (const a of attacks) if (!entries.includes(a.name)) entries = [...entries, a.name];
    }
    // 270차: 서브메시별 텍스처(materialOverride - 작은 두꺼비. 푸른 파수꾼 BlueBuff_Bird_Mat은 .skn에 그 서브메시가 없다)
    const mats = {}; for (const m of sp.materialOverride || []) if (m.submesh && m.texture) mats[m.submesh.toLowerCase()] = path.basename(m.texture.toLowerCase()).replace(/\.(tex|dds)$/, '');
    const tex = path.basename((sp.texture || '').toLowerCase()).replace(/\.(tex|dds)$/, '');
    // 이펙트 키(mEffectKey) → 원작 이펙트 정의 이름(ResourceResolver resourceMap의 마지막 경로 조각)
    let rr = Object.values(skin).find((v) => v && v.__type === 'ResourceResolver');
    if (!rr && FX_RR[id]) rr = Object.values(JSON.parse((await cached(FX_RR[id] + '_skin0.json', () => cdn.get(CD + `data/characters/${FX_RR[id]}/skins/skin0.bin.json`))).toString('utf8'))).find((v) => v && v.__type === 'ResourceResolver');
    const fxKey = {}; for (const [k, v] of Object.entries((rr && rr.resourceMap) || {})) fxKey[k] = v.split('/').pop();
    const g = Object.values(graphRoot)[0], C = g.mClipDataMap;
    const byHash = {}; for (const n of Object.keys(C)) byHash[n.startsWith('{') ? parseInt(n.slice(1, -1), 16) : fnv(n)] = n;
    const keep = new Set(), anms = new Set();
    const children = (c) => [...(c.mClipNameList || []), ...['mSelectorPairDataList', 'mConditionFloatPairDataList', 'mParametricPairDataList'].flatMap((k) => (c[k] || []).map((p) => p.mClipName))];
    const visit = (n) => { if (!C[n] || keep.has(n)) return; keep.add(n); const c = C[n]; if (c.mAnimationResourceData) anms.add(c.mAnimationResourceData.mAnimationFilePath.toLowerCase()); for (const x of children(c)) visit(x); };
    // 이름이 해시로만 남은 클립(예: Spell7 = {b8f641da})은 FNV1a(소문자)로 찾는다
    const alias = {};
    // 이름은 대소문자를 가리지 않는다(원작 주문의 mAnimationName 'attack1'·'Attack2_base' → 그래프 Attack1·Attack2_BASE)
    for (const e of entries) { const k = C[e] ? e : C[hex(fnv(e))] ? hex(fnv(e)) : byHash[fnv(e)] || null; if (!k) { console.warn(id, '그래프에 없는 클립', e); continue; } alias[e] = k; visit(k); }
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
    if (attacks) for (const a of attacks) a.clip = alias[a.name] ? a.name : null;
    const extra = {}; if (attacks) extra.attacks = attacks.filter((a) => a.clip).map((a) => ({ clip: a.clip, p: Math.round(a.p * 1000) / 1000, castFrame: a.castFrame }));
    if (Object.keys(mats).length) extra.mats = mats;
    if (tex) extra.tex = tex;
    plan[id] = { skn: sp.simpleSkin.toLowerCase(), skl: sp.skeleton.toLowerCase(), hide: (sp.initialSubmeshToHide || '').split(/[\s,]+/).filter(Boolean), anms, texs: [sp.texture, ...(sp.materialOverride || []).map((m) => m.texture)].filter(Boolean), out: { alias, clips, tracks, masks, blend, ...extra } };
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
  // 270차: 텍스처가 assets/jungle에 없으면 CommunityDragon .png를 받아 512px webp로(tools/fetch_sr_jungle.py와 같은 방식)
  for (const P of Object.values(plan)) for (const t of P.texs) {
    const n = path.basename(t.toLowerCase()).replace(/\.(tex|dds)$/, ''), dst = path.join(__dirname, '..', 'assets/jungle', n + '.webp');
    if (fs.existsSync(dst)) continue;
    const png = path.join(CACHE, n + '.png');
    if (!fs.existsSync(png)) fs.writeFileSync(png, await cdn.get(CD + t.toLowerCase().replace(/\.(tex|dds)$/, '.png')));
    require('child_process').execFileSync('python3', ['-I', '-c', 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1])\nim.thumbnail((512,512), Image.LANCZOS) if max(im.size)>512 else None\nim.save(sys.argv[2], "WEBP", quality=82)', png, dst]);
    console.log('텍스처', n);
  }
  for (const [id, P] of Object.entries(plan)) {
    const o = { skn: fname(P.skn), skl: fname(P.skl), hide: P.hide, ...P.out };
    fs.writeFileSync(path.join(OUT, id + '.json'), JSON.stringify(o));
    console.log(id, '클립', Object.keys(o.clips).length, '동작 파일', P.anms.size, '섞기', Object.keys(o.blend).length);
  }
  console.log('원작 파일', wadWant.size, '개,', (bytes / 1048576).toFixed(2), 'MB');
})().catch((e) => { console.error(e); process.exit(1); });
