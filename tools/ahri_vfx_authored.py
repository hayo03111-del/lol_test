#!/usr/bin/env python3
"""163차: 아리 이펙트 데이터 만들기 - 원작 정의를 손으로 다시 쓴다(162차 이즈리얼과 같은 방식).

아리도 이펙트 정의(VfxSystemDefinitionData)가 CommunityDragon에 공개되지 않았다(skin0.bin에서 정의 0개).
공개된 것은 다음뿐이다:
  - 원작 텍스처 165장(assets/characters/ahri/skins/base/particles/*.png) - 이 중 쓰는 것만 저장소에 넣는다
  - 이펙트 이름표(skin0.bin의 mResourceResolver - Ahri_Q_mis → Ahri_Base_Q_mis 등)
  - 애니메이션 이벤트(animations/skin0.bin - 평타 손끝, Q 시전·구슬, E 시전)
그래서 이름·텍스처·애니메이션 이벤트는 원작 그대로 쓰고, 에미터(크기·색·시간·움직임)는 공식 스킬 영상
(ability_0103_P1·Q1·W1·E1·R1)을 보고 손으로 만든다. 같은 엔진(src/vfx/lol_vfx_engine.js)이 그린다.

사용법: python3 tools/ahri_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/ahri_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/ahri/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/ahri/animations/skin0.bin.json
쓰는 텍스처 목록만 보려면: python3 tools/ahri_vfx_authored.py --textures
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402  같은 형식 도우미(F·V3·C3·COL·fade·flash·em)

ez.TEX = 'ASSETS/Characters/Ahri/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash

# 공식 영상에서 본 색
BLUE = [0.3, 0.68, 1.0]       # Q·W·R의 푸른 빛
CYAN = [0.55, 0.95, 1.0]      # Q 되돌아오는 구슬, 여우불 심지
CYAN_W = [0.85, 0.98, 1.0]
DEEP = [0.18, 0.3, 1.0]       # W 소용돌이·Q 구슬 바탕(짙은 파랑)
PINK = [1.0, 0.42, 0.88]      # E 하트
MAGENTA = [0.9, 0.18, 0.78]
PLUM = [0.32, 0.04, 0.4]      # E 꼬리의 짙은 보라 연기(섞기 1)
ORANGE = [1.0, 0.55, 0.18]    # E 적중 불티
GREEN = [0.45, 1.0, 0.55]     # 패시브 회복
TEAL = [0.4, 1.0, 0.85]       # R 적중 반짝이
WHITE = [1.0, 1.0, 1.0]

USED = set()


def em(name, texture, **k):
    """ez.em + 아리 전용 값(flipbook: frames=(가로, 세로, 장수, 초당)). 쓴 텍스처를 모은다."""
    USED.add(texture)
    e = ez.em(name, texture, **k)
    if 'frames' in k:
        c, r, n, fps = k['frames']
        e['texDiv'] = [float(c), float(r)]
        e['numFrames'] = int(n)
        e['frameRate'] = float(fps)
        if k.get('rand_frame'):
            e['isRandomStartFrame'] = 1
    if 'orbit' in k:
        e['birthOrbitalVelocity'] = V3(k['orbit'])
    return e


def hold(rgb, a=1.0):
    return COL([(0, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = 'Characters/Ahri/Skins/Skin0/Particles/' + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.45, texture='Ahri_Base_Glow2', up=0.0, delay=None):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size, size, size], size_rnd=[[0.5, 1.2], None, None], sphere=10,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if up:
        k['accel'] = [0, up, 0]
    if delay is not None:
        k['delay'] = delay
    return em(name, texture, **k)


def trail(name, texture, rgb, size, cutoff, life=0.22, a=0.9, tile=None, rate=60):
    """카메라를 보는 꼬리(탄을 따라 남는 띠)."""
    return em(name, texture, single=False, rate=rate, life=life, size=[size] * 3, prim='ctrail', cutoff=cutoff, tile=tile or cutoff, linger=life,
              color=COL([(0, rgb + [a]), (1, rgb + [0])]))


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    def same(name, src):
        S['Characters/Ahri/Skins/Skin0/Particles/' + name] = dict(S['Characters/Ahri/Skins/Skin0/Particles/' + src],
                                                                   particleName=name, particlePath='Characters/Ahri/Skins/Skin0/Particles/' + name)

    # ---------- 평타 ----------
    # 손끝 섬광(애니메이션 이벤트 Ahri_BA_cas_fingertips - 오른손 엄지 뼈, 5프레임)
    add('Ahri_Base_BA_cas_fingertips', [
        em('Flash', 'Ahri_Base_BA_Glow_Corona', life=0.22, size=[34] * 3, bind=1, scale=[(0, [0.5] * 3), (1, [1.2] * 3)], color=flash(WHITE)),
    ])
    # 탄: 공식 영상 평타 - 푸른 빛 구슬(지름 약 50)과 보랏빛 테, 짧은 연기 꼬리
    add('Ahri_Base_BA_mis', [
        em('Glow', 'Ahri_Base_BA_Glow_Corona', life=5, size=[38] * 3, bind=1, linger=0.05, spin=[180, 0, 0], color=hold(WHITE)),
        em('Core', 'Ahri_Base_BA_Mote_01', life=5, size=[36] * 3, bind=1, linger=0.05, color=hold(CYAN_W)),
        trail('Trail', 'Ahri_Base_BA_Trail2', BLUE, 16, 170, life=0.18),
        trail('Smoke', 'Ahri_Base_BA_SmokeTrail_03', [0.55, 0.45, 1.0], 22, 200, life=0.22, a=0.6),
    ])
    add('Ahri_Base_BA_tar', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.25, size=[60] * 3, color=flash(WHITE)),
        em('Ring', 'Ahri_Base_Glow_02', life=0.25, size=[26] * 3, scale=[(0, [1] * 3), (1, [2.6] * 3)], color=flash(BLUE, 0.8)),
        sparks('Sparks', CYAN_W, 6, 260, 7),
    ])

    # ---------- Q 현혹의 구슬 ----------
    # 손에 든 구슬이 빛난다(애니메이션 이벤트 Ahri_Q_Orb_Cast - 무기 뼈, 0프레임)
    add('Ahri_Base_Q_Orb_Cast', [
        em('Flare', 'Common_FlareBlue', life=0.35, size=[60] * 3, bind=1, scale=[(0, [0.4] * 3), (0.3, [1] * 3), (1, [0.7] * 3)], color=fade(WHITE, 1, 0.1, 0.5)),
        em('Glow', 'Ahri_Base_Glow2', life=0.35, size=[50] * 3, bind=1, color=fade(BLUE, 0.8, 0.1, 0.5)),
    ])
    # 시전: 몸 가운데에서 푸른 빛이 퍼진다(Ahri_Q_Cas - 5프레임)
    add('Ahri_Base_Q_cas', [
        em('Glow', 'Ahri_Base_Glow2', life=0.3, size=[70] * 3, bind=1, color=flash(BLUE, 0.7)),
        sparks('Sparks', CYAN_W, 8, 160, 6, life=0.4),
    ])
    # 나가는 구슬: 공식 Q1 영상 - 짙은 파랑 원반(지름 약 180)과 밝은 하늘색 테, 뒤로 휘감기는 하늘색 물결 꼬리
    add('Ahri_Base_Q_mis', [
        em('Back', 'Ahri_Base_Glow2', life=5, size=[125] * 3, bind=1, linger=0.08, color=hold(DEEP, 0.7)),
        em('Disc', 'Ahri_Base_Q_OrbBackground', prim='quad', life=5, size=[75, 135, 75], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.08, color=hold([0.15, 0.35, 1.0], 0.85)),
        em('Streak', 'Ahri_Base_GlowTrail', prim='quad', life=5, size=[55, 190, 55], nonuniform=True, rot=[90, 0, 0], local=True, pos=[0, 0, -90], bind=1, linger=0.08, color=hold(BLUE, 0.6)),
        em('Edge', 'Ahri_Base_Q_OrbEdge', life=5, size=[88] * 3, bind=1, linger=0.08, spin=[-420, 0, 0], color=hold(CYAN, 0.55)),
        em('Edge2', 'Ahri_Base_Q_OrbEdge_3', life=5, size=[82] * 3, bind=1, linger=0.08, spin=[300, 0, 0], color=hold(BLUE, 0.5)),
        trail('Wisp', 'Ahri_Base_Q_Trail_01', CYAN, 120, 480, life=0.4, a=1.0),
        trail('Wisp2', 'Ahri_Base_Q_Trail_02', BLUE, 80, 380, life=0.32, a=0.9),
        em('Motes', 'Ahri_Base_Sparkle', single=False, rate=40, life=0.5, life_rnd=[0.5, 1], size=[12] * 3, size_rnd=[[0.5, 1.2], None, None], sphere=80,
           color=fade(CYAN_W, 1, 0.1, 0.4)),
    ])
    # 돌아오는 구슬: 공식 Q1 영상 - 더 밝고 하얀 하늘색 공(지름 약 170)과 굵은 빛 꼬리(고정 피해)
    add('Ahri_Base_Q_mis_02', [
        em('Glow', 'Ahri_Base_Glow2', life=5, size=[150] * 3, bind=1, linger=0.08, color=hold(BLUE, 0.85)),
        em('Ball', 'Ahri_Base_Q_OrbBackground', life=5, size=[80] * 3, bind=1, linger=0.08, color=hold(CYAN, 0.9)),
        em('Edge', 'Ahri_Base_Q_OrbEdge', life=5, size=[86] * 3, bind=1, linger=0.08, spin=[480, 0, 0], color=hold(CYAN_W, 0.6)),
        trail('Wisp', 'Ahri_Base_Q_Trail_01', CYAN, 110, 480, life=0.36),
        trail('GlowTrail', 'Ahri_Base_GlowTrail', BLUE, 60, 360, life=0.28, a=0.7),
        em('Motes', 'Ahri_Base_Sparkle', single=False, rate=40, life=0.5, life_rnd=[0.5, 1], size=[12] * 3, sphere=80, color=fade(CYAN_W, 1, 0.1, 0.4)),
    ])
    # 적중(나갈 때 - 마법 피해): 푸른 섬광과 반짝이
    add('Ahri_Base_Q_tar', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.3, size=[85] * 3, color=flash(WHITE)),
        sparks('Sparks', CYAN, 10, 300, 8),
    ])
    # 적중(돌아올 때 - 고정 피해): 하얀 빛이 대상을 뚫고 지나간다(원작 Primary_Q_tar_02_Exit_Smoke)
    add('Ahri_Base_Q_tar_02', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.3, size=[95] * 3, color=flash(WHITE)),
        em('Exit', 'Ahri_Base_Primary_Q_tar_02_Exit_Smoke', life=0.35, size=[70] * 3, pos=[0, 60, 0], scale=[(0, [0.6] * 3), (1, [1.3] * 3)], color=flash(CYAN_W)),
        sparks('Sparks', WHITE, 10, 320, 8),
    ])

    # ---------- W 여우불 ----------
    # 시전: 공식 W1 영상 - 아리 둘레를 짙은 파랑 소용돌이(반지름 약 140)가 한 바퀴 휘감고 사라진다
    add('Ahri_Base_W_cas', [
        em('Swirl', 'Ahri_Base_Orb_Fox_01', prim='quad', life=0.6, size=[175] * 3, bind=1, rot=[90, 0, 0], pos=[0, 20, 0], ground=True, spin=[0, -360, 0],
           scale=[(0, [0.6] * 3), (0.3, [1] * 3), (1, [1.15] * 3)], color=fade(BLUE, 1, 0.1, 0.5)),
        em('Ring', 'Ahri_Base_Glow_02', prim='quad', life=0.5, size=[140] * 3, bind=1, blend=0, rot=[90, 0, 0], pos=[0, 15, 0], ground=True,
           scale=[(0, [0.5] * 3), (1, [1.3] * 3)], color=flash(BLUE, 0.45)),
        em('Glow', 'Ahri_Base_Glow2', life=0.7, size=[230] * 3, pos=[0, 60, 0], bind=1, color=fade(DEEP, 1.0, 0.1, 0.45)),
        em('Haze', 'Ahri_Base_W_Smoke_2x2', single=True, rate=5, life=0.7, size=[90] * 3, sphere=90, pos=[0, 40, 0], frames=(2, 2, 4, 0), rand_frame=True, bind=1,
           scale=[(0, [0.7] * 3), (1, [1.3] * 3)], color=fade(DEEP, 0.8, 0.15, 0.4)),
    ])
    # 여우불(아리 둘레를 돈다): 공식 W1 영상 - 하늘색 불꽃(원작 FireShapes_00, 4장) + 푸른 빛
    fox = [
        em('Glow', 'Common_FlareBlue', life=5, size=[56] * 3, bind=1, linger=0.05, color=hold(WHITE, 0.9)),
        em('Flame', 'Ahri_Base_FireShapes_00', life=5, size=[38] * 3, bind=1, linger=0.05, frames=(2, 2, 4, 12), color=hold(WHITE)),
        trail('Trail', 'Ahri_Base_W_SmallStarTrail', BLUE, 12, 120, life=0.2),
    ]
    add('Ahri_Base_W_mis', fox)
    # 날아가는 여우불: 같은 불꽃 + 긴 불꽃 꼬리(원작 FireTrail)
    add('Ahri_Base_W_mis_02', fox[:2] + [
        trail('Trail', 'Ahri_Base_FireTrail', CYAN, 20, 240, life=0.22),
        trail('GlowTrail', 'Ahri_Base_GlowTrail', DEEP, 18, 200, life=0.2, a=0.7),
    ])
    add('Ahri_Base_W_tar', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.25, size=[65] * 3, color=flash(WHITE)),
        em('Flame', 'Ahri_Base_FireShapes_00', life=0.3, size=[40] * 3, frames=(2, 2, 4, 14), scale=[(0, [1] * 3), (1, [1.6] * 3)], color=flash(WHITE)),
        sparks('Sparks', CYAN, 7, 240, 7),
    ])

    # ---------- E 매혹 ----------
    # 시전: 몸 가운데에서 분홍 하트 빛(Ahri_E_cas - 1프레임)
    add('Ahri_Base_E_cas', [
        em('Heart', 'Ahri_Base_E_Heart_02', life=0.35, size=[50] * 3, bind=1, scale=[(0, [0.5] * 3), (0.3, [1] * 3), (1, [1.3] * 3)], color=fade(PINK, 1, 0.1, 0.4)),
        em('Glow', 'Ahri_Base_Glow2', life=0.4, size=[80] * 3, color=fade(MAGENTA, 0.7, 0.1, 0.4)),
    ])
    # 탄: 공식 E1 영상 - 분홍 하트(지름 약 70)와 자홍 빛, 뒤로 짙은 보라 연기와 자홍 꼬리
    add('Ahri_Base_E_mis', [
        em('Smoke', 'Ahri_Base_E_Smoke_2x2', blend=1, single=False, rate=40, life=0.5, life_rnd=[0.7, 1], size=[50] * 3, size_rnd=[[0.7, 1.3], None, None],
           sphere=20, frames=(2, 2, 4, 0), rand_frame=True, scale=[(0, [0.8] * 3), (1, [1.6] * 3)], rot=[0, 0, 0], rot_rnd=[[0, 360], None, None],
           color=COL([(0, PLUM + [0.0]), (0.15, PLUM + [0.55]), (1, PLUM + [0])])),
        em('Glow', 'Ahri_Base_Glow2', life=5, size=[170] * 3, bind=1, linger=0.05, color=hold(MAGENTA, 0.95)),
        em('Heart', 'Ahri_Base_E_Heart_01', life=5, size=[80] * 3, bind=1, linger=0.05, color=hold([1.0, 0.62, 0.93])),  # 166차: 공식은 흰빛이 아니라 분홍 하트
        # 166차: 공식 꼬리는 탄만큼 넓게 흩날리는 자홍 띠다. E_Trail_01은 가는 곡선 한 줄 텍스처라 넓혀도 가늘어서
        #        넓은 몸통(GlowTrail)과 흩날리는 결(Trail_01)을 깔고 E_Trail_01은 위에 얹는 곡선으로 쓴다
        trail('Body', 'Ahri_Base_GlowTrail', MAGENTA, 62, 380, life=0.42, a=0.75),
        trail('Wisp', 'Ahri_Base_Trail_01', MAGENTA, 90, 520, life=0.6, a=0.85, tile=260),
        trail('Trail', 'Ahri_Base_E_Trail_01', PINK, 95, 420, life=0.38),
        trail('Trail2', 'Ahri_Base_GlowTrail', PINK, 30, 300, life=0.3, a=0.9),
        em('Hearts', 'Ahri_E_Heart', single=False, rate=14, life=0.6, size=[9] * 3, sphere=30, vel=[0, 50, 0], color=fade(PINK, 1, 0.1, 0.5)),
    ])
    # 적중: 공식 E1 영상 - 큰 분홍 섬광, 바닥에 자홍 원(반지름 약 90), 주황 불티
    add('Ahri_Base_E_tar', [
        em('Heart', 'Ahri_Base_E_Heart_02', life=0.45, size=[80] * 3, pos=[0, 60, 0], scale=[(0, [0.6] * 3), (0.25, [1.2] * 3), (1, [1.5] * 3)], color=flash(PINK)),
        em('Glow', 'Ahri_Base_Glow2', life=0.55, size=[210] * 3, pos=[0, 60, 0], color=flash(MAGENTA, 1.0)),
        em('Core', 'Ahri_Base_Flash_01', life=0.3, size=[110] * 3, pos=[0, 60, 0], color=flash(WHITE, 0.9)),
        em('Ground', 'Ahri_Base_Glow_02', prim='quad', life=0.5, size=[60] * 3, rot=[90, 0, 0], pos=[0, 10, 0], ground=True,
           scale=[(0, [0.6] * 3), (1, [1.6] * 3)], color=flash(MAGENTA, 0.9)),
        sparks('Embers', ORANGE, 10, 260, 6, life=0.5),
    ])
    # 매혹 중(대상): 공식 E1 영상 - 발밑 자홍 원과 몸의 분홍 빛, 위로 떠오르는 작은 하트
    add('Ahri_Base_E_buf', [
        em('Ground', 'Ahri_Base_Glow_02', prim='quad', life=-1, size=[62] * 3, rot=[90, 0, 0], pos=[0, 8, 0], ground=True, bind=1, linger=0.2, color=hold(MAGENTA, 0.8)),
        em('Body', 'Ahri_Base_Glow2', life=-1, size=[70] * 3, pos=[0, 70, 0], bind=1, linger=0.2, color=hold(PINK, 0.35)),
        em('Hearts', 'Ahri_E_Heart', single=False, rate=5, life=0.9, size=[11] * 3, cyl=[45, 60], pos=[0, 90, 0], vel=[0, 70, 0], color=fade(PINK, 1, 0.15, 0.5)),
        em('Embers', 'Ahri_Base_Glow2', single=False, rate=8, life=0.5, size=[5] * 3, cyl=[40, 40], pos=[0, 40, 0], vel=[0, 60, 0], color=fade(ORANGE, 1, 0.1, 0.4)),
    ])

    # ---------- R 혼령 질주 ----------
    # 출발: 공식 R1 영상 - 떠난 자리에 하얀 하늘빛 섬광(지름 약 200)과 청록 연기
    add('Ahri_Base_R_cas', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.4, size=[130] * 3, pos=[0, 70, 0], scale=[(0, [0.6] * 3), (0.25, [1] * 3), (1, [0.8] * 3)], color=flash(WHITE)),
        em('Glow', 'Ahri_Base_Glow2', life=0.5, size=[150] * 3, pos=[0, 70, 0], color=flash(CYAN, 0.8)),
        em('Wisp', 'Ahri_Base_W_Smoke_2x2', single=True, rate=6, life=0.7, size=[60] * 3, sphere=40, pos=[0, 60, 0], frames=(2, 2, 4, 0), rand_frame=True,
           vel=[0, 40, 0], scale=[(0, [0.7] * 3), (1, [1.6] * 3)], color=fade([0.35, 0.8, 1.0], 0.35, 0.1, 0.35)),
        sparks('Sparks', CYAN_W, 12, 200, 7, life=0.6, up=60),
    ])
    # 돌진하는 동안 아리를 따라오는 푸른 빛 꼬리 [추정: 원작 이름 R_mis_02]
    add('Ahri_Base_R_mis_02', [
        trail('Trail', 'Ahri_Base_R_Trail2', CYAN, 110, 450, life=0.4, a=1.0),
        trail('GlowTrail', 'Ahri_Base_GlowTrail', BLUE, 70, 400, life=0.35, a=0.8),
        em('Glow', 'Ahri_Base_Glow2', life=-1, size=[90] * 3, pos=[0, 70, 0], bind=1, linger=0.1, color=hold(BLUE, 0.6)),
        em('Motes', 'Ahri_Base_Sparkle', single=False, rate=40, life=0.5, size=[10] * 3, sphere=50, pos=[0, 70, 0], color=fade(CYAN_W, 1, 0.1, 0.4)),
    ])
    # 정기 탄환: 공식 R1 영상 - 하얀 머리의 푸른 빛줄기(원작 R_Normal)와 꼬리
    add('Ahri_Base_R_mis', [
        em('Bolt', 'Ahri_Base_R_Normal', prim='quad', life=5, size=[22, 70, 22], nonuniform=True, rot=[90, 0, 0], local=True, bind=1, linger=0.05, color=hold(WHITE)),
        em('Head', 'Common_FlareBlue', life=5, size=[40] * 3, bind=1, linger=0.05, color=hold(WHITE)),
        trail('Trail', 'Ahri_Base_R_Trail2', CYAN, 22, 280, life=0.25),
    ])
    add('Ahri_Base_R_tar', [
        em('Flash', 'Ahri_Base_Flash_01', life=0.35, size=[95] * 3, color=flash(WHITE)),
        em('Glow', 'Ahri_Base_Glow2', life=0.4, size=[100] * 3, color=flash(BLUE, 0.8)),
        sparks('Sparks', TEAL, 14, 240, 7, life=0.7, texture='Ahri_Base_Sparkle', up=40),
    ])
    # 재사용 대기(돌진 횟수가 남아 있는 동안): 공식 R1 영상 - 발밑의 푸른 여우 꼬리 소용돌이(원작 R_Buf_Ground)
    add('Ahri_Base_R_Ready_Aura', [
        em('Ground', 'Ahri_Base_R_Buf_Ground', prim='quad', life=-1, size=[85] * 3, rot=[90, 0, 0], pos=[0, 8, 0], ground=True, spin=[0, 90, 0], bind=1, linger=0.2, color=hold(WHITE)),
        em('Glow', 'Ahri_Base_R_Aura_Glow', prim='quad', life=-1, size=[95] * 3, rot=[90, 0, 0], pos=[0, 6, 0], ground=True, bind=1, linger=0.2, color=hold(BLUE, 0.5)),
        em('Motes', 'Ahri_Base_Sparkle', single=False, rate=6, life=0.8, size=[8] * 3, cyl=[70, 20], vel=[0, 60, 0], color=fade(CYAN_W, 1, 0.1, 0.4)),
    ])

    # ---------- 패시브 정기 흡수 ----------
    # 처치한 대상에서 정기가 빨려 나온다(미니언·챔피언) - 원작 P_SuckIn 소용돌이
    add('Ahri_Base_P_tar_minion', [
        em('Suck', 'Ahri_Base_P_SuckIn', life=0.5, size=[55] * 3, pos=[0, 50, 0], spin=[-360, 0, 0], scale=[(0, [1.2] * 3), (1, [0.4] * 3)], color=fade(CYAN, 0.9, 0.1, 0.5)),
    ])
    add('Ahri_Base_P_tar_champion', [
        em('Suck', 'Ahri_Base_P_SuckIn', life=0.7, size=[90] * 3, pos=[0, 70, 0], spin=[-360, 0, 0], scale=[(0, [1.2] * 3), (1, [0.4] * 3)], color=fade(CYAN, 1, 0.1, 0.5)),
        em('Glow', 'Ahri_Base_Glow2', life=0.6, size=[100] * 3, pos=[0, 70, 0], color=flash(BLUE, 0.7)),
    ])
    # 정기 구슬: 공식 P1 영상 - 대상에서 아리에게 날아가는 작은 하늘빛 점과 꼬리
    add('Ahri_Base_P_mis', [
        em('Core', 'Ahri_Base_Glow2', life=5, size=[22] * 3, bind=1, linger=0.05, color=hold(CYAN_W)),
        em('Head', 'Common_FlareBlue', life=5, size=[26] * 3, bind=1, linger=0.05, spin=[300, 0, 0], color=hold(WHITE, 0.9)),
        trail('Trail', 'Ahri_Base_P_SoulTrail_01', CYAN, 12, 200, life=0.25),
    ])
    # 회복: 공식 P1 영상 - 아리 발밑 초록 고리와 위로 오르는 초록 빛줄기
    heal = [
        em('Ring', 'Ahri_Base_Glow_02', prim='quad', life=0.9, size=[90] * 3, rot=[90, 0, 0], pos=[0, 10, 0], ground=True, bind=1,
           scale=[(0, [0.7] * 3), (0.3, [1] * 3), (1, [1.1] * 3)], color=fade(GREEN, 1, 0.1, 0.5)),
        em('Wisps', 'Ahri_Global_SS_Heal_Wisps_2x2', single=True, rate=8, life=0.9, size=[36] * 3, bind=1, cyl=[55, 40], pos=[0, 40, 0], vel=[0, 90, 0],
           frames=(2, 2, 4, 0), rand_frame=True, color=fade(WHITE, 1, 0.1, 0.5)),
        em('Glow', 'Ahri_Base_Glow2', life=0.7, size=[140] * 3, pos=[0, 70, 0], bind=1, color=fade(GREEN, 0.9, 0.1, 0.5)),
    ]
    add('Ahri_Base_P_Heal_minion', heal)
    add('Ahri_Base_P_Heal_champion', heal + [sparks('Sparks', GREEN, 10, 140, 6, life=0.7, up=80)])
    return S


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    data['vfx'].update(build())
    with open(out_path, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    n = sum(1 for v in data['vfx'].values() if v.get('__type') == 'VfxSystemDefinitionData')
    print(f'손으로 쓴 정의 {n}개, 텍스처 {len(USED)}장 → {out_path}')


if __name__ == '__main__':
    if len(sys.argv) == 2 and sys.argv[1] == '--textures':
        build()
        print('\n'.join(sorted(t.lower() + '.png' for t in USED)))
    elif len(sys.argv) != 4:
        print(__doc__)
        sys.exit(1)
    else:
        main(*sys.argv[1:])
