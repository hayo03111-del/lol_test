#!/usr/bin/env python3
"""269차: 게임 공용 군중 제어 표시 원작 정의를 뽑는다.
원작 공용 정의 묶음(CommunityDragon latest/game/shared.cdtb.bin.json)에 있는 기절 표시 Shared/Particles/LOC_Stun
(머리 위 보라 소용돌이 Swirl + 빛 Glow)을 손대지 않고 그대로 옮긴다.
사용법: python3 -I tools/extract_shared_cc_vfx.py shared.cdtb.bin.json assets/lolvfx/data/shared_cc.json
텍스처 경로 목록을 표준 출력에 낸다(.tex → 소문자 .png, latest/game/ 아래에서 받아 assets/lolvfx/<경로>에 둔다).
메시 ASSETS/Shared/Particles/RadialDiscWarped.scb는 공개되지 않아 src/vfx/lol_vfx_meshes.js에 근사 모양을 둔다.
"""
import json, re, sys

PICK = ['Shared/Particles/LOC_Stun']


def main(src, out):
    d = json.load(open(src, encoding='utf8'))
    vfx = {k: d[k] for k in PICK}
    json.dump({'vfx': vfx}, open(out, 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
    tex = sorted(set(t.lower() for t in re.findall(r'"(ASSETS/[^"]+?\.(?:tex|dds))"', json.dumps(vfx), re.I)))
    print('\n'.join(tex))


if __name__ == '__main__':
    if len(sys.argv) != 3:
        print(__doc__); sys.exit(1)
    main(*sys.argv[1:3])
