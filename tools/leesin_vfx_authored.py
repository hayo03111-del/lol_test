#!/usr/bin/env python3
"""174차: 리 신 이펙트 데이터 만들기 - 원작 정의 1개 + 손으로 쓴 정의(172차 애쉬와 같은 방식).

리 신은 이펙트 정의(VfxSystemDefinitionData)가 CommunityDragon에 하나만 공개돼 있다(패시브 손 빛 P_buf_L).
나머지는 다음만 공개돼 있다:
  - 원작 텍스처 131장(assets/characters/leesin/skins/base/particles/*.png) - 이 중 쓰는 것만 저장소에 넣는다
  - 이펙트 이름표(skin0.bin의 mResourceResolver - LeeSin_Q_mis_01 → LeeSin_Base_Q_mis_01 등)
  - 애니메이션 이벤트(animations/skin0.bin - Spell3(E)의 E_cas·E_AOE_Explosion, Spell4(R)의 R_kick_cas)
그래서 이름·텍스처·애니메이션 이벤트는 원작 그대로 쓰고, 에미터(크기·색·시간·움직임)는 공식 스킬 영상
(ability_0064_P1·Q1·W1·E1·R1)을 보고 손으로 만든다. 같은 엔진(src/vfx/lol_vfx_engine.js)이 그린다.
원작 P_buf_L에서는 공개되지 않은 메시(LeeSin_Base_P_Flurry_Mesh.scb)를 쓰는 Waves_B만 뺀다.

사용법: python3 tools/leesin_vfx_authored.py <skin0.bin.json> <animations skin0.bin.json> assets/lolvfx/data/leesin_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/leesin/skins/skin0.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/leesin/animations/skin0.bin.json
쓰는 텍스처 목록만 보려면: python3 tools/leesin_vfx_authored.py --textures
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ezreal_vfx_authored as ez  # noqa: E402  같은 형식 도우미(F·V3·C3·COL·fade·flash·em)

ez.TEX = 'ASSETS/Characters/LeeSin/Skins/Base/Particles/'
F, V3, C3, COL, fade, flash = ez.F, ez.V3, ez.C3, ez.COL, ez.fade, ez.flash

# 공식 영상에서 본 색: 음파·방호는 청록, 평타·강철의 의지·폭풍·용의 분노는 주황·금빛
TEAL = [0.3, 0.95, 1.0]
TEAL_W = [0.75, 1.0, 1.0]
GOLD = [1.0, 0.8, 0.35]
GOLD_W = [1.0, 0.93, 0.7]
ORANGE = [1.0, 0.55, 0.15]
FIRE = [1.0, 0.38, 0.08]
WHITE = [1.0, 1.0, 1.0]

USED = set()
P = 'Characters/LeeSin/Skins/Skin0/Particles/'


def em(name, texture, **k):
    """ez.em + 리 신 전용 값(flipbook frames=(가로, 세로, 장수, 초당)). 쓴 텍스처를 모은다."""
    USED.add(texture)
    e = ez.em(name, texture, **k)
    if 'frames' in k:
        c, r, n, fps = k['frames']
        e['texDiv'] = [float(c), float(r)]
        e['numFrames'] = int(n)
        e['frameRate'] = float(fps)
        if k.get('rand_frame'):
            e['isRandomStartFrame'] = 1
    return e


def hold(rgb, a=1.0):
    return COL([(0, rgb + [a]), (1, rgb + [a])])


def system(name, emitters):
    path = P + name
    return path, {'complexEmitterDefinitionData': emitters, 'visibilityRadius': 50000.0, 'particleName': name, 'particlePath': path,
                  'flags': 197, 'objectPath': path, 'handAuthored': 1, '__type': 'VfxSystemDefinitionData'}


def sparks(name, rgb, n, speed, size, life=0.4, texture='LeeSin_Base_E_Sparks', pos=None, sphere=10, up=0.0):
    k = dict(rate=n, life=life, life_rnd=[0.6, 1.2], size=[size] * 3, size_rnd=[[0.5, 1.2], None, None], sphere=sphere,
             vel=[speed, 0, 0], vel_rnd=[[0.4, 1.0], None, None], drag=[3, 3, 3], color=fade(rgb, 1, 0.05, 0.4))
    if pos:
        k['pos'] = pos
    if up:
        k['accel'] = [0, up, 0]
    return em(name, texture, **k)


def ground(name, texture, size, rgb, a=1.0, life=0.5, scale=None, keep=False, spin=None, frames=None):
    """바닥에 눕힌 판. keep=True면 끌 때까지 남는다(수명 -1, 색 일정)."""
    k = dict(prim='quad', life=-1 if keep else life, size=[size] * 3, rot=[90, 0, 0], ground=True,
             color=hold(rgb, a) if keep else COL([(0, rgb + [a]), (0.3, rgb + [a * 0.8]), (1, rgb + [0])]))
    if keep:
        k.update(bind=1, linger=0.25)
    if scale:
        k['scale'] = scale
    if spin:
        k['spin'] = spin
    if frames:
        k.update(frames=frames)
    return em(name, texture, **k)


def trail(name, texture, rgb, size, cutoff, life=0.25, a=0.9, rate=60, pos=None):
    k = dict(single=False, rate=rate, life=life, size=[size] * 3, prim='ctrail', cutoff=cutoff, tile=cutoff, linger=life,
             color=COL([(0, rgb + [a]), (1, rgb + [0])]))
    if pos:
        k['pos'] = pos
    return em(name, texture, **k)


def build():
    S = {}

    def add(name, ems):
        p, s = system(name, ems)
        S[p] = s

    # ---------- 평타 ----------
    # 공식 P1 영상: 주먹이 닿는 곳에 노란 별 모양 섬광
    add('LeeSin_Base_BA_01', [
        em('Flash', 'LeeSin_Base_BA_HitEffect', life=0.2, size=[55] * 3, pos=[0, 90, 0], spin=[0, 0, 90], color=flash(GOLD_W)),
        em('Star', 'LeeSin_Base_E_Impact_Flash', life=0.18, size=[40] * 3, pos=[0, 90, 0], rot=[0, 0, 0], rot_rnd=[None, None, [0, 360]], color=flash(GOLD)),
        sparks('Sparks', GOLD, 5, 260, 8, pos=[0, 90, 0]),
    ])
    add('LeeSin_Base_BA_crit_01', [
        em('Flash', 'LeeSin_Base_BA_HitEffect', life=0.25, size=[90] * 3, pos=[0, 90, 0], spin=[0, 0, 90], color=flash(GOLD_W)),
        em('Nova', 'LeeSin_Base_BA_Blast_Nova_Bunny_04', life=0.3, size=[50] * 3, pos=[0, 90, 0], scale=[(0, [0.5] * 3), (1, [1.4] * 3)], color=flash(ORANGE)),
        sparks('Sparks', GOLD, 9, 340, 10, pos=[0, 90, 0]),
    ])

    # ---------- 패시브(질풍격) 오른손: 원작 P_buf_L(왼손)과 같은 회전 날·빛(손 전체 빛은 P_buf_L의 붙은 메시가 맡는다) ----------
    add('LeeSin_Base_P_buf_R', [
        em('blade_01', 'blind_monk_blur_05', prim='quad', life=-1, size=[25, 45, 1], nonuniform=True, rot=[0, 90, 0], spin=[0, 0, 550], local=True,
           ground=True, bind=1, linger=0.1, color=hold(TEAL, 0.5)),
        em('glow', 'LeeSin_Base_R_Glow_01', single=False, rate=8, life=0.4, size=[40] * 3, bind=1, scale=[(0, [0.0] * 3), (1, [1.5] * 3)],
           color=COL([(0, [0, 1, 1, 0.75]), (0.5, [0, 1, 1, 0.37]), (1, [0, 1, 1, 0])])),
    ])

    # ---------- Q 음파·공명의 일격 ----------
    # 음파(공식 Q1 영상): 청록 빛 구슬과 앞쪽 물결 무늬, 뒤로 가는 꼬리
    add('LeeSin_Base_Q_mis_01', [
        em('Orb', 'LeeSin_Base_Q_Ball01', life=5, size=[44] * 3, bind=1, linger=0.03, color=hold(TEAL)),
        em('Core', 'Base_LeeSin_Q_Mis_Orb_02', life=5, size=[22] * 3, bind=1, linger=0.03, color=hold(GOLD_W)),
        em('Glow', 'LeeSin_Base_Q_Glow-Soft', life=5, size=[110] * 3, bind=1, linger=0.03, color=hold(TEAL, 1.0)),
        em('Front', 'Base_LeeSin_Q_Mis_Front_02', prim='quad', life=5, size=[60, 45, 60], nonuniform=True, rot=[90, 0, 0], local=True, pos=[0, 0, 25],
           bind=1, linger=0.03, color=hold(TEAL, 0.8)),
        trail('Trail', 'Base_LeeSin_Q_Mis_Trail', TEAL, 30, 300, life=0.3, a=1.0),
        trail('Wisp', 'LeeSin_Base_Z_Trail_Soft', TEAL_W, 12, 200, life=0.2, a=0.7),
    ])
    # 맞음: 청록·흰 섬광
    add('LeeSin_Base_Q_tar', [
        em('Flash', 'LeeSin_Base_Q_Glow-Soft', life=0.3, size=[120] * 3, pos=[0, 90, 0], color=flash(TEAL_W)),
        em('Ring', 'LeeSin_Base_Q_Ring_02', life=0.35, size=[60] * 3, pos=[0, 90, 0], scale=[(0, [0.4] * 3), (1, [1.6] * 3)], color=flash(TEAL)),
        sparks('Sparks', TEAL_W, 8, 300, 9, texture='LeeSin_Base_Q_Hit_Mis_01_Muzzle', pos=[0, 90, 0]),
    ])
    # 표식(공식 Q1 영상): 대상 발밑에 청록 고리가 돌고 머리 위에 리 신 문양
    add('LeeSin_Base_Q_tar_indicator', [
        ground('Ring', 'Base_LeeSin_Q_Mark_Floor_01', 95, TEAL, 0.9, keep=True, spin=[0, 0, 60]),
        ground('RingGlow', 'Base_LeeSin_Q_Mark_FloorHighlight_01', 100, TEAL_W, 0.5, keep=True, spin=[0, 0, -40]),
        em('Mark', 'Base_LeeSin_Q_Mark_01', life=-1, size=[26] * 3, pos=[0, 265, 0], bind=1, linger=0.2, color=hold(TEAL)),
        em('MarkGlow', 'LeeSin_Base_Q_Glow-Soft', life=-1, size=[45] * 3, pos=[0, 260, 0], bind=1, linger=0.2, color=hold(TEAL, 0.6)),
    ])
    # 보이는 대상(음파·폭풍): 머리 위 노란 눈(원작 이름 Watched)
    add('LeeSin_Base_Q_SonicWave_tar_Watched_01', [
        em('Eyes', 'LeeSin_Global_Watched_Eye_Red', life=-1, size=[46, 23, 46], nonuniform=True, pos=[0, 225, 0], bind=1, linger=0.2, color=hold(GOLD_W)),
    ])
    # 공명의 일격 돌진(공식 Q1 영상): 몸을 따라 청록 꼬리
    add('LeeSin_Base_Q_Dash_Trail', [
        trail('Trail', 'Base_LeeSin_Q_Mis_Trail', TEAL, 40, 400, life=0.3, pos=[0, 80, 0]),
        trail('Wisp', 'LeeSin_Base_W_Trail', TEAL_W, 26, 300, life=0.25, a=0.7, pos=[0, 120, 0]),
    ])
    # 공명의 일격 맞음(공식 Q1 영상 1.8초): 주황·노란 폭발
    add('Leesin_Base_Q2_Tar', [
        em('Flash', 'LeeSin_Base_E_Impact_Flash', life=0.3, size=[90] * 3, pos=[0, 90, 0], rot_rnd=[None, None, [0, 360]], color=flash(GOLD_W)),
        em('Nova', 'LeeSin_Base_BA_Blast_Nova_Bunny_04', life=0.35, size=[70] * 3, pos=[0, 90, 0], scale=[(0, [0.4] * 3), (1, [1.5] * 3)], color=flash(ORANGE)),
        em('Star', 'LeeSin_Base_BA_HitEffect', life=0.25, size=[110] * 3, pos=[0, 90, 0], color=flash(WHITE)),
        sparks('Sparks', GOLD, 12, 420, 11, pos=[0, 90, 0]),
    ])

    # ---------- W 방호·강철의 의지 ----------
    # 보호막(공식 W1 영상): 몸을 감싸는 청록 거품, 안쪽은 금빛
    add('LeeSin_Base_W_Shield', [
        em('Bubble', 'LeeSin_Base_Shield', life=-1, size=[105] * 3, pos=[0, 95, 0], bind=1, linger=0.3, color=hold([0.15, 0.8, 1.0], 0.9)),
        em('Rim', 'LeeSin_Base_W_Shield_1', life=-1, size=[110] * 3, pos=[0, 95, 0], bind=1, linger=0.3, spin=[0, 0, 30], color=hold(TEAL_W, 0.6)),
        em('Inner', 'LeeSin_Base_W_InvertedGlow', life=-1, size=[80] * 3, pos=[0, 80, 0], bind=1, linger=0.3, color=hold(ORANGE, 0.3)),
        em('Pop', 'LeeSin_Base_Q_Glow-Soft', life=0.3, size=[150] * 3, pos=[0, 95, 0], color=flash(TEAL_W, 0.8)),
    ])
    # 아군에게 돌진: 바닥 고리가 퍼지고 몸을 따라 청록 꼬리
    add('LeeSin_Base_W_Dash_ToAlly', [
        ground('Ring', 'Base_LeeSin_W_Cas_Floor', 90, TEAL, 0.9, life=0.45, scale=[(0, [0.5] * 3), (1, [1.4] * 3)]),
    ])
    add('LeeSin_Base_W_Dash_ToAlly_Trail', [
        trail('Trail', 'LeeSin_Base_W_Trail', TEAL, 40, 400, life=0.3, pos=[0, 90, 0]),
    ])
    # 강철의 의지(공식 W1 영상 끝): 발밑에 주황 고리가 빛난다
    add('LeeSin_Base_W_ironWill_armor', [
        ground('Ring', 'LeeSin_Base_W_IronWill_Glow', 70, ORANGE, 1.0, keep=True),
        ground('Glow', 'LeeSin_Base_W_Glow_Outer', 85, FIRE, 0.6, keep=True),
        em('Embers', 'LeeSin_Base_E_Sparks', single=False, rate=10, life=0.5, size=[5] * 3, cyl=[55, 10], pos=[0, 10, 0], vel=[0, 120, 0],
           color=fade(GOLD, 1, 0.1, 0.5)),
    ])

    # ---------- E 폭풍·무력화 ----------
    # 시전(애니메이션 이벤트 Spell3 - 왼손): 주황·노란 큰 폭발(공식 E1 영상 0.5초)
    add('LeeSin_Base_E_cas', [
        em('Flash', 'LeeSin_Base_E_Impact_Flash', life=0.3, size=[130] * 3, rot_rnd=[None, None, [0, 360]], color=flash(GOLD_W)),
        em('Burst', 'Base_LeeSin_E_Cas_01', life=0.35, size=[90] * 3, color=flash(ORANGE)),
        em('Star', 'LeeSin_Base_BA_HitEffect', life=0.25, size=[160] * 3, color=flash(WHITE, 0.9)),
    ])
    # 땅에 퍼지는 충격(애니메이션 이벤트 Spell3 - 발밑)
    add('LeeSin_Base_E_AOE_Explosion', [
        ground('Shock', 'LeeSin_Base_E_ShockRing', 120, GOLD, 0.9, life=0.4, scale=[(0, [0.3] * 3), (1, [3.0] * 3)]),
        ground('Flare', 'LeeSin_Base_E_Flash_Ring_Big', 150, ORANGE, 1.0, life=0.45, scale=[(0, [0.4] * 3), (1, [2.4] * 3)]),
        ground('Glow', 'LeeSin_Base_W_Glow_Outer', 260, FIRE, 0.5, life=0.5),
        em('Rocks', 'LeeSin_Base_E_Rocks_2x2', rate=10, life=0.6, life_rnd=[0.7, 1.1], size=[12] * 3, size_rnd=[[0.6, 1.2], None, None], sphere=60,
           pos=[0, 20, 0], vel=[260, 320, 0], vel_rnd=[[0.4, 1.0], [0.5, 1.0], None], accel=[0, -1100, 0], frames=(2, 2, 4, 0), rand_frame=True,
           blend=1, color=fade([0.45, 0.35, 0.25], 1, 0.02, 0.3)),
        sparks('Sparks', GOLD, 16, 560, 10, pos=[0, 60, 0], sphere=40),
    ])
    # 맞은 적: 작은 주황 섬광
    add('LeeSin_Base_E_AOE_Tar', [
        em('Flash', 'LeeSin_Base_E_Impact_Flash', life=0.25, size=[60] * 3, pos=[0, 90, 0], rot_rnd=[None, None, [0, 360]], color=flash(GOLD_W)),
        sparks('Sparks', ORANGE, 6, 280, 8, pos=[0, 90, 0]),
    ])
    # 폭풍에 맞아 드러난 적(공식 E1 영상): 머리 위 노란 눈
    add('LeeSin_Base_E_Debuff_onEnemy', [
        em('Eyes', 'LeeSin_Global_Watched_Eye_Red', life=-1, size=[46, 23, 46], nonuniform=True, pos=[0, 225, 0], bind=1, linger=0.2, color=hold(GOLD_W)),
    ])
    # 무력화 둔화(공식 E1 영상): 발밑에 주황 불꽃 물결이 남는다
    add('LeeSin_Base_E_Debuff_Cas', [
        ground('Wake', 'LeeSin_Base_W_IronWill_Glow', 60, FIRE, 0.8, keep=True),
        em('Flames', 'LeeSin_Base_X_Slow_Wake', single=False, rate=10, life=0.45, size=[26] * 3, size_rnd=[[0.7, 1.2], None, None], cyl=[40, 10],
           pos=[0, 15, 0], vel=[0, 90, 0], color=fade(ORANGE, 0.9, 0.1, 0.5)),
    ])

    # ---------- R 용의 분노 ----------
    # 발차기(애니메이션 이벤트 Spell4 - 발밑): 주황 불꽃 휘두름(공식 R1 영상 0.9초)
    add('LeeSin_Base_R_kick_cas', [
        em('Swoosh', 'LeeSin_Base_Air_Swoosh', prim='quad', life=0.3, size=[130, 70, 130], nonuniform=True, rot=[90, 0, 0], local=True, pos=[0, 90, 90],
           color=flash(ORANGE)),
        em('Glow', 'LeeSin_Base_R_Glow_01', life=0.3, size=[110] * 3, pos=[0, 90, 100], color=flash(FIRE)),
    ])
    # 차인 대상(공식 R1 영상 1.4초): 큰 금빛 폭발과 용 문양
    add('LeeSin_Base_R_unit_impact', [
        em('Flash', 'LeeSin_Base_E_Impact_Flash', life=0.35, size=[160] * 3, pos=[0, 90, 0], rot_rnd=[None, None, [0, 360]], color=flash(GOLD_W)),
        em('Star', 'LeeSin_Base_BA_HitEffect', life=0.3, size=[220] * 3, pos=[0, 90, 0], color=flash(WHITE)),
        em('Bolts', 'LeeSin_Base_R_Hit_Bolts', life=0.4, size=[110] * 3, pos=[0, 90, 0], frames=(4, 1, 4, 0), rand_frame=True, color=flash(GOLD)),
        em('Ring', 'LeeSin_Base_E_Flash_Ring', life=0.4, size=[90] * 3, pos=[0, 90, 0], scale=[(0, [0.5] * 3), (1, [1.6] * 3)], color=flash(ORANGE)),
        sparks('Sparks', GOLD, 16, 520, 12, pos=[0, 90, 0]),
    ])
    # 날아가는 대상(공식 R1 영상): 주황 불덩이에 싸여 불꼬리를 남긴다
    add('LeeSin_Base_R_self_mis', [
        em('Fire', 'LeeSin_Base_R_Glow_01', life=-1, size=[120] * 3, pos=[0, 90, 0], bind=1, linger=0.2, color=hold(FIRE, 0.9)),
        em('Core', 'Base_LeeSin_Q_Mis_Orb_02', life=-1, size=[55] * 3, pos=[0, 90, 0], bind=1, linger=0.2, color=hold(GOLD_W, 0.9)),
        em('Flames', 'LeeSin_Base_Q_Fluid', single=False, rate=16, life=0.35, size=[60] * 3, size_rnd=[[0.7, 1.2], None, None], sphere=30, pos=[0, 90, 0],
           frames=(2, 2, 4, 0), rand_frame=True, color=fade(ORANGE, 0.9, 0.05, 0.5)),
        trail('Trail', 'LeeSin_Base_R_Flametrail_Big_Erosion', ORANGE, 70, 500, life=0.4, pos=[0, 90, 0]),
        em('Embers', 'LeeSin_Base_E_Sparks', single=False, rate=12, life=0.4, size=[6] * 3, sphere=50, pos=[0, 90, 0], color=fade(GOLD, 1, 0.1, 0.5)),
    ])
    # 날아가는 대상에 부딪힌 적
    add('LeeSin_Base_R_impact', [
        em('Flash', 'LeeSin_Base_E_Impact_Flash', life=0.3, size=[110] * 3, pos=[0, 90, 0], rot_rnd=[None, None, [0, 360]], color=flash(GOLD_W)),
        em('Fire', 'LeeSin_Base_R_Glow_01', life=0.4, size=[130] * 3, pos=[0, 90, 0], color=flash(FIRE)),
        sparks('Sparks', ORANGE, 10, 420, 10, pos=[0, 90, 0]),
    ])
    return S


def main(skin_path, anim_path, out_path):
    here = os.path.dirname(os.path.abspath(__file__))
    tmp = out_path + '.tmp'
    subprocess.run([sys.executable, '-I', os.path.join(here, 'extract_lol_vfx.py'), skin_path, anim_path, tmp], check=True)
    data = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    # 원작 P_buf_L(왼손 회전 날·빛·손 전체 빛): 공개되지 않은 메시를 쓰는 Waves_B만 뺀다
    pl = data['vfx'][P + 'LeeSin_Base_P_buf_L']
    pl['complexEmitterDefinitionData'] = [e for e in pl['complexEmitterDefinitionData'] if e.get('emitterName') != 'Waves_B']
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
