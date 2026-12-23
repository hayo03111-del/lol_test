"""264차: 블리츠크랭크 Q에 끌려온 대상 머리 위 보라 소용돌이(공식 Q1 영상 0.4~0.9초) 대신 쓰는 손으로 만든 텍스처.
원작 텍스처는 여러 스킨 공용 자료에 있어 공개되지 않았다. 흰 소용돌이(2.5바퀴, 바깥으로 갈수록 굵고 진하다)를 알파에 그리고,
색은 이펙트 정의(birthColor)가 입힌다. 128² RGBA, 섞기 1(알파)로 그린다.
쓰기: python3 tools/blitzcrank_spiral_tex.py <out.png>
"""
import math
import sys

from PIL import Image

N = 128
TURNS = 2.5
R_MAX = 0.47


def px(x, y):
    dx, dy = (x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5
    r = math.hypot(dx, dy)
    if r > R_MAX + 0.03:
        return (255, 255, 255, 0)
    a = (math.atan2(dy, dx) / (2 * math.pi)) % 1.0
    # 아르키메데스 나선 r = R_MAX * (k + a) / TURNS 에서 가장 가까운 줄까지의 거리
    pitch = R_MAX / TURNS
    best = 1.0
    for k in range(int(TURNS) + 2):
        rr = pitch * (k + a)
        if rr > R_MAX + 1e-6:
            continue
        best = min(best, abs(r - rr))
    t = min(1.0, r / R_MAX)
    # 266차: 공식 Q1 영상의 소용돌이는 줄이 굵고, 가운데는 밝은 연보라·가장자리는 짙은 보라 두 겹이다.
    #   색(RGB)은 줄 가운데 흰색 → 가장자리 어두운 회색으로 두어, 이펙트 정의가 입힌 색이 가운데는 밝게·테두리는 짙게 된다.
    half = 0.022 + 0.026 * t  # 바깥으로 갈수록 굵게
    if best > half + 0.008:
        return (255, 255, 255, 0)
    edge = max(0.0, min(1.0, (half + 0.008 - best) / 0.008))
    core = max(0.0, 1.0 - best / half)  # 줄 가운데 1 → 가장자리 0
    v = int(255 * (0.3 + 0.7 * min(1.0, core * 1.6)))
    alpha = edge * (0.55 + 0.45 * t)
    return (v, v, v, int(255 * alpha))


def main(out):
    im = Image.new('RGBA', (N, N))
    im.putdata([px(x, y) for y in range(N) for x in range(N)])
    im.save(out)
    print(out)


if __name__ == '__main__':
    if len(sys.argv) != 2:
        print(__doc__)
        sys.exit(1)
    main(sys.argv[1])
