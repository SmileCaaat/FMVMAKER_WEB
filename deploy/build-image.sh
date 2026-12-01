#!/usr/bin/env bash
# 构建镜像。默认出 amd64 与 arm64 两份，各带架构后缀。
#
#   ./build-image.sh              # 两种架构
#   ARCHS=arm64 ./build-image.sh  # 只出 ME21 用的那份
#
# 为什么按架构分别 build 而不是一次 --platform linux/amd64,linux/arm64：
#   --load 只接受单一平台的归档，多平台必须走 --push 或 docker-container 缓存导出。
#   离线交付要的是能 docker save 的本地镜像，所以一份一份来。
set -euo pipefail
cd "$(dirname "$0")"

TAG="${TAG:-chixin-canvas:1.0.0}"
ARCHS="${ARCHS:-amd64 arm64}"

if ! command -v docker >/dev/null 2>&1; then
    echo "未找到 docker，请先安装 Docker Desktop / docker-ce" >&2
    exit 1
fi

if ! docker buildx version >/dev/null 2>&1; then
    echo "未找到 docker buildx（Docker 19.03+ 自带，请检查安装）" >&2
    exit 1
fi

for arch in $ARCHS; do
    echo "==> 构建 linux/$arch → ${TAG}-${arch}"
    docker buildx build \
        --platform "linux/${arch}" \
        --load \
        --provenance=false \
        --sbom=false \
        -f Dockerfile \
        -t "${TAG}-${arch}" \
        ..
done

echo
echo "完成："
docker images --format 'table {{.Repository}}:{{.Tag}}\t{{.Size}}' | grep -E "chixin-canvas|REPOSITORY" || true
