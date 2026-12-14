"""170차: 노틸러스 W 보호막의 둥근 창(원작 common_viewport_shield_03.scb + 몸 텍스처) 대신 쓰는 손으로 만든 텍스처.
공식 W1 영상: 몸 둘레를 도는 놋쇠 테두리 둥근 창, 안은 청록으로 빛난다. 128² RGBA, 섞기 1(알파)로 그린다.
쓰기: python3 tools/nautilus_porthole_tex.py <out.png>
"""
import math
import sys

from PIL import Image

N = 128


def px(x, y):
    dx, dy = (x + 0.5) / N - 0.5, (y + 0.5) / N - 0.5
    r = math.hypot(dx, dy)
    a = math.atan2(dy, dx)
    if r > 0.49:
        return (0, 0, 0, 0)
    if r > 0.37:  # 놋쇠 테두리(바깥·안쪽 가장자리를 어둡게, 볼트 8개)
        t = (r - 0.37) / 0.12
        shade = 0.55 + 0.45 * math.sin(t * math.pi)
        bolt = (abs(((a / (2 * math.pi) * 8) % 1) - 0.5) < 0.09) and 0.41 < r < 0.45
        k = 1.25 if bolt else 1.0
        light = 0.85 + 0.15 * math.cos(a - 2.3)
        c = [0.78 * shade * k * light, 0.58 * shade * k * light, 0.28 * shade * k * light]
        edge = min(1.0, (0.49 - r) / 0.012)
        return tuple(int(min(1, v) * 255) for v in c) + (int(255 * edge),)
    t = r / 0.37  # 유리: 가운데는 옅고 가장자리로 갈수록 진한 청록
    c = [0.35 + 0.45 * (1 - t), 0.95 + 0.05 * (1 - t), 0.85 + 0.1 * (1 - t)]
    alpha = 0.7 + 0.25 * t
    return tuple(int(v * 255) for v in c) + (int(alpha * 255),)


def main(out):
    im = Image.new('RGBA', (N, N))
    im.putdata([px(x, y) for y in range(N) for x in range(N)])
    im.save(out)


if __name__ == '__main__':
    main(sys.argv[1])
