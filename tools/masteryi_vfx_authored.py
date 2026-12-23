#!/usr/bin/env python3
"""271차: 마스터 이 이펙트 데이터 만들기 - 원작 이름표·원작 텍스처로 손으로 쓴 정의.

마스터 이 skin0.bin에는 원작 이펙트 정의(VfxSystemDefinitionData)가 하나도 공개돼 있지 않다(이름표 mResourceResolver만 있다 -
MasterYi_Q_Cas → MasterYi_Base_Q_Cas 등. 레넥톤·블리츠크랭크와 같다). 원작 애니메이션 bin의 이벤트도 소리 하나뿐이다.
그래서 정의마다 원작 이름표와 원작 텍스처(characters/masteryi/skins/base/particles)를 쓰고, 크기·색·시간·움직임은
공식 스킬 영상(ability_0011_P1·Q1·W1·E1·R1)을 보고 손으로 쓴다(정의마다 handAuthored 표시).

사용법: python3 -I tools/masteryi_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/masteryi_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/masteryi/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/masteryi/animations/skin0.bin.json
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402 - 같은 형식의 값 만들기 도우미

ez.TEX = 'ASSETS/Characters/MasterYi/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash
em = ez.em

# 공식 영상에서 뽑은 색
WHITE = [1.0, 1.0, 1.0]
GOLD = [1.0, 0.78, 0.25]       # Q 고리·R 빛줄기(공식 Q1·R1)
GOLD_W = [1.0, 0.94, 0.7]
YELLOW = [1.0, 0.9, 0.2]       # E 검(공식 E1 - 칼날 전체가 샛노랗다)
GREEN = [0.25, 1.0, 0.4]       # W 명상(공식 W1)
GREEN_D = [0.05, 0.55, 0.2]
GREEN_W = [0.7, 1.0, 0.75]
BLOOD = [0.42, 0.02, 0.02]
BLOOD_L = [0.75, 0.06, 0.05]


def hold(rgb, a, inn=0.004):
    """켜 두는 동안 같은 밝기(끌 때 linger로 사라진다)."""
    return COL([(0, rgb + [0]), (inn, rgb + [a]), (1, rgb + [a])])


def flip(e, cols, rows, fps=0, rand=True):
    """원작 낱장 텍스처(cols×rows). fps > 0이면 차례로 넘기고, 아니면 입자마다 아무 칸이나."""
    e.update({'texDiv': [float(cols), float(rows)], 'numFrames': cols * rows, 'isRandomStartFrame': 1 if rand else 0})
    if fps:
        e['frameRate'] = float(fps)
    return e


def system(name, emitters):
    path = 'Characters/MasterYi/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def trail(name, texture, width, rgb, a=1.0, life=0.2, cutoff=260):
    """검 끝(Buffbone_Cstm_Sword4_Loc)을 따라가는 휘두르기 자국 - 가는 초승달(공식 P1 영상 1.5초)."""
    return em(name, texture, single=False, rate=150, life=life, size=[width] * 3, prim='trail', cutoff=cutoff, tile=cutoff, linger=life,
              color=COL([(0, rgb + [a]), (0.5, rgb + [a * 0.7]), (1, rgb + [0])]))


def hit(name, rgb, size=60, crit=False):
    """평타 적중(공식 P1 영상 1.0초): 대상 가슴에 하얀 별빛 섬광과 짧은 빛살."""
    out = [
        em(name + 'Flash', 'MasterYi_Base_Z_Hit_Flash', life=0.18, size=[size] * 3, pos=[0, 100, 0], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=flash(rgb)),
        flip(em(name + 'Impact', 'MasterYi_Base_Z_Hit_Impact1', life=0.2, size=[size * 0.8] * 3, pos=[0, 100, 0], rot=[0, 0, 0],
                rot_rnd=[[0, 360], None, None], color=flash(rgb, 0.9)), 1, 1),
        em(name + 'Streak', 'MasterYi_Base_Z_Flare_Streak', life=0.15, size=[size * 1.6] * 3, pos=[0, 100, 0], color=flash(rgb, 0.8)),
    ]
    if crit:
        out.append(em(name + 'Burst', 'Common_HitEffect', life=0.25, size=[size * 1.3] * 3, pos=[0, 100, 0], spin=[300, 0, 0], color=flash(rgb)))
    return out


def blood(name, size, n=1, delay=0.0):
    """피(공식 P1 영상 1.1~1.3초: 이중 타격을 맞은 대상 둘레로 검붉은 덩굴 모양 피가 확 퍼진다) - 원작 Common_0fluid(2×2칸)·Common_BlurDrops."""
    return [
        flip(em(name, 'Common_0fluid', rate=n, life=0.6, life_rnd=[0.85, 1.15], size=[size] * 3, pos=[0, 95, 0], sphere=10, rot=[0, 0, 0],
                rot_rnd=[[0, 360], None, None], blend=1, delay=delay, scale=[(0, [0.5] * 3), (0.2, [1.0] * 3), (1, [1.1] * 3)],
                color=COL([(0, WHITE + [0]), (0.05, WHITE + [1]), (0.6, WHITE + [0.95]), (1, WHITE + [0])])), 2, 2),
        # 2차 녹화: 검붉은 텍스처를 검붉게 칠해(곱하기) 어두운 바닥에서 안 보였다 - 텍스처 색 그대로 + 붉은 빛을 더해 밝힌다
        flip(em(name + 'Red', 'Common_0fluid', rate=n, life=0.5, size=[size * 0.9] * 3, pos=[0, 95, 0], sphere=10, rot=[0, 0, 0],
                rot_rnd=[[0, 360], None, None], delay=delay, scale=[(0, [0.5] * 3), (0.2, [1.0] * 3), (1, [1.1] * 3)],
                color=fade(BLOOD_L, 1, 0.05, 0.6)), 2, 2),
        flip(em(name + 'Drops', 'Common_BlurDrops', rate=10, life=0.5, life_rnd=[0.6, 1.2], size=[7, 7, 7], size_rnd=[[0.6, 1.4], None, None],
                sphere=20, pos=[0, 95, 0], vel=[260, 200, 260], vel_rnd=[[-1, 1], [0.1, 1], [-1, 1]], accel=[0, -1300, 0], blend=1, delay=delay,
                color=fade(BLOOD_L, 1, 0.03, 0.7)), 4, 4),
    ]


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타·패시브 ----------
    # 휘두르기 자국: 검 끝을 따라 흰 초승달(공식 P1 영상 1.5초 - 하얀 반달 자국). 원작 이름표 BA1·BA2·Crit _Trail.
    #   E(우주류 검술) 중에는 노란 자국(_Wuju_Trail, 공식 E1 영상 1.5초).
    for nm, w, a in [('BA1', 20, 0.85), ('BA2', 20, 0.85), ('Crit', 30, 1.0)]:
        add('MasterYi_Base_%s_Trail' % nm, [trail('Swipe', 'Common_Alpha_12', w, WHITE, a)])
        add('MasterYi_Base_%s_Wuju_Trail' % nm, [trail('Swipe', 'Common_Alpha_12', w + 4, YELLOW, 1.0)])
    add('MasterYi_Base_BA_Tar_01', hit('Hit', WHITE, 55))
    add('MasterYi_Base_Crit_tar', hit('Hit', GOLD_W, 75, crit=True))
    # 패시브 이중 타격(공식 P1 영상 1.0~1.4초): 두 번째 칼에 대상 가슴에서 금빛 섬광이 크게 터지고 검붉은 피가 튄다
    add('MasterYi_Base_P_tar', [
        *hit('Hit', GOLD_W, 80, crit=True),
        em('Glow', 'MasterYi_Yellow_Glow', life=0.3, size=[90, 90, 90], pos=[0, 100, 0], color=flash(GOLD, 0.8)),
        *blood('Blood', 100),
    ])
    add('MasterYi_Base_P_Trail_1', [trail('Swipe', 'Common_Alpha_12', 18, GOLD_W, 1.0)])

    # ---------- Q 일격필살 ----------
    # 시전(공식 Q1 영상 1.4초): 마스터 이 자리에 금빛 고리(Q_Cas_Bubble)가 서고 세로 빛줄기가 번쩍, 몸이 사라진다
    add('MasterYi_Base_Q_Cas', [
        # 1차 녹화: 공식 Q1 영상 1.4초의 고리는 마스터 이 키보다 크다(95 → 140)
        em('Bubble', 'MasterYi_Base_Q_Cas_Bubble', life=0.4, size=[140, 140, 140], pos=[0, 110, 0], scale=[(0, [0.5] * 3), (0.3, [1.0] * 3), (1, [1.15] * 3)],
           color=COL([(0, GOLD + [0]), (0.08, GOLD + [1]), (0.6, GOLD + [0.8]), (1, GOLD + [0])])),
        em('Bolt', 'MasterYi_Base_Z_Fireline', life=0.25, size=[22, 110, 22], nonuniform=True, pos=[0, 110, 0], color=flash(GOLD_W)),
        flip(em('Vanish', 'MasterYi_Base_Q_Disappear', rate=5, single=False, lifetime=0.1, life=0.3, size=[40, 40, 40], sphere=30, pos=[0, 100, 0],
                color=fade(GOLD_W, 1, 0.05, 0.5)), 2, 2),
    ])
    # 칼날 사이를 잇는 금빛 빛줄기(공식 Q1 영상 1.5~1.7초): 앞 대상에서 다음 대상으로 금빛 줄이 그어진다 - masteryi_lol_vfx.js가 두 자리 사이를
    #   빠르게 움직이며 낸다(꼬리 자국)
    add('MasterYi_Base_Q_Mis', [
        # 1차 녹화: 가는 줄(폭 16)이라 거의 안 보였다 - 공식 Q1 영상 1.5초는 굵은 금빛 줄 여럿(폭 40 + 잔상 줄 둘)
        # 3차 녹화: 텍스처를 900 길이에 한 번 펴서 짧은 줄 조각만 보였다 - 220마다 되풀이(가운데 밝은 칼자국이 줄 내내 이어진다)
        em('Streak', 'MasterYi_Base_Q_Slash_Scroll_Tar', single=False, rate=200, life=0.35, size=[26, 26, 26], prim='trail', cutoff=900, tile=220,
           pos=[0, 100, 0], linger=0.35, color=COL([(0, GOLD_W + [1]), (0.4, GOLD + [0.95]), (1, GOLD + [0])])),
        *[em('Shadow%d' % i, 'Common_Alpha_20', single=False, rate=200, life=0.3, size=[6, 6, 6], prim='trail', cutoff=900, tile=4000,
             pos=[x, y, 0], linger=0.3, color=COL([(0, GOLD_W + [1]), (0.5, GOLD + [1]), (1, GOLD + [0])])) for i, (x, y) in enumerate([(-28, 70), (26, 130)])],
        em('Core', 'Common_Alpha_20', single=False, rate=200, life=0.25, size=[6, 6, 6], prim='trail', cutoff=900, tile=4000, pos=[0, 100, 0],
           linger=0.25, color=COL([(0, WHITE + [1]), (1, GOLD_W + [0])])),
        em('Head', 'MasterYi_Yellow_Glow', single=False, rate=60, life=0.15, size=[30, 30, 30], pos=[0, 100, 0], color=fade(GOLD_W, 0.9, 0.1, 0.5)),
    ])
    # 대상마다(공식 Q1 영상 1.6~1.9초): 대상 몸에 흰·금빛 방울(Z_Fade_Bubble)이 크게 부풀고 엇갈린 칼자국이 번쩍
    add('MasterYi_Base_Q_Tar', [
        em('Bubble', 'MasterYi_Base_Z_Fade_Bubble', life=0.4, size=[70, 70, 70], pos=[0, 100, 0], scale=[(0, [0.4] * 3), (0.3, [1.0] * 3), (1, [1.2] * 3)],
           color=COL([(0, GOLD_W + [0]), (0.06, WHITE + [1]), (0.5, GOLD_W + [0.7]), (1, GOLD + [0])])),
        em('Core', 'Common_HitEffect', life=0.22, size=[75, 75, 75], pos=[0, 100, 0], spin=[200, 0, 0], color=flash(WHITE)),
        *[em('Slash%d' % i, 'MasterYi_Base_Q_Slash_Scroll_Tar', life=0.25, size=[110, 28, 110], nonuniform=True, pos=[0, 100, 0], rot=[0, 0, r],
             delay=0.04 * i, color=flash(GOLD_W, 0.95)) for i, r in enumerate([35, -40, 80])],
    ])
    # 다시 나타남(공식 Q1 영상 2.1초): 금빛 번쩍임과 작은 고리
    add('MasterYi_Base_Q_End', [
        em('Bubble', 'MasterYi_Base_Q_Cas_Bubble', life=0.3, size=[75, 75, 75], pos=[0, 110, 0], scale=[(0, [1.2] * 3), (1, [0.6] * 3)],
           color=COL([(0, GOLD + [0]), (0.1, GOLD + [0.9]), (1, GOLD + [0])])),
        flip(em('Vanish', 'MasterYi_Base_Q_Disappear', rate=4, single=False, lifetime=0.1, life=0.3, size=[38, 38, 38], sphere=30, pos=[0, 100, 0],
                color=fade(GOLD_W, 1, 0.05, 0.5)), 2, 2),
    ])

    # ---------- W 명상 ----------
    # 시전(공식 W1 영상 0.9~1.1초): 발밑에서 초록 빛기둥(W_Vert)이 솟고 초록 고리(W_Rings)가 바닥에 퍼진다
    add('MasterYi_Base_W_Cas', [
        em('Pillar', 'MasterYi_Base_W_Vert', life=0.5, size=[60, 220, 60], nonuniform=True, pos=[0, 200, 0], color=fade(GREEN, 1, 0.05, 0.6)),
        em('Ring', 'MasterYi_Base_W_Rings', prim='quad', life=0.5, size=[120, 120, 120], pos=[0, 5, 0], rot=[90, 0, 0], local=True, spin=[0, 0, 400],
           scale=[(0, [0.4] * 3), (1, [1.4] * 3)], color=fade(GREEN, 1, 0.05, 0.6)),
    ])
    # 지속(공식 W1 영상 1.2~3.8초): 몸을 감싸는 초록 소용돌이 껍질(W_Waveys)이 돌고, 초록 불꽃(W_Flame)이 피어오르며 반짝임이 떠오른다
    add('MasterYi_Base_W_Buf', [
        # 1차 녹화: 껍질이 몸보다 작아 몸에 가렸다 - 공식 W1 영상 1.5초는 몸을 넉넉히 감싼다(115 → 160)
        em('Shell', 'MasterYi_Base_W_Waveys', life=60, size=[160, 160, 160], pos=[0, 95, 0], bind=1, linger=0.25, spin=[180, 0, 0], color=hold(GREEN, 1.0)),
        em('Shell2', 'MasterYi_Base_W_Waveys', life=60, size=[130, 130, 130], pos=[0, 105, 0], bind=1, linger=0.25, rot=[180, 0, 0], spin=[-240, 0, 0],
           color=hold(GREEN_W, 0.55)),
        em('Flame', 'MasterYi_Base_W_Flame_Mult', single=False, rate=10, life=0.8, life_rnd=[0.8, 1.2], size=[55, 55, 55], cyl=[55, 40], pos=[0, 40, 0],
           vel=[0, 90, 0], scale=[(0, [0.6] * 3), (1, [1.2] * 3)], color=fade(GREEN, 0.8, 0.2, 0.5)),
        em('Ground', 'MasterYi_Base_W_Rings', prim='quad', life=60, size=[110, 110, 110], pos=[0, 5, 0], rot=[90, 0, 0], local=True, bind=1, linger=0.25,
           spin=[0, 0, 160], color=hold(GREEN, 0.6)),
        em('Sparkle', 'Common_Soraka_Heal_Sparkle_Green', single=False, rate=14, life=0.9, size=[16, 16, 16], size_rnd=[[0.6, 1.3], None, None],
           cyl=[70, 140], pos=[0, 20, 0], vel=[0, 80, 0], color=fade(GREEN_W, 1, 0.2, 0.5)),
    ])
    # 회복 틱(원작 이름표 W_Dmg 대신 회복 빛 - 공식 W1 영상: 몸 위로 초록 번개 실이 오른다)
    add('MasterYi_Base_W_Tenacity', [
        flip(em('Bolts', 'MasterYi_Base_W_Heal_Bolts', rate=3, single=False, lifetime=0.1, life=0.5, size=[30, 30, 30], cyl=[40, 60], pos=[0, 80, 0],
                vel=[0, 120, 0], color=fade(GREEN_W, 1, 0.1, 0.5)), 1, 8),
    ])

    # ---------- E 우주류 검술 ----------
    # 지속(공식 E1 영상 0~5초): 칼날 전체가 샛노랗게 빛난다 - 검 뼈 네 개(Buffbone_Cstm_Sword1~4_Loc)에 노란 빛을 겹쳐 칼날 모양을 만든다.
    #   원작 이름표 E_Sword1_buf(손잡이 쪽)·E_buff(가운데)·E_Sword4_buf(끝). masteryi_lol_vfx.js가 뼈마다 하나씩 켠다.
    def blade(name, size, a):
        return [
            flip(em(name, 'MasterYi_Base_E_GlowyBeam', life=60, size=[size] * 3, bind=1, linger=0.2, color=hold(YELLOW, a)), 2, 2),
            em(name + 'Core', 'MasterYi_E_Wuju_Beam', life=60, size=[size * 0.7] * 3, bind=1, linger=0.2, color=hold(GOLD_W, a * 0.8)),
        ]
    # 1차 녹화: 칼날 끝쪽에만 작은 점이 보였다 - 공식 E1 영상은 칼날 전체가 굵게 빛난다(30·38·34 → 45·52·48)
    add('MasterYi_Base_E_Sword1_buf', blade('Glow', 45, 0.9))
    add('MasterYi_Base_E_buff', blade('Glow', 52, 1.0))
    add('MasterYi_Base_E_Sword4_buf', [*blade('Glow', 48, 1.0),
                                       em('Flare', 'MasterYi_Base_E_Flare', life=60, size=[70, 70, 70], bind=1, linger=0.2, color=hold(GOLD_W, 0.6))])

    # ---------- R 최후의 전사 ----------
    # 시전(공식 R1 영상 0.5~0.8초): 몸에서 금빛이 번쩍이고 바닥에 불꽃 고리(R_Cas_Shockwave)가 퍼진다
    add('MasterYi_Base_R_Cas', [
        em('Flash', 'MasterYi_Base_R_BigGlow', life=0.4, size=[150, 150, 150], pos=[0, 110, 0], color=flash(GOLD, 1.0)),
        em('Glow', 'MasterYi_Base_R_Cas_Glow', life=0.35, size=[160, 60, 160], nonuniform=True, pos=[0, 110, 0], color=flash(GOLD_W, 0.9)),
        em('Wave', 'MasterYi_Base_R_Cas_Shockwave', prim='quad', life=0.55, size=[150, 150, 150], pos=[0, 8, 0], rot=[90, 0, 0], local=True,
           scale=[(0, [0.3] * 3), (1, [1.3] * 3)], color=fade(GOLD, 1, 0.05, 0.6)),
        em('Ring', 'MasterYi_Base_R_BlastWave_Ring', prim='quad', life=0.45, size=[130, 130, 130], pos=[0, 10, 0], rot=[90, 0, 0], local=True,
           scale=[(0, [0.4] * 3), (1, [1.5] * 3)], color=fade(GOLD_W, 0.9, 0.05, 0.6)),
    ])
    # 지속(공식 R1 영상 2.5~6초): 몸 둘레로 금빛 빛줄기(R_Buf_Lines)가 뒤로 흘러가고, 몸에 노란 빛이 감돌며 금빛 번개선(R_BoltLine)이 스친다
    add('MasterYi_Base_R_Buf', [
        # 1차 녹화: 화면을 보는 판이라 하얀 연기처럼 보였다 - 뒤로 흐르는 방향으로 눕혀(dir) 빛살로
        # 6차 녹화: 공식 R1 영상 4~6초보다 약했다 - 빛살을 많고 크게(20 → 36개/초), 몸 빛을 밝게
        flip(em('Lines', 'MasterYi_Base_R_Buf_Lines', single=False, rate=36, life=0.3, life_rnd=[0.8, 1.2], size=[85, 24, 85], nonuniform=True,
                cyl=[50, 150], pos=[0, 20, 0], vel=[0, 0, -420], dir=True, color=fade(GOLD_W, 1.0, 0.1, 0.5)), 1, 4),
        em('Glow', 'MasterYi_Yellow_Glow', life=60, size=[125, 125, 125], pos=[0, 100, 0], bind=1, linger=0.3, color=hold(GOLD, 0.85)),
        em('Bolt', 'MasterYi_Base_R_BoltLine', single=False, rate=10, life=0.2, size=[75, 75, 75], cyl=[40, 140], pos=[0, 30, 0],
           rot=[0, 0, 0], rot_rnd=[[-60, 60], None, None], color=fade(GOLD_W, 1, 0.05, 0.5)),
        em('Spark', 'MasterYi_Base_R_Fireball', single=False, rate=8, life=0.4, size=[16, 16, 16], cyl=[45, 120], pos=[0, 30, 0], vel=[0, 120, 0],
           color=fade(GOLD, 1, 0.1, 0.5)),
    ])
    # 처치로 지속 시간이 늘 때(원작 이름표 R_OnBuffKill): 금빛 방울이 한 번 부푼다
    add('MasterYi_Base_R_OnBuffKill', [
        em('Bubble', 'MasterYi_Base_R_Buff_Bubble', life=0.5, size=[100, 100, 100], pos=[0, 110, 0], scale=[(0, [0.5] * 3), (1, [1.3] * 3)],
           color=fade(GOLD, 1, 0.05, 0.6)),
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
    data['vfx'] = hand
    data['animEvents'] = {}  # 원작 애니메이션 이벤트는 소리(W 옷자락)뿐이라 쓰지 않는다
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'정의 {len(hand)}개(손으로 쓴 것) → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
