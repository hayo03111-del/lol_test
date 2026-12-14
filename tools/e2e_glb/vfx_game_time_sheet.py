#!/usr/bin/env python3
"""161차: 녹화(gwen_vfx_video.js 등)에서 게임 시각으로 같은 간격의 프레임 16장을 뽑아 4x4 타일로 묶는다.
소프트웨어 렌더링 녹화는 느린 화면이라(게임 시계가 실제보다 느리다) 녹화 시각으로 자르면 공식 영상과 빠르기가 맞지 않는다.
사용법: python3 tools/e2e_glb/vfx_game_time_sheet.py <녹화 폴더> <영상 이름> <스킬> <게임 초 길이> [시작 전 여유 초]
결과: <녹화 폴더>/gsheet_<스킬>.png (공식 영상 타일과 같은 352x240 칸)
"""
import bisect
import json
import os
import subprocess
import sys


def main(d, video, sk, dur, pre=0.0):
    tm = json.load(open(os.path.join(d, 'timemap.json')))
    g0 = json.load(open(os.path.join(d, 'games.json')))[sk]
    gs = [g for _, g in tm]
    frames = []
    for i in range(16):
        g = g0 - pre + dur * i / 16
        j = min(max(1, bisect.bisect_left(gs, g)), len(tm) - 1)
        (r0, a), (r1, b) = tm[j - 1], tm[j]
        r = r0 + (r1 - r0) * ((g - a) / (b - a) if b > a else 0)
        out = os.path.join(d, '_f%02d.png' % i)
        subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(d, video), '-ss', '%.3f' % r, '-frames:v', '1', '-vf', 'scale=352:240', out], check=True)
        frames.append(out)
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-i', os.path.join(d, '_f%02d.png'), '-vf', 'tile=4x4', '-frames:v', '1', os.path.join(d, 'gsheet_%s.png' % sk)], check=True)
    for f in frames:
        os.remove(f)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4]), float(sys.argv[5]) if len(sys.argv) > 5 else 0.0)
