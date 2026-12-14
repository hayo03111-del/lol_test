#!/usr/bin/env python3
"""172차: 애쉬 이펙트 데이터 만들기 - 원작 정의를 손으로 다시 쓴다(163차 아리와 같은 방식).

애쉬도 이펙트 정의(VfxSystemDefinitionData)가 CommunityDragon에 공개되지 않았다(skin0.bin에서 정의 0개).
공개된 것은 다음뿐이다:
  - 원작 텍스처 50장(assets/characters/ashe/skins/base/particles/*.png) - 이 중 쓰는 것만 저장소에 넣는다
  - 이펙트 이름표(skin0.bin의 mResourceResolver - Ashe_BA_mis → Ashe_Base_BA_mis 등)
  - 애니메이션 이벤트(animations/skin0.bin - Spell1(Q 다발 공격)의 Ashe_Q_Buf_attack)
그래서 이름·텍스처·애니메이션 이벤트는 원작 그대로 쓰고, 에미터(크기·색·시간·움직임)는 공식 스킬 영상
(ability_0022_P1·Q1·W1·E1·R1)을 보고 손으로 만든다. 같은 엔진(src/vfx/lol_vfx_engine.js)이 그린다.

사용법: python3 tools/ashe_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/ashe_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/ashe/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/ashe/animations/skin0.bin.json
쓰는 텍스처 목록만 보려면: python3 tools/ashe_vfx_authored.py --textures
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402  같은 형식 도우미(F·V3·C3·COL·fade·flash·em)

ez.TEX = 'ASSETS/Characters/Ashe/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash

# 공식 영상에서 본 색(애쉬는 얼음 - 흰빛이 도는 하늘색과 짙은 파랑)
ICE = [0.55, 0.85, 1.0]
ICE_W = [0.85, 0.95, 1.0]
BLUE = [0.3, 0.6, 1.0]
DEEP = [0.18, 0.4, 1.0]
WHITE = [1.0, 1.0, 1.0]
FROST = [0.8, 0.9, 1.0]       # 둔화된 대상의 서리 안개(섞기 1)

USED = set()


def em(name, texture, **k):
    """ez.em + 애쉬 전용 값(flipbook frames=(가로, 세로, 장수, 초당), start=칸 번호). 쓴 텍스처를 모은다."""
    USED.add(texture)
    e = ez.em(name, texture, **k)
    if 'frames' in k:
        c, r, n, fps = k['frames']
        e['texDiv'] = [float(c), float(r)]
        e['numFrames'] = int(n)
        e['frameRate'] = float(fps)
        if k.get('rand_frame'):
            e['isRandomStartFrame'] = 1
    if 'start' in k:
        e['startFrame'] = int(k['start'])
    return e


def hold(rgb, a=1.0):
    return COL([(0, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Ashe/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.45, texture='Ashe_Base_BA_Ashe_Teal_Sparkle', up=0.0, sphere=10, pos=None):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=sphere,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if pos:
        k['pos'] = pos
    return em(name, texture, **k)


def shards(name, n, speed, size, life=0.5, pos=None, a=1.0):
    """얼음 조각(원작 Q_Flying_Shards 4×4 - 칸을 고르게 섞는다). 튀었다가 떨어진다."""
    return em(name, 'Ashe_Base_Q_Flying_Shards', rate=n, life=life, life_rnd=[0.6, 1.1], size=[size] * 3, size_rnd=[[0.5, 1.2], None, None], sphere=12,
              pos=pos or [0, 60, 0], vel=[speed, speed * 0.5, 0], vel_rnd=[[0.4, 1.0], [0.2, 1.0], None], accel=[0, -700, 0], spin=[0, 0, 0],
              frames=(4, 4, 16, 0), rand_frame=True, color=fade(ICE_W, a, 0.05, 0.5))


def trail(name, texture, rgb, size, cutoff, life=0.22, a=0.9, rate=60):
    """카메라를 보는 꼬리(탄을 따라 남는 띠)."""
    return em(name, texture, single=False, rate=rate, life=life, size=[size] * 3, prim='ctrail', cutoff=cutoff, tile=cutoff, linger=life,
              color=COL([(0, rgb + [a]), (1, rgb + [0])]))


def arrow(name, hw, length, rgb=WHITE, a=1.0, pos=None):  # pos: 판 가운데(진행 방향 +Z)
    """화살 한 대(원작 AA_ArrowText의 왼쪽 반 - 긴 얼음 화살). 진행 방향으로 눕힌 판."""
    k = dict(prim='quad', life=5, size=[hw, length, hw], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.03,
             frames=(2, 1, 1, 0), start=0, color=hold(rgb, a))
    if pos:
        k['pos'] = pos
    return em(name, 'Ashe_Base_AA_ArrowText', **k)


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타·패시브(서리 화살) ----------
    # 탄: 공식 P1 영상 - 가는 얼음 화살과 흰 서리 꼬리
    add('Ashe_Base_BA_mis', [
        arrow('Arrow', 13, 62),
        em('Glow', 'Ashe_Base_BA_Glow', life=5, size=[34] * 3, bind=1, linger=0.03, color=hold(ICE, 0.8)),
        trail('Mist', 'Ashe_Base_BA_Mist_Trail', ICE_W, 18, 230, life=0.25, a=1.0),
    ])
    add('Ashe_Base_BA_tar', [
        em('Flash', 'Ashe_Base_BA_Glow', life=0.25, size=[70] * 3, color=flash(ICE_W)),
        em('Star', 'Ashe_Base_BA_Ashe_Teal_Sparkle', life=0.25, size=[60] * 3, color=flash(WHITE)),
        shards('Shards', 5, 220, 9),
    ])
    add('Ashe_Base_BA_Crit_tar', [
        em('Flash', 'Ashe_Base_BA_Glow', life=0.3, size=[110] * 3, color=flash(ICE_W)),
        em('Star', 'Flare-Rainbow_LightBlue', life=0.3, size=[110] * 3, color=flash(WHITE)),
        em('Frost', 'Common_Frost_Cloud_01', life=0.45, size=[70] * 3, scale=[(0, [0.5] * 3), (1, [1.4] * 3)], color=flash(ICE, 0.8)),
        shards('Shards', 10, 300, 11),
    ])
    # 둔화된 대상(서리 화살): 공식 P1 영상 - 몸 둘레에 흰 서리 안개가 피어오르고 발밑이 얼어붙는다
    add('Ashe_Base_freeze', [
        em('Mist', 'Ashe_Base_E_WispySmoke01', single=False, rate=12, life=0.7, life_rnd=[0.7, 1.1], size=[44] * 3, size_rnd=[[0.7, 1.2], None, None],
           cyl=[35, 90], pos=[0, 30, 0], vel=[0, 50, 0], frames=(2, 2, 4, 0), rand_frame=True, scale=[(0, [0.6] * 3), (1, [1.2] * 3)],
           color=fade(ICE_W, 0.85, 0.15, 0.5)),
        em('Ground', 'Common_Frost_Cloud_01', prim='quad', life=-1, size=[60] * 3, rot=[90, 0, 0], ground=True, bind=1, linger=0.3, color=hold(ICE_W, 0.5)),
        em('Sparkle', 'Ashe_Freljord_Sparkle', single=False, rate=4, life=0.5, size=[18] * 3, cyl=[40, 120], pos=[0, 20, 0], color=fade(WHITE, 0.9, 0.2, 0.5)),
    ])

    # ---------- Q 궁사의 집중 ----------
    # 집중 4중첩(쓸 수 있음): 활에 파란 불꽃이 인다(공식 Q1 영상 - 활 끝이 빛난다)
    add('Ashe_Base_Q_ready', [
        em('Glow', 'Ashe_Base_Q_Flare', life=-1, size=[45] * 3, bind=1, linger=0.1, color=hold(BLUE, 0.7)),
        em('Sparks', 'Ashe_Base_Q_Ready_BrightSparks', single=False, rate=10, life=0.4, size=[8] * 3, sphere=30, vel=[0, 70, 0], color=fade(ICE_W, 1, 0.1, 0.5)),
    ])
    # 발동: 몸 둘레로 얼음 조각·빛이 퍼진다(공식 Q1 영상 6.6초)
    add('Ashe_Base_Q_buf', [
        em('Flash', 'Flare-Rainbow_LightBlue', life=0.35, size=[150] * 3, pos=[0, 110, 0], color=flash(WHITE, 0.9)),
        em('Ring', 'Ashe_Base_Q_Buff_Mult', life=0.4, size=[70] * 3, pos=[0, 110, 0], scale=[(0, [0.4] * 3), (1, [1.6] * 3)], color=flash(ICE, 0.9)),
        shards('Shards', 12, 320, 10, pos=[0, 110, 0]),
    ])
    # 지속(6초): 활이 파랗게 빛나고 얼음 안개·불티가 인다
    add('Ashe_Base_Q_Buf_bow', [
        em('Glow', 'Ashe_Base_Q_Flare', life=-1, size=[50] * 3, bind=1, linger=0.15, color=hold(BLUE, 0.8)),
        em('Core', 'Ashe_Base_Q_Mis_Star', life=-1, size=[22] * 3, bind=1, linger=0.15, color=hold(ICE_W, 0.9)),
        em('Smoke', 'Ashe_Base_Q_Buff_Ice_Smoke', single=False, rate=8, life=0.5, size=[26] * 3, sphere=18, vel=[0, 60, 0], frames=(2, 2, 4, 0),
           rand_frame=True, color=fade(ICE, 0.6, 0.1, 0.5)),
        em('Sparks', 'Ashe_Base_Q_Bow_Sparks', single=False, rate=16, life=0.45, size=[7] * 3, sphere=30, vel=[0, 90, 0], color=fade(ICE_W, 1, 0.1, 0.5)),
    ])
    # 다발 공격 시전(애니메이션 이벤트 Spell1 - 발밑 뼈): 활 높이에 짧은 빛
    add('Ashe_Base_Q_Buf_attack', [
        em('Flash', 'Ashe_Base_Q_Flare', life=0.2, size=[70] * 3, pos=[0, 110, 30], color=flash(ICE_W, 0.8)),
    ])
    # 다발 화살: 공식 Q1 영상 - 화살보다 굵고 밝은 파란 빛줄기
    add('Ashe_Base_Q_mis', [
        em('Core', 'Ashe_Base_Q_Mis_Core', prim='quad', life=5, size=[16, 80, 16], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.03,
           color=hold(BLUE)),
        arrow('Arrow', 11, 52, ICE_W),
        em('Star', 'Ashe_Base_Q_Mis_Star', life=5, size=[30] * 3, bind=1, linger=0.03, color=hold(WHITE, 0.9)),
        trail('Trail', 'Ashe_Base_BA_Mist_Trail', BLUE, 13, 260, life=0.2),
    ])
    add('Ashe_Base_Q_tar', [
        em('Flash', 'Ashe_Base_Q_Flare', life=0.22, size=[60] * 3, color=flash(ICE_W)),
        em('Star', 'Ashe_Base_Q_Ready_BrightSparks_Star', life=0.22, size=[45] * 3, color=flash(WHITE)),
        shards('Shards', 3, 200, 8),
    ])

    # ---------- W 일제 사격 ----------
    # 화살 하나(공식 W1 영상): 파란 얼음 화살촉과 길고 가는 빛 꼬리
    add('Ashe_Base_W_mis', [
        arrow('Arrow', 12, 56, ICE_W),
        em('Glow', 'Ashe_Base_BA_Glow', life=5, size=[20] * 3, bind=1, linger=0.03, color=hold(BLUE, 0.45)),
        trail('Trail', 'Common_Mist_Trail', ICE, 9, 380, life=0.3, a=0.8),
    ])
    add('Ashe_Base_W_tar', [
        em('Flash', 'Ashe_Base_BA_Glow', life=0.25, size=[70] * 3, color=flash(ICE_W)),
        em('Star', 'Ashe_Base_BA_Ashe_Teal_Sparkle', life=0.25, size=[55] * 3, color=flash(WHITE)),
        shards('Shards', 6, 250, 9),
    ])

    # ---------- E 매 날리기 ----------
    # 매(공식 E1 영상): 흰 빛을 내는 정령 새 - 빛 덩이 둘레로 날개 같은 안개가 흩날리고 긴 꼬리가 남는다
    add('Ashe_Base_E_mis', [
        em('Glow', 'Ashe_Base_BA_Glow', life=5, size=[110] * 3, pos=[0, 100, 0], bind=1, linger=0.05, color=hold(ICE, 0.9)),
        em('Core', 'Ashe_Freljord_Sparkle', life=5, size=[60] * 3, pos=[0, 100, 0], bind=1, linger=0.05, spin=[0, 0, 90], color=hold(WHITE)),
        em('Wings', 'Ashe_Base_E_WispySmoke01', single=False, rate=40, life=0.4, size=[60] * 3, size_rnd=[[0.7, 1.2], None, None], sphere=40,
           pos=[0, 100, 0], frames=(2, 2, 4, 0), rand_frame=True, color=fade([0.75, 0.95, 1.0], 1.0, 0.1, 0.4)),
        trail('Trail', 'Ashe_Base_R_Smoke_Trail', ICE, 34, 320, life=0.45, a=0.9),
    ])
    # 도착(공식 E1 영상): 큰 흰빛 덩어리가 터진다
    add('Ashe_Base_E_tar_explode', [
        em('Flash', 'Flare-Rainbow_LightBlue', life=0.45, size=[260] * 3, pos=[0, 100, 0], color=flash(WHITE)),
        em('Ball', 'Common_Ball32_02', life=0.55, size=[230] * 3, pos=[0, 100, 0], scale=[(0, [0.5] * 3), (0.25, [1] * 3), (1, [1.1] * 3)], color=flash(ICE, 0.9)),
        sparks('Sparkle', ICE_W, 14, 420, 16, life=0.6, texture='Ashe_Freljord_Sparkle', pos=[0, 100, 0]),
    ])
    # 시야를 밝히는 동안(공식 E1 영상): 옅은 빛기둥 몇 줄기와 떨어지는 반짝이
    add('Ashe_Base_E_tar_linger', [
        em('Beam', 'Ashe_Base_BA_Glow', single=False, rate=3.5, life=1.8, size=[80, 420, 80], nonuniform=True, cyl=[170, 170], pos=[0, 300, 0],
           color=COL([(0, ICE_W + [0]), (0.3, ICE_W + [0.3]), (0.7, ICE_W + [0.22]), (1, ICE_W + [0])])),
        em('Glow', 'Ashe_Base_BA_Glow', prim='quad', life=-1, size=[200] * 3, rot=[90, 0, 0], ground=True, bind=1, linger=0.5, color=hold(ICE, 0.25)),
        em('Motes', 'Ashe_Freljord_Sparkle', single=False, rate=6, life=1.2, size=[14] * 3, cyl=[180, 300], pos=[0, 150, 0], vel=[0, -60, 0],
           color=fade(WHITE, 0.8, 0.2, 0.5)),
    ])

    # ---------- R 마법의 수정화살 ----------
    # 화살(공식 R1 영상): 큰 얼음 수정 화살 - 날카로운 화살촉, 수정 몸통, 푸른 빛과 긴 서리 꼬리
    add('Ashe_Base_R_mis', [
        # 판정 위치 = 화살촉 끝(예전엔 몸통 가운데라 맞을 때 화살이 대상에 200만큼 파고들어 보였다)
        em('Glow', 'Ashe_Base_BA_Glow', life=5, size=[150] * 3, pos=[0, 0, -120], bind=1, linger=0.05, color=hold(BLUE, 0.7)),
        arrow('Body', 46, 200, ICE_W, pos=[0, 0, -170]),
        em('Head', 'Ashe_R_Shape', prim='quad', life=5, size=[44, 60, 44], nonuniform=True, rot=[90, 0, 0], local=True, pos=[0, 0, -15], bind=1, linger=0.05,
           frames=(2, 1, 1, 0), start=0, color=hold(WHITE, 0.9)),
        trail('Frost', 'Common_Mist_Trail', ICE, 70, 700, life=0.5, a=0.8),
        trail('Ice', 'Ashe_R_Ice_Trail', BLUE, 34, 500, life=0.35, a=0.8),
        em('Shards', 'Ashe_Base_Q_Flying_Shards', single=False, rate=30, life=0.5, size=[10] * 3, sphere=40, frames=(4, 4, 16, 0), rand_frame=True,
           color=fade(ICE_W, 0.9, 0.1, 0.5)),
    ])
    # 적중(공식 R1 영상): 큰 흰·하늘빛 서리 구가 터지고 얼음 조각이 흩어진다
    add('Ashe_Base_R_tar', [
        em('Flash', 'Flare-Rainbow_LightBlue', life=0.4, size=[300] * 3, pos=[0, 90, 0], color=flash(WHITE)),
        em('Ball', 'Common_Ball32_02', life=0.7, size=[230] * 3, pos=[0, 90, 0], scale=[(0, [0.4] * 3), (0.2, [1] * 3), (1, [1.15] * 3)], color=flash(ICE, 0.9)),
        em('Frost', 'Common_Frost_Cloud_01', life=1.0, size=[180] * 3, pos=[0, 80, 0], scale=[(0, [0.5] * 3), (1, [1.4] * 3)], color=fade(ICE_W, 0.7, 0.05, 0.4)),
        em('Ground', 'Common_Frost_Cloud_01', prim='quad', life=1.8, size=[200] * 3, rot=[90, 0, 0], ground=True,
           color=COL([(0, ICE + [0]), (0.05, ICE + [0.7]), (0.7, ICE + [0.5]), (1, ICE + [0])])),
        shards('Shards', 22, 480, 14, life=0.7, pos=[0, 90, 0]),
    ])
    return S


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    hand = build()
    for p in hand:
        assert p not in data['vfx'], '원작 정의와 이름이 겹친다: ' + p
    data['vfx'].update(hand)
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData')
    print(f'정의 {n}개(손으로 쓴 것 {len(hand)}) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--textures':
        build()
        print(' '.join(sorted(USED)))
    elif len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    else:
        main(*sys.argv[1:])
