#!/usr/bin/env python3
"""241차: 야스오 이펙트 데이터 - 원작 정의를 그대로 옮긴다(손으로 만든 에미터 없음).

야스오 기본 스킨(skin0.bin)에는 원작 정의 44개(평타·W 바람 장막·E·EQ·Q 찌르기·Q 적중·R·패시브)가 공개돼 있다. 그대로 쓴다.
기본 스킨 이름표(mResourceResolver)에는 있지만 skin0.bin에 정의가 없는 것(Q 회오리 Q_wind_mis, EQ_SwordGlow, R_dash,
W_windwall_activate, Q3_Indicator_Ring, R 표시선 등)은 "핏빛 달 야스오"(skin3.bin)의 원작 정의를 옮긴다. skin3 정의는
기본 스킨과 같은 틀(같은 에미터 이름, 텍스처 이름 Yasuo_Skin03_X ↔ yasuo_base_X)이라 이름만 기본 스킨 이름표로 바꾸고,
텍스처는 같은 이름의 기본 스킨 텍스처가 있으면 그것을, 없으면 skin3 원작 텍스처를 쓴다(그 텍스처는 붉은빛이라 색조를 돌려 저장).
에미터(크기·시간·움직임·자식 이펙트)는 한 값도 바꾸지 않는다. 바꾸는 것은 색의 색조 하나뿐이다:
  기본 야스오 정의의 색은 거의 모두 청록(190°)이다. skin3의 빨강(330~40°)은 청록 190°로, 보라(240~280°)는 파랑 215°로 돌린다(recolor).
  - 메시(.scb)는 공개 자료에 없어 엔진이 이름별 근사 모양(src/vfx/lol_vfx_meshes.js)으로 그린다(다른 챔피언과 같다).

사용법: python3 tools/yasuo_vfx_port.py <skin0.bin.json> <skin3.bin.json> <animations skin0.bin.json> assets/lolvfx/data/yasuo_skin0.json
  입력: https://raw.communitydragon.org/latest/game/data/characters/yasuo/skins/skin0.bin.json · skin3.bin.json
        https://raw.communitydragon.org/latest/game/data/characters/yasuo/animations/skin0.bin.json
  텍스처는 CommunityDragon(game/assets/characters/yasuo/...png)에서 받아 assets/lolvfx/ 아래 같은 경로에 둔다.
"""
import colorsys
import json
import os
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CD = 'https://raw.communitydragon.org/latest/game/'
BASE_DIR = 'ASSETS/Characters/Yasuo/Skins/Base/Particles/'
# 기본 스킨 particles 폴더의 원작 텍스처(CommunityDragon 목록, png 이름 소문자)
BASE_PNG = set('''color_yasuo_base_dance color_yasuo_base_e_afterimage color_yasuo_base_e_flash color_yasuo_base_e_inner_wind
color_yasuo_base_e_tonado_blend color_yasuo_base_passvive_wind color_yasuo_base_q_blood color_yasuo_base_r_dash_smoke
color_yasuo_base_r_wind_blast color_yasuo_base_w_crack_hot color_yasuo_e_dash_smoke color_yasuo_e_dash_timer_tar
color_yasuo_passive_shield color_yasuo_q_build_up color_yasuo_q_wind color_yasuo_r_land_distort color_yasuo_r_sword_glow
color_yasuo_recall_spark color_yasuo_sheath_ring color_yasuo_skin01_basic_attack_hit_explo color_yasuo_skin01_dance
color_yasuo_skin01_e_afterimage color_yasuo_skin01_e_timer color_yasuo_skin01_passive_shield color_yasuo_skin01_passvive_wind
color_yasuo_skin01_q_build_up color_yasuo_skin01_q_hit_tar color_yasuo_skin01_tornado_ground_mis color_yasuo_skin01_tornado_mid
color_yasuo_skin01_wind_swirl color_yasuo_w_windwall_dust color_yasuo_w_windwall_impact_smoke color_yasuo_wind_swirl
common_0fluid common_akali_blade_10 common_alpha_03 common_alpha_07 common_aura_self common_black common_blurdrops
common_color-bellcurve common_color-bloodfade32 common_color-clockface-red common_color-firemissile common_color-hit-mana
common_color-hold common_color-incinerate common_color-rampdown common_color-rampdown256_32 common_color-smoke32_07
common_color-sparks common_color-whiteweb32 common_deathscaress05 common_deathscaress06 common_deathscaress_buf_bloom_prgba
common_dirtbits_03 common_distort-shockwave common_fireball_hit common_firehit common_flare-rainbow_purp_01 common_flare-sun_17
common_poof common_ring_purp_02 common_trans-renektonblade haga_sphere yasuo_base_ba_crit_blast yasuo_base_ba_crit_flare
yasuo_base_ba_hit_flash yasuo_base_basica_blood_splash yasuo_base_blood yasuo_base_e_dash_afterimage yasuo_base_e_dash_black
yasuo_base_e_dash_linger yasuo_base_e_dash_ring yasuo_base_e_dash_spark yasuo_base_e_dash_sub yasuo_base_e_dash_white
yasuo_base_e_timer_ring yasuo_base_e_tonado yasuo_base_e_tonado_wind_cas yasuo_base_eq_fill_circle_cas yasuo_base_i_sheath_flash
yasuo_base_i_sheath_spark_glow yasuo_base_passive_wind yasuo_base_q3_indicator_ring yasuo_base_q3_indicator_ring_mult
yasuo_base_q_blood_tar yasuo_base_q_groud_crack yasuo_base_q_ground_dirt_mis yasuo_base_q_ground_rock_mis yasuo_base_q_hit_spark_tar
yasuo_base_q_second_swirl yasuo_base_q_tonado_wind_cas yasuo_base_q_tornado_blade yasuo_base_q_wind_hit_flash yasuo_base_q_wind_hit_tar
yasuo_base_r_beam_indicator yasuo_base_r_beam_indicator_test yasuo_base_r_dash_smoke_fill yasuo_base_r_explosion_chunk
yasuo_base_r_ground_crack yasuo_base_r_hit_flash_tar_2 yasuo_base_r_hit_streak_tar yasuo_base_r_indicator_glow yasuo_base_r_land_exp_ring
yasuo_base_r_land_exp_ring_af yasuo_base_r_land_impact_string yasuo_base_r_sword_shape yasuo_base_r_sword_text_swap yasuo_base_r_wind_blast
yasuo_base_recall_ground_crack yasuo_base_recall_spark yasuo_base_taunt_spit yasuo_base_w_crack_spark yasuo_base_w_windwall_block_impact
yasuo_base_w_windwall_groud_crack yasuo_base_w_windwall_groud_crack_alpha yasuo_base_w_windwall_indicator yasuo_base_w_windwall_indicator_enemy
yasuo_base_w_windwall_steam yasuo_base_z_wind_blow_mis_01 yasuo_basic_attack_impact_slash yasuo_basic_attack_trail
yasuo_basic_attack_wind_ring_02 yasuo_e_dash_flash yasuo_e_dash_smoke yasuo_passive_distort yasuo_passive_smoke yasuo_q_indicator
yasuo_q_smoke yasuo_q_sword yasuo_q_sword_distort yasuo_q_sword_normal yasuo_q_sword_shadow yasuo_q_sword_sub yasuo_q_tornado_blast
yasuo_q_tornado_buff yasuo_q_tornado_buff_af yasuo_q_tornado_ground_shape_cas yasuo_skin01_basic_attack_flash
yasuo_skin01_w_windwall_indicator_sub yasuo_skin01_windwall_glow yasuo_w_wind_wall_mult yasuo_w_wind_wispy yasuo_w_wind_wispy_alpha_fix
yasuo_w_windwall_distort yasuo_w_windwall_distort_text yasuo_w_windwall_main yasuo_w_windwall_main_02 yasuo_wind_blow_01
yasuo_wind_blow_01_redraw yasuo_wind_mult_text'''.split())
# 핏빛 달 스킨만의 연출이라 옮기지 않는 에미터: Q3 회오리 뒤 바닥을 700×350 크기로 어둡게 빼는(블렌드 2 = 빼기) core.
# 기본 야스오는 빼기 블렌드를 전용 어두운 텍스처(*_sub, *_shadow)로만 쓰는데 이것은 밝은 충돌 텍스처로 넓게 빼 길게 검은 자국이 남는다.
DROP_EMITTERS = {('Yasuo_Base_Q_wind_mis', 'core')}
SKIP = re.compile(r'emote|recall|dance|taunt|nightmarebot|xinzhao', re.I)  # 감정 표현·귀환·봇 전용은 옮기지 않는다


def extract(skin, anim, tmp):
    subprocess.run([sys.executable, '-I', os.path.join(HERE, 'extract_lol_vfx.py'), skin, anim, tmp], check=True, stdout=subprocess.DEVNULL)
    d = json.load(open(tmp, encoding='utf8'))
    os.remove(tmp)
    return d


def is_sys(v):
    return isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData'


def _target_hue(deg):
    if deg <= 40 or deg >= 330:
        return 190  # 핏빛 빨강 → 기본 청록
    if 235 <= deg <= 290:
        return 215  # 핏빛 달 보라 → 파랑
    return None


def _hue(c):
    r, g, b = [max(0.0, min(1.0, x)) for x in c[:3]]
    h, sat, v = colorsys.rgb_to_hsv(r, g, b)
    if sat < 0.15 or v == 0:
        return c
    t = _target_hue(h * 360)
    if t is None:
        return c
    nr, ng, nb = colorsys.hsv_to_rgb(t / 360, sat, v)
    k = max(c[:3]) / v if v else 1
    return [round(nr * k, 4), round(ng * k, 4), round(nb * k, 4)] + list(c[3:])


def recolor(o):
    if isinstance(o, dict):
        if o.get('__type') == 'ValueColor':
            if isinstance(o.get('constantValue'), list):
                o['constantValue'] = _hue(o['constantValue'])
            dyn = o.get('dynamics')
            if isinstance(dyn, dict) and isinstance(dyn.get('values'), list):
                dyn['values'] = [_hue(x) if isinstance(x, list) else x for x in dyn['values']]
        for x in o.values():
            recolor(x)
    elif isinstance(o, list):
        for x in o:
            recolor(x)


def base_tex_name(fn):
    """skin3 텍스처 파일 이름(소문자, 확장자 없음) → 같은 기본 스킨 텍스처 이름(없으면 None)"""
    cands = [fn, fn.replace('yasuo_skin03q_', 'yasuo_q_'), fn.replace('yasuo_skin03_', 'yasuo_base_'), fn.replace('yasuo_skin03_', 'yasuo_'),
             fn.replace('color_yasuo_skin03_', 'color_yasuo_base_'), fn.replace('color_yasuo_skin03_', 'color_yasuo_skin01_'),
             fn.replace('color_yasuo_skin03_', 'color_yasuo_')]
    for c in cands:
        if c in BASE_PNG:
            return c
    return None


def recolor_png(path):
    """skin3에만 있는 텍스처(붉은빛)를 같은 규칙으로 색조만 돌린다(밝기·채도·알파 그대로)."""
    from PIL import Image
    im = Image.open(path).convert('RGBA')
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            h, s, v = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if s < 0.15 or v == 0:
                continue
            t = _target_hue(h * 360)
            if t is None:
                continue
            nr, ng, nb = colorsys.hsv_to_rgb(t / 360, s, v)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    im.save(path)


def main(skin0, skin3, anim, out):
    d0 = extract(skin0, anim, out + '.tmp0')
    d3 = extract(skin3, anim, out + '.tmp3')
    res = d0['vfx']['Characters/Yasuo/Skins/Skin0/Resources']['resourceMap']
    base_paths = {p.split('/')[-1].lower(): p for p in res.values()}
    keep0 = {k for k, v in d0['vfx'].items() if is_sys(v)}
    keep0_low = {k.lower() for k in keep0}
    ren = {}
    for k, v in d3['vfx'].items():
        if is_sys(v):
            nm = re.sub(r'^Yasuo_Skin03_?', 'Yasuo_Base_', v['particleName'])
            ren[k] = base_paths.get(nm.lower()) or ('Characters/Yasuo/Skins/Skin0/Particles/' + nm)
    out_vfx = {k: v for k, v in d0['vfx'].items() if not (is_sys(v) and SKIP.search(v.get('particleName', '')))}
    ported = []
    for k, v in d3['vfx'].items():
        if not is_sys(v) or SKIP.search(v['particleName']):
            continue
        nk = ren[k]
        if nk.lower() in keep0_low or not v.get('complexEmitterDefinitionData'):
            continue  # 원작 기본 스킨 정의가 있거나(그대로 둔다) 에미터가 없는 이름뿐인 정의(Q_Hand·Q3_Hand·R_CloneVFX)
        s = json.dumps(v, ensure_ascii=False)
        for a, b in ren.items():
            s = s.replace('"' + a + '"', '"' + b + '"')
        v2 = json.loads(s)
        v2['particleName'] = nk.split('/')[-1]
        v2['particlePath'] = nk
        v2['objectPath'] = nk
        v2['portedFrom'] = k
        drop = [e for e in v2.get('complexEmitterDefinitionData', []) if (v2['particleName'], e.get('emitterName')) in DROP_EMITTERS]
        if drop:
            v2['complexEmitterDefinitionData'] = [e for e in v2['complexEmitterDefinitionData'] if e not in drop]
            v2['droppedEmitters'] = [e['emitterName'] for e in drop]
        recolor(v2)
        v2['recolored'] = 'skin3 핏빛 빨강·보라 → 기본 청록·파랑(색조만)'
        out_vfx[nk] = v2
        ported.append(nk.split('/')[-1])
    s = json.dumps(out_vfx, ensure_ascii=False)
    skin3_tex = set()

    def tex_map(m):
        t = m.group(1)
        low = t.lower()
        if '/skins/skin03/' not in low:
            return '"' + t + '"'
        fn = re.sub(r'\.(tex|dds)$', '', low.split('/')[-1])
        b = base_tex_name(fn)
        if b:
            return '"' + BASE_DIR + b + '.tex"'
        skin3_tex.add(low)
        return '"' + t + '"'
    s = re.sub(r'"(ASSETS/[^"]+\.(?:tex|dds))"', tex_map, s, flags=re.I)
    # 메시: Yasuo_Skin03_X.scb → Yasuo_Base_X.scb(근사 모양은 파일 이름 하나로 찾는다)
    s = re.sub(r'ASSETS/Characters/Yasuo/Skins/Skin03/Particles/Yasuo_Skin03_([A-Za-z0-9_]+)\.scb', BASE_DIR + r'Yasuo_Base_\1.scb', s, flags=re.I)
    s = re.sub(r'ASSETS/Characters/Yasuo/Skins/Skin03/Particles/([A-Za-z0-9_]+)\.scb', BASE_DIR + r'\1.scb', s, flags=re.I)
    out_vfx = json.loads(s)
    ev = {k: [e for e in lst if not SKIP.search(json.dumps(e))] for k, lst in (d0.get('animEvents') or {}).items()}
    ev = {k: v for k, v in ev.items() if v}
    data = {'vfx': out_vfx, 'animEvents': ev}
    with open(out, 'w', encoding='utf8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    need = sorted({t.lower() for t in re.findall(r'"ASSETS/([^"]+\.(?:tex|dds))"', s, re.I)})
    got, fetched, missing = 0, 0, []
    for t in need:
        rel = 'assets/' + re.sub(r'\.(tex|dds)$', '.png', t)
        dst = os.path.join(ROOT, 'assets/lolvfx', rel)
        if os.path.exists(dst):
            got += 1
            continue
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        r = subprocess.run(['curl', '-sf', '-o', dst, CD + rel], check=False)
        if r.returncode == 0:
            fetched += 1
            if '/skins/skin03/' in rel:
                recolor_png(dst)
        else:
            missing.append(rel + ' (curl ' + str(r.returncode) + ')')
    n = sum(1 for v in out_vfx.values() if is_sys(v))
    print(f'정의 {n}개(원작 skin0 {n - len(ported)} + skin3에서 옮김 {len(ported)}: {", ".join(ported)})')
    print(f'텍스처 {got + fetched}개(받음 {fetched}, skin3 원작에서 색조 돌림 {len(skin3_tex)}) → {out}')
    if missing:
        print('없는 텍스처:', '\n  '.join(missing))


if __name__ == '__main__':
    if len(sys.argv) != 5:
        print(__doc__)
        sys.exit(1)
    main(*sys.argv[1:])
