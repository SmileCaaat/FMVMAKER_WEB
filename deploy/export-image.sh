#!/usr/bin/env bash
# 把镜像压成一个文件，拷进 U 盘带去教室。
#
#   ./export-image.sh            # 默认导出 arm64（ME21）
#   ./export-image.sh amd64      # 导出 x86 版本
#   TAG=chixin-canvas:1.0.1 ./export-image.sh arm64
set -euo pipefail
cd "$(dirname "$0")"

TAG="${TAG:-chixin-canvas:1.0.0}"
ARCH="${1:-arm64}"
OUT="${OUT:-out}"
SRC="${TAG}-${ARCH}"
FILE="${OUT}/chixin-canvas-${ARCH}.tar.gz"

if ! docker image inspect "$SRC" >/dev/null 2>&1; then
    echo "本地没有镜像 ${SRC}，先跑 ./build-image.sh" >&2
    exit 1
fi

mkdir -p "$OUT"

echo "==> docker save ${SRC} | gzip -9"
docker save "$SRC" | gzip -9 > "$FILE"

sha256sum "$FILE" > "${FILE}.sha256" 2>/dev/null \
    || shasum -a 256 "$FILE" > "${FILE}.sha256"

echo
echo "已导出：$FILE"
ls -lh "$FILE"
echo
echo "把这个文件（连同 .sha256）拷进 U 盘即可。目标机执行："
echo "  gunzip -c $(basename "$FILE") | docker load"
