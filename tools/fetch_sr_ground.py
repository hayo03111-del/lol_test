#!/usr/bin/env python3
"""249차: 소환사의 협곡 원작 바닥 그림을 지형 텍스처로 만든다.

원작 파츠: CommunityDragon latest game/assets/maps/kitpieces/summoners_rift/textures/grnd_terrain_a.png ~ grnd_terrain_y.png
  (5×5 타일, a부터 가로로, 위 = LoL +z, 각 2048px). 이어 붙이면 협곡 전체 바닥 그림이 된다.
LoL 좌표 맞춤: 원작 이동 격자(AIPath.aimesh_ngrid)의 걸을 수 있는 칸과 그림 밝기의 상관이 가장 큰 자리를 찾았다(배율·위치 격자 탐색,
  상관 0.48). 결과: 그림 왼쪽 = x 340, 오른쪽 = x 14565, 아래 = z 210, 위 = z 14410(src/world/summoners_rift.js SR_GROUND_IMAGE_LOL).
출력: assets/maps/summoners_rift/sr_ground.webp(SIZE px), sr_ground_small.webp(미니맵, 512px)
사용법: python3 tools/fetch_sr_ground.py [SIZE=4096]
"""
import io, os, sys, urllib.request
from PIL import Image

BASE = 'https://raw.communitydragon.org/latest/game/assets/maps/kitpieces/summoners_rift/textures/grnd_terrain_%s.png'
OUT = 'assets/maps/summoners_rift'


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'lol-test-tools'})
    with urllib.request.urlopen(req, timeout=120) as r:
        return r.read()


def main():
    size = int(sys.argv[1]) if len(sys.argv) > 1 else 4096
    t = size // 5
    full = Image.new('RGB', (t * 5, t * 5))
    for i, l in enumerate('abcdefghijklmnopqrstuvwxy'):
        im = Image.open(io.BytesIO(get(BASE % l))).convert('RGB').resize((t, t), Image.LANCZOS)
        full.paste(im, ((i % 5) * t, (i // 5) * t))
        print('tile', l)
    os.makedirs(OUT, exist_ok=True)
    full.save(os.path.join(OUT, 'sr_ground.webp'), 'WEBP', quality=86, method=6)
    full.resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'sr_ground_small.webp'), 'WEBP', quality=85)
    for f in ('sr_ground.webp', 'sr_ground_small.webp'):
        print(f, os.path.getsize(os.path.join(OUT, f)))


if __name__ == '__main__':
    main()
