#!/usr/bin/env python3
"""177차: 세트 이펙트 데이터(assets/lolvfx/data/sett_skin0.json)를 만든다.

세트는 원작 이펙트 정의 40개가 공개돼 있어 그대로 쓴다(tools/extract_lol_vfx.py).
원작 메시(.scb 16개)는 공개되지 않아 근사 모양을 src/vfx/lol_vfx_meshes.js(177차 절)에 두었다.
이 엔진에서 그릴 수 없는 에미터만 뺀다(아래 DROP).

사용법: python3 -I tools/sett_vfx_authored.py skins_skin0.bin.json animations_skin0.bin.json assets/lolvfx/data/sett_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/sett/{skins,animations}/skin0.bin.json
"""
import json
import os
import subprocess
import sys

# 뺄 에미터: 이름 → 이유
DROP = {
    # R 구덩이 뚜껑(Sett_Base_R_Stencil_Cap.scb)은 스텐실 가림 전용 - 색 텍스처(color-hold)라 그리면 흰 덩어리가 된다.
    # dust2~4: 큰 연기 낱장(Sett_Base_Smoke_64x64)이 바닥에 잘린 네모 모서리로 보인다 - 원작은 소프트 파티클로 바닥 닿는 곳을 흐리는데 이 엔진엔 없다.
    'Sett_Base_R_AoE': {'vortex_cap2', 'vortex6', 'dust2', 'dust3', 'dust4'},  # vortex6: 배율 (310, 3, 3) - 원작 메시의 축을 몰라 근사 모양에선 가는 막대가 된다
    # E 흙먼지도 같은 이유(네모 모서리)로 뺀다 - 금빛 줄기·별 섬광은 남는다.
    'Sett_Base_E_cas_child': {'hitbox_LT', 'hitbox_LB', 'hitbox_LB1'},
    'Sett_Base_E_tar_child_dust': {'dust4', 'dust6', 'hitbox_RT4', 'hitbox_RT7'},
    'Sett_Base_W_Shared_Warning_Player': {'ground_stack_base6'},  # 178차: W 표시의 연기 낱장도 같은 이유(세트 위 네모 기둥)
    # E 양옆 줄기 중 180° 돌린 쪽 - 이 엔진은 자식 이펙트에 입자 회전(birthRotation0)을 넘기지 않아 반대쪽 줄기와 겹친다.
    # 대신 controller_casting.js가 E_cas를 반대 방향으로 한 번 더 낸다.
    'Sett_Base_E_cas': {'GroundLines', 'GroundLines2'},
}


def _attached_mult(e):
    # 몸에 덧칠하는 에미터(AttachedMesh) 중 둘째 텍스처(textureMult)로 범위를 좁히는 것은 이 엔진의 덧칠이 둘째 텍스처를 못 읽어
    # 몸 전체가 칠해진다(원작은 팔·주먹만 빛남) - 뺀다.
    return (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveAttachedMesh' and bool(e.get('textureMult'))


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for v in data['vfx'].values():
        if not isinstance(v, dict) or v.get('__type') != 'VfxSystemDefinitionData':
            continue
        names = DROP.get(v.get('particleName') or '', set())
        v['complexEmitterDefinitionData'] = [e for e in v.get('complexEmitterDefinitionData', []) if e.get('emitterName') not in names and not _attached_mult(e)]
    # 애니메이션 이벤트의 이름이 해시({4522be8b} 등)인 것은 리소스 표의 경로로 풀어 정의 이름으로 바꾼다(엔진은 해시 이름을 못 찾는다).
    rmap = {}
    for v in data['vfx'].values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            rmap.update(v.get('resourceMap') or {})
    for lst in (data.get('animEvents') or {}).values():
        for ev in lst:
            if isinstance(ev[0], str) and ev[0].startswith('{') and isinstance(rmap.get(ev[0]), str):
                ev[0] = rmap[ev[0]].split('/')[-1]
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
