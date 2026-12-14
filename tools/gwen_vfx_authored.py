#!/usr/bin/env python3
"""161차: 그웬 이펙트 데이터 만들기 - CommunityDragon에 공개된 원작 정의를 그대로 쓴다(오른 127차와 같은 방식).

원작 정의(VfxSystemDefinitionData)·텍스처(skins/base/particles/*.png)는 공개돼 있고, 메시(.scb)는 공개되지 않았다
(벡스와 같다). 그래서 메시는 src/vfx/lol_vfx_meshes.js에 근사 모양(gwen_*)을 두고,
아래 PATCHES는 공식 스킬 영상(그웬 Q1/W1/E1/R1)과 비교해 크기 등을 맞춘 것만 적는다.

사용법: python3 tools/gwen_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/gwen_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/gwen/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/gwen/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys


def emitters(vfx, system):
    for k, s in vfx.items():
        if k.endswith('/' + system) or s.get('particleName') == system:
            for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
                yield e


def _scale_value(v, kx, ky):
    if not isinstance(v, dict):
        return
    if 'constantValue' in v:
        c = v['constantValue']
        v['constantValue'] = [c[0] * kx, c[1] * ky] + list(c[2:])
    dyn = v.get('dynamics')
    if dyn and dyn.get('values'):
        dyn['values'] = [[x[0] * kx, x[1] * ky] + list(x[2:]) for x in dyn['values']]


def _keep_quads(system):
    """W 안개(W_MistArea·W_Mist_MovingCast·W_MistArea_DecayVis)의 바닥 판은 줄이지 않는다(원작 크기 그대로).
    반으로 줄이면 바닥 빛·바닥 막(Floor_Bloom 425×1.5, Blend_FLoor 350×1.5 등 - 가장자리가 부드럽게 사라지는 텍스처)이
    그웬 둘레의 어두운 원판으로만 남아, 공식 W1 영상의 "안개 전체가 고르게 푸른 팔각 막"과 달랐다(GROUND=1 녹화로 비교)."""
    return 'Gwen_Base_W_Mist' in (system.get('particleName') or '')


def patch_ground_quads(vfx):
    """바닥 판(VfxPrimitiveArbitraryQuad): 이 엔진은 판의 반폭을 배율 그대로 그린다(전체 = 배율 × 2) - 오른 127차와 같은 보정.
    공식 영상(E1의 E 표식 고리 ≈ E 반경, W1의 고리 ≈ W 반경 475)과 비교해도 약 2배 컸다. 그웬 정의만 반으로 줄인다(벡스 154차와 같은 규칙).
    바닥에 까는 판(isGroundLayer)만 - 공중에 세운 판(Q 파동 LeadWave 등)까지 줄이면 Q 파동이 판정 폭(360)보다 훨씬 좁아졌다."""
    for s in vfx.values():
        if s.get('__type') != 'VfxSystemDefinitionData' or _keep_quads(s):
            continue
        hit = False
        for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
            if (e.get('primitive') or {}).get('__type') == 'VfxPrimitiveArbitraryQuad' and e.get('isGroundLayer'):
                _scale_value(e.get('birthScale0'), 0.5, 0.5)
                hit = True
        if hit:
            s['authoredPatch'] = 1


def patch_borrowed_meshes(vfx):
    """다른 챔피언의 메시(요네 W 휘두름·케인 Q 가시 등)를 빌려 쓰는 곳은 메시 이름 앞에 Gwen_Borrow_를 붙인다.
    근사 모양(lol_vfx_meshes.js)을 그웬 크기에 맞춰 만들었으므로, 같은 메시를 쓰는 요네 이펙트 모양이 바뀌지 않게 따로 둔다."""
    for s in vfx.values():
        for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
            prim = e.get('primitive') or {}
            mesh = prim.get('mMesh') or {}
            for key in ('mSimpleMeshName', 'mMeshName'):
                path = mesh.get(key)
                if not isinstance(path, str):
                    continue
                d, _, name = path.replace('\\', '/').rpartition('/')
                if name.lower().startswith(('gwen_', 'gwen_borrow_')):
                    continue
                mesh[key] = (d + '/' if d else '') + 'Gwen_Borrow_' + name


def patch_flat_quads(vfx):
    """눕힌 판(ArbitraryQuad, 돌림 X ±90° - isGroundLayer가 아니어도 바닥과 나란한 판)도 바닥 판과 같이 반으로 줄인다.
    공식 W1 영상의 안개 테두리는 반경 약 480인데, W 시작 고리(Indicator_Dark01·Bright02, 배율 512)가 그대로면 반경 약 1000으로
    화면 밖까지 번졌고, Q 마지막 가위질의 빛줄기(slash 300)도 공식 Q1 영상보다 2배 길었다."""
    for s in vfx.values():
        if s.get('__type') != 'VfxSystemDefinitionData' or _keep_quads(s):
            continue
        for e in (s.get('complexEmitterDefinitionData') or []) + (s.get('simpleEmitterDefinitionData') or []):
            if (e.get('primitive') or {}).get('__type') != 'VfxPrimitiveArbitraryQuad' or e.get('isGroundLayer'):
                continue
            r = (e.get('birthRotation0') or {}).get('constantValue')
            if r and abs(abs(r[0]) - 90) < 1:
                _scale_value(e.get('birthScale0'), 0.5, 0.5)
                s['authoredPatch'] = 1


def patch_r_missile_height(vfx):
    """R 바늘(R_Missile·R_Missile02): 바늘 메시·실 꼬리의 생성 위치가 y -170·-250이다. 원작은 이 위치를 입자 돌림(-90·90·0)과 함께
    돌려 바늘 앞뒤 방향 오프셋으로 쓰는 것으로 보이나(투사체 높이 위에서 땅속으로 들어가지 않는다), 이 엔진은 위치를 돌리지 않아
    바늘이 땅 밑 170에 그려져 거의 보이지 않았다. 공식 R1 영상의 바늘은 허리 높이로 날아가므로 y만 0으로 둔다(앞뒤 z 25는 그대로)."""
    for name in ('Gwen_Base_R_Missile', 'Gwen_Base_R_Missile02'):
        for e in emitters(vfx, name):
            pos = (e.get('EmitterPosition') or {}).get('constantValue')
            if pos and pos[1] <= -150:
                pos[1] = 0.0


PATCHES = [patch_ground_quads, patch_flat_quads, patch_borrowed_meshes, patch_r_missile_height]


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    for p in PATCHES:
        p(data['vfx'])
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'원작 정의 {sum(1 for v in data["vfx"].values() if v.get("__type") == "VfxSystemDefinitionData")}개 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
