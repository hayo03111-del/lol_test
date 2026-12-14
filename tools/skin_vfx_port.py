#!/usr/bin/env python3
"""197차: 다른 스킨의 원작 이펙트 정의를 기본 스킨 정의로 옮기는 공용 도우미(다리우스·가렌).

기본 스킨 원작 정의는 여러 스킨 공용 bin(<Champ>_Multi_Skins...)에 있어 CommunityDragon에 없다. 대신 기본 텍스처만 쓰는
스킨(다리우스 1번 "대영주", 가렌 6번 "강철 군단")의 정의가 공개돼 있다. 이 스킨 정의들은 기본 정의를 고쳐 만든 것으로 보인다[추정]
(에미터 이름·구조가 같고 텍스처 대부분이 기본 폴더 것). 그래서:
  - 이름을 기본 이름으로 바꾸고(Skin01 → Base),
  - 텍스처 경로를 기본 폴더의 같은 파일로 바꾸고(공용 폴더 ASSETS/Shared/Particles/x → 기본 폴더 <champ>_x 또는 x),
    스킨 전용 텍스처는 tex_map(스킨 텍스처 → 기본 텍스처)으로 바꾸고, 바꿀 수 없으면 그 에미터를 뺀다.
  - 메시(.scb)는 meshes(근사 모양이 있는 이름)에 있을 때만 남긴다.
텍스처가 실제로 있는지는 assets/lolvfx 폴더(엔진이 읽는 곳)를 본다.
"""
import copy
import json
import os
import re

ROOT_DIR = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))


def local_png(path):
    """엔진이 읽는 파일(assets/lolvfx/<경로 소문자>.png)"""
    p = path.replace('\\', '/').lower().lstrip('/')
    p = re.sub(r'\.(tex|dds|tga)$', '.png', p)
    return os.path.join(ROOT_DIR, 'assets', 'lolvfx', p)


def stem(path):
    return path.replace('\\', '/').split('/')[-1].lower().rsplit('.', 1)[0]


class Porter:
    def __init__(self, champ, base_dir, tex_map=None, meshes=(), drop_tex=()):
        self.champ = champ.lower()
        self.base = base_dir  # 'ASSETS/Characters/Darius/Skins/Base/Particles/'
        self.tex_map = {k.lower(): v for k, v in (tex_map or {}).items()}
        self.meshes = {m.lower() for m in meshes}
        self.drop_tex = {d.lower() for d in drop_tex}
        self.missing = {}  # 없는 텍스처 → 쓰려던 정의

    def find_tex(self, path):
        """원래 경로를 기본 폴더의 실제 파일 경로로. 없으면 None."""
        s = stem(path)
        if s in self.drop_tex:
            return None
        if s in self.tex_map:
            t = self.tex_map[s]
            if t is None:
                return None
            cand = [self.base + t + '.tex']
        else:
            cand = [path, self.base + s + '.tex', self.base + self.champ + '_' + s + '.tex']
        for c in cand:
            if os.path.exists(local_png(c)):
                return c
        return None

    def retex(self, e, owner):
        s = json.dumps(e)
        for m in sorted(set(re.findall(r'"(ASSETS/[^"]+?\.(?:tex|dds|tga))"', s, re.I))):
            new = self.find_tex(m)
            if not new:
                self.missing.setdefault(stem(m), set()).add(owner)
                return False
            s = s.replace('"' + m + '"', '"' + new + '"')
        for m in set(re.findall(r'"(ASSETS/[^"]+?\.(?:scb|sco|skn))"', s, re.I)):
            if stem(m) not in self.meshes:
                return False
        e.clear()
        e.update(json.loads(s))
        return True

    def port(self, system, new_name, root, drop=(), keep_empty=False):
        s = copy.deepcopy(system)
        ems = []
        dropped = []
        for e in s.get('complexEmitterDefinitionData', []) + s.get('simpleEmitterDefinitionData', []):
            if e.get('emitterName') in drop or not self.retex(e, new_name):
                dropped.append(e.get('emitterName'))
                continue
            ems.append(e)
        if not ems and not keep_empty:
            return None, dropped
        s['complexEmitterDefinitionData'] = ems
        s.pop('simpleEmitterDefinitionData', None)
        path = root + new_name
        s.update({'particleName': new_name, 'particlePath': path, 'objectPath': path})
        return s, dropped


def systems(bin_json):
    return {v.get('particleName'): v for v in bin_json.values() if isinstance(v, dict) and v.get('__type') == 'VfxSystemDefinitionData'}


def resource_map(bin_json):
    out = {}
    for v in bin_json.values():
        if isinstance(v, dict) and v.get('__type') == 'ResourceResolver':
            out.update(v.get('resourceMap') or {})
    return out
