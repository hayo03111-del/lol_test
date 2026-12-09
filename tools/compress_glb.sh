#!/usr/bin/env bash
# 180차: 저장소 GLB(챔피언·미니언·구조물)를 줄인다 - 내려받는 양을 절반 아래로.
#   1) resample : 겹치는 애니메이션 키프레임 제거(동작은 그대로)
#   2) webp     : 텍스처 PNG → WebP(품질 90)
#   3) meshopt  : 정점·애니메이션 데이터 양자화 + meshopt 압축(게임은 runtime_imports.js의 MeshoptDecoder로 푼다)
# 이미 압축한 파일(EXT_meshopt_compression이 있는 파일)은 건너뛴다. 새 챔피언 GLB를 넣은 뒤 이 스크립트를 한 번 돌린다.
# 사용법: bash tools/compress_glb.sh [파일...]   (인자가 없으면 assets/{champions,minions,structures}/*.glb 전부)
set -euo pipefail
cd "$(dirname "$0")/.."
GT="npx --yes @gltf-transform/cli@4.5.1"
files=("$@"); [ ${#files[@]} -eq 0 ] && files=(assets/champions/*.glb assets/minions/*.glb assets/structures/*.glb)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
for f in "${files[@]}"; do
  if python3 -c "import json,struct,sys;b=open(sys.argv[1],'rb').read(20);n=struct.unpack('<I',b[12:16])[0];j=json.loads(open(sys.argv[1],'rb').read(20+n)[20:]);sys.exit(0 if 'EXT_meshopt_compression' in j.get('extensionsUsed',[]) else 1)" "$f"; then
    echo "건너뜀(이미 압축): $f"; continue
  fi
  before=$(stat -c%s "$f")
  $GT resample "$f" "$tmp/a.glb" >/dev/null
  $GT webp "$tmp/a.glb" "$tmp/b.glb" --quality 90 >/dev/null
  $GT meshopt "$tmp/b.glb" "$tmp/c.glb" >/dev/null
  mv "$tmp/c.glb" "$f"
  echo "$f: $((before / 1000))KB → $(( $(stat -c%s "$f") / 1000 ))KB"
done
