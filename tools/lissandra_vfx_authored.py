#!/usr/bin/env python3
"""183차: 리산드라 이펙트 데이터(assets/lolvfx/data/lissandra_skin0.json)를 만든다.

리산드라는 원작 이펙트 정의 36개가 공개돼 있어 그대로 쓴다(tools/extract_lol_vfx.py).
원작 메시: .skn 셋(E 손·R 얼음 첨탑·R 바닥 조각)은 CommunityDragon OBJ로 공개돼 src/vfx/lol_vfx_mesh_data.js에 넣었고,
.scb는 공개되지 않아 근사 모양을 src/vfx/lol_vfx_meshes.js(183차 절)에 두었다. 이 엔진에서 그릴 수 없는 에미터만 뺀다(아래 DROP).

사용법: python3 -I tools/lissandra_vfx_authored.py skins_skin0.bin.json animations_skin0.bin.json assets/lolvfx/data/lissandra_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/lissandra/{skins,animations}/skin0.bin.json
"""
import json
import os
import subprocess
import sys

# 뺄 에미터: 이름 → 이유
DROP = {
    # Q 창 둘레 음속 껍질(common_FioraShield.scb): 원작 메시 모양을 알 수 없고(배율 (3, 35, 3)) 어두운 회색 더하기라 거의 보이지 않는다.
    'Lissandra_Base_Q_mis': {'sonic_mesh'},
    # 자신 R 얼음 물결(praxis): 같은 메시를 W(배율 7 → 반지름 450)와 함께 쓰는데 여기 배율은 68 × 최대 4라 근사 모양으로는 화면 몇 배 크기가 된다.
    'Lissandra_Base_R_iceblock': {'praxis'},
    'Lissandra_Base_R_iceblock_Lulu': {'praxis'},
    # 죽을 때 몸이 얼음으로 부서지는 메시(LissandraDeath.skn): 뼈 애니메이션(.anm)으로 움직이는데 이 엔진은 뼈 애니메이션을 못 돌려
    # 묶인 자세의 조각상이 그대로 서 있게 된다. 먼지·그림자만 남긴다.
    'Lissandra_Base_death': {'animated_mesh'},
}
# 통째로 뺄 정의: 이름 → 이유
DROP_SYSTEMS = {
}


def _attached_mult(e):
    # 몸에 덧칠하는 에미터(AttachedMesh) 중 둘째 텍스처(textureMult)로 범위를 좁히는 것은 이 엔진의 덧칠이 둘째 텍스처를 못 읽어
    # 몸 전체가 칠해진다 - 뺀다.
    return (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveAttachedMesh' and bool(e.get('textureMult'))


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
    # R 얼음 테두리(R_ring_green): 원작 게임은 팀 색을 실행 중에 바꿔 그린다(공식 영상에선 파란 띠). 초록 색 텍스처를 파랗게 바꾼
    # color-team_ring_blue.png(이 저장소에서 만든 근사)를 쓴다.
    for v in data['vfx'].values():
        if isinstance(v, dict) and (v.get('particleName') or '') == 'Lissandra_Base_R_ring_green':
            for e in v.get('complexEmitterDefinitionData', []):
                if e.get('particleColorTexture'):
                    e['particleColorTexture'] = e['particleColorTexture'].replace('color-team_ring_green', 'color-team_ring_blue')
    rmap = {}
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            rmap.update(v.get('resourceMap') or {})
    for lst in (data.get('animEvents') or {}).values():
        for ev in lst:
            if isinstance(ev[0], str) and ev[0].startswith('{') and isinstance(rmap.get(ev[0]), str):
                ev[0] = rmap[ev[0]].split('/')[-1]
    # 정의가 없는 애니메이션 이벤트(Q_Swipe·R_Hand_Glow·R_Hand_Cas - 원작 데이터에 정의가 공개되지 않았다)는 뺀다
    names = {v.get('particleName') for v in data['vfx'].values() if isinstance(v, dict)} | set(data['vfx'].keys())
    data['animEvents'] = {k: [ev for ev in lst if ev[0] in names or rmap.get(ev[0]) in names] for k, lst in (data.get('animEvents') or {}).items()}
    data['animEvents'] = {k: lst for k, lst in data['animEvents'].items() if lst}
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
