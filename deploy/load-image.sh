#!/usr/bin/env bash
# 目标机（教室电脑 / ME21）导入并启动。全程不需要公网。
#
#   ./load-image.sh chixin-canvas-arm64.tar.gz
#
# 如果课程目录还没放好，先建一个：
#   mkdir -p course && cp /path/to/project.fmvmaker.json course/ && cp -r /path/to/Assets course/
set -euo pipefail
cd "$(dirname "$0")"

TARBALL="${1:-}"
CONTAINER="${CONTAINER:-chixin-canvas}"
PORT="${PORT:-8080}"

if [ -z "$TARBALL" ]; then
    echo "用法: ./load-image.sh chixin-canvas-arm64.tar.gz" >&2
    exit 1
fi
if [ ! -f "$TARBALL" ]; then
    echo "找不到文件: $TARBALL" >&2
    exit 1
fi

echo "==> 校验完整性"
if [ -f "${TARBALL}.sha256" ]; then
    sha256sum -c "${TARBALL}.sha256" 2>/dev/null \
        || { echo "校验失败，文件可能在拷贝中损坏，请重新拷一次" >&2; exit 1; }
fi

echo "==> 导入镜像"
gunzip -c "$TARBALL" | docker load

IMAGE=$(docker images --format '{{.Repository}}:{{.Tag}}' | grep -E '^chixin-canvas:.*-' | head -n1)
if [ -z "$IMAGE" ]; then
    echo "导入完成但没找到 chixin-canvas 镜像，请 docker images 确认" >&2
    exit 1
fi

echo "==> 启动容器（$IMAGE）"
docker rm -f "$CONTAINER" >/dev/null 2>&1 || true

docker run -d \
    --name "$CONTAINER" \
    --restart unless-stopped \
    -p "${PORT}:80" \
    -v "$(pwd)/course:/data/course:ro" \
    -e TZ=Asia/Shanghai \
    -e "FMV_CLOUDBASE_ENV_ID=${FMV_CLOUDBASE_ENV_ID:-}" \
    -e "FMV_CLOUDBASE_REGION=${FMV_CLOUDBASE_REGION:-ap-shanghai}" \
    -e "FMV_CLOUDBASE_ACCESS_KEY=${FMV_CLOUDBASE_ACCESS_KEY:-}" \
    -e "FMV_AUDIENCE_PUBLIC_URL=${FMV_AUDIENCE_PUBLIC_URL:-}" \
    "$IMAGE"

IP=$(hostname -I 2>/dev/null | awk '{print $1}')
IP="${IP:-127.0.0.1}"

echo
echo "起来了。浏览器打开："
echo "  编排端      http://${IP}:${PORT}/"
echo "  离线放映    http://${IP}:${PORT}/player/"
echo "  健康检查    http://${IP}:${PORT}/healthz"
echo
echo "注意：教师要在页面上「打开本地项目」，须用 https 或用 localhost 访问，"
echo "      否则浏览器不提供文件系统 API。局域网正式部署请走 docker-compose.tls.yml。"
