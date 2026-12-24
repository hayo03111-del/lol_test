#!/usr/bin/env python3
"""275차: 아트록스 이펙트 데이터(assets/lolvfx/data/aatrox_skin0.json) - 원작 정의 56개 그대로.

120차에는 원작 정의가 3개만 공개돼(CommunityDragon skin0.bin) 나머지를 공식 영상을 보고 손으로 썼다(tools/aatrox_vfx_authored.py, 지웠다).
나머지 53개는 skin0.bin의 __linked 연결 파일(*_Multi_Skins_*.bin)에 있었다. tools/fetch_champ_vfx_wad.js가 Riot 게임 파일
Champions/Aatrox.wad.client에서 꺼내 skin0.bin.json에 합친다. 이 도구는 그것을 tools/extract_lol_vfx.py로 줄이고 텍스처를 받는다.
  - 이 엔진에서 그릴 수 없는 에미터만 뺀다: 몸에 덧칠하는 메시 중 둘째 텍스처(textureMult)로 범위를 좁히는 것(다이애나·리산드라와 같다).
  - .scb 메시는 공개되지 않아 근사 모양을 src/vfx/lol_vfx_meshes.js(275차 절)에 두었다.

사용법:
  NODE_USE_ENV_PROXY=1 node tools/fetch_champ_vfx_wad.js aatrox <해시 폴더> <캐시>
  python3 -I tools/aatrox_vfx_original.py <캐시>/aatrox_skin0_merged.json <캐시>/aatrox_anim.json assets/lolvfx/data/aatrox_skin0.json
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CD = 'https://raw.communitydragon.org/latest/game/'


def _attached_mult(e):
    return (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveAttachedMesh' and bool(e.get('textureMult'))


# 원작 애니메이션 bin에서 이름이 해시로만 남은 클립({xxxxxxxx}) - .anm 파일 이름으로 이 게임 GLB의 클립과 맞춘다
HASHED_CLIPS = {'aatrox_ult_q1': 'Q1_Ult', 'aatrox_ult_q2': 'Q2_Ult', 'aatrox_ult_q3': 'Q3_Ult', 'aatrox_ground_q2': 'aatrox_ground_q2'}


def hashed_events(anim):
    out = {}
    for v in anim.values():
        cm = v.get('mClipDataMap') if isinstance(v, dict) else None
        for k, c in (cm or {}).items():
            if not k.startswith('{') or not isinstance(c, dict):
                continue
            f = ((c.get('mAnimationResourceData') or {}).get('mAnimationFilePath') or '').split('/')[-1].lower().replace('.anm', '')
            if f not in HASHED_CLIPS:
                continue
            for e in (c.get('mEventDataMap') or {}).values():
                if isinstance(e, dict) and e.get('__type') == 'ParticleEventData':
                    pairs = e.get('mParticleEventDataPairList') or [{}]
                    out.setdefault(HASHED_CLIPS[f], []).append([e.get('mEffectKey') or e.get('mEffectName'), e.get('mStartFrame') or 0, (pairs[0] or {}).get('mBoneName')])
    return out


def fetch(url, dst):
    if os.path.exists(dst):
        return True
    req = urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'})
    try:
        b = urllib.request.urlopen(req, timeout=60).read()
    except Exception as err:  # noqa: BLE001
        print('없음', url, err)
        return False
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    open(dst, 'wb').write(b)
    return True


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData':
            v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if not _attached_mult(e)]
    data.setdefault('animEvents', {}).update(hashed_events(json.load(open(anim_path, encoding='utf8'))))
    rmap = {}
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            rmap.update(v.get('resourceMap') or {})
    for lst in (data.get('animEvents') or {}).values():
        for ev in lst:
            if isinstance(ev[0], str) and isinstance(rmap.get(ev[0]), str):
                ev[0] = rmap[ev[0]].split('/')[-1]
    names = {v.get('particleName') for v in data['vfx'].values() if isinstance(v, dict)}
    data['animEvents'] = {k: [ev for ev in lst if ev[0] in names] for k, lst in (data.get('animEvents') or {}).items()}
    data['animEvents'] = {k: lst for k, lst in data['animEvents'].items() if lst}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    texs = sorted(set(re.findall(r'"([^"]+\.(?:tex|dds))"', json.dumps(data['vfx']), re.I)))
    ok = bad = 0
    for t in texs:
        rel = re.sub(r'\.(tex|dds)$', '.png', t.replace('\\', '/').lower().lstrip('/'))
        if fetch(CD + rel, os.path.join(ROOT, 'assets', 'lolvfx', rel)):
            ok += 1
        else:
            bad += 1
    print(f'정의 {n}개 → {out_path}, 텍스처 {ok}장(없음 {bad})')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
