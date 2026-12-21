#!/usr/bin/env python3
"""261차: 다이애나 이펙트 데이터(assets/lolvfx/data/diana_skin0.json)를 만들고 텍스처를 받는다.

다이애나는 원작 이펙트 정의 32개가 공개돼 있어 그대로 쓴다(tools/extract_lol_vfx.py, 리산드라 183차와 같은 방식).
  - 원작 메시: Diana_Base_R_Cas_Mesh.skn은 CommunityDragon OBJ로 공개돼 src/vfx/lol_vfx_mesh_data.js에 넣었다(tools/obj_to_lol_mesh.py).
  - .scb는 공개되지 않아 근사 모양을 src/vfx/lol_vfx_meshes.js(261차 절)에 두었다. 크기는 원작 정의의 birthScale0과 스킬 수치로 정했다.
  - 이 엔진에서 그릴 수 없는 에미터만 뺀다(아래 DROP).
  - 정의 이름은 옛 스킬 순서를 따른다: 지금 E(월광 쇄도)가 R_Dash_Start·R_Tar·R_Teleport_Success·R_End를,
    지금 R(달빛 낙하)이 E_Precas·E_Cas·E_Tar(끌어당김)와 R_Cas·R_Indicator_Red·R_explosion(달빛)을 쓴다
    (게임 데이터 DianaR의 적중 이펙트가 Diana_E_hit_tar_01이고, 애니메이션 이벤트에서 Spell3(R 동작)이 E_MeshOverlay를 낸다).

사용법: python3 -I tools/diana_vfx_authored.py skins_skin0.bin.json animations_skin0.bin.json assets/lolvfx/data/diana_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/diana/{skins,animations}/skin0.bin.json
  텍스처는 정의에 적힌 경로를 소문자 .png로 바꿔 같은 사이트(latest/game/)에서 받아 assets/lolvfx/ 아래에 둔다(이미 있으면 건너뛴다).
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
CD = 'https://raw.communitydragon.org/latest/game/'

# 뺄 에미터: 정의 이름 → 에미터 이름들
DROP = {
    # 칼날 빛 메시(Diana_Base_Sword_Glow_Mesh.scb): 칼날 모양을 알 수 없고 붙는 뼈 정보도 없다(정의에 이미터 위치가 없다). 칼끝 빛(RayFront)만 남긴다.
    'Diana_Base_P_Buf': {'Glow3', 'Glow4'},
}
# 통째로 뺄 정의: 이름 → 이유
DROP_SYSTEMS = {
    # 죽을 때 몸 메시(R_Cas_Mesh.skn + Diana_Base_Death.anm): 뼈 애니메이션으로 움직이는데 이 엔진은 돌리지 못해 묶인 자세 조각상이 선다.
    'Diana_Base_Death_Mesh',
}


def _attached_mult(e):
    # 몸에 덧칠하는 에미터 중 둘째 텍스처(textureMult)로 범위를 좁히는 것은 이 엔진이 둘째 텍스처를 못 읽어 몸 전체가 칠해진다 - 뺀다(리산드라와 같다).
    return (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveAttachedMesh' and bool(e.get('textureMult'))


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
    for k in [k for k, v in data['vfx'].items() if isinstance(v, dict) and (v.get('particleName') or '') in DROP_SYSTEMS]:
        del data['vfx'][k]
    for v in data['vfx'].values():
        if not isinstance(v, dict) or v.get('__type') != 'VfxSystemDefinitionData':
            continue
        names = DROP.get(v.get('particleName') or '', set())
        v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if e.get('emitterName') not in names and not _attached_mult(e)]
    # R 달 표시의 아군 쪽: 원작은 적에게 Indicator_Red(붉은 범위 고리 + 하늘의 달·빛줄기)를 보인다. 아군(다이애나 쪽) 정의는 공개되지 않았는데
    # 공식 R 영상(다이애나 쪽 화면)에는 붉은 고리 없이 달·빛줄기만 보인다 - 같은 정의에서 고리 에미터만 뺀 사본을 만든다("authored": 1).
    red = next((k for k, v in data['vfx'].items() if isinstance(v, dict) and v.get('particleName') == 'Diana_Base_R_Indicator_Red'), None)
    if red:
        ally = json.loads(json.dumps(data['vfx'][red]))
        ally['particleName'] = 'Diana_Base_R_Indicator_Ally'
        ally['particlePath'] = ally.get('particlePath', red).replace('Indicator_Red', 'Indicator_Ally')
        ally['complexEmitterDefinitionData'] = [e for e in ally.get('complexEmitterDefinitionData', []) if e.get('emitterName') != 'TeamCircle-Red']
        ally['authored'] = 1
        data['vfx'][red.replace('Indicator_Red', 'Indicator_Ally')] = ally
    rmap = {}
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            rmap.update(v.get('resourceMap') or {})
    for lst in (data.get('animEvents') or {}).values():
        for ev in lst:
            if isinstance(ev[0], str) and isinstance(rmap.get(ev[0]), str):
                ev[0] = rmap[ev[0]].split('/')[-1]
    # 정의가 공개되지 않은 이벤트(Q_Swipe_01·E_MeshOverlay·Recall_*·Death_Mesh)는 뺀다
    names = {v.get('particleName') for v in data['vfx'].values() if isinstance(v, dict)}
    data['animEvents'] = {k: [ev for ev in lst if ev[0] in names] for k, lst in (data.get('animEvents') or {}).items()}
    data['animEvents'] = {k: lst for k, lst in data['animEvents'].items() if lst}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    # 텍스처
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
