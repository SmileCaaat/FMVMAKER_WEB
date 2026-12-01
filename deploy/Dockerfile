#
# 赤心画布 · 单镜像三入口
#   /                      编排端 + 课堂模式（同一 SPA）
#   /player/               离线放映（读取挂载卷里的课程 JSON 与媒体）
#   /?audience=1&room=xxx  学生扫码页（同一 SPA）
#
# 设计要点：
#   1. 运行时不烘焙任何 VITE_* 密钥 —— 配置由容器启动时注入（见 docker-entrypoint.d）
#   2. builder 固定跑在构建机原生架构（--platform=$BUILDPLATFORM），
#      cross-build linux/arm64 时不需要用 QEMU 模拟 npm/tsc
#   3. 运行时阶段**一条 RUN 都没有** —— 全部用 COPY（含 --chmod）完成。
#      这是关键：只要 runtime 阶段执行任何指令，buildx 就必须为目标架构装 binfmt/QEMU；
#      零 RUN 之后，x86 机器可以裸 build 出 arm64 镜像，ME21 只负责 docker load。
#   4. 运行时只有 nginx + 纯静态文件，零原生二进制 → amd64 / arm64 同源同产物

FROM --platform=$BUILDPLATFORM node:20-bookworm-slim AS builder

WORKDIR /app

# tsc + 两次 vite build 在内存紧的机器上会被 OOM kill
ENV NODE_OPTIONS=--max-old-space-size=3072 \
    CI=1

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

# build:player → public/pack-template/player.js，随后 tsc -b && vite build → dist/
# 顺序不可颠倒：先 build:player，dist 里才会带上最新的 pack-template
RUN npm run build \
 && test -f dist/index.html \
 && test -f dist/pack-template/player.js \
 && test -f dist/pack-template/player.css \
 && test -f dist/pack-launcher/player-server.ps1


FROM nginx:1.27-alpine AS runtime

LABEL org.opencontainers.image.title="chixin-canvas" \
      org.opencontainers.image.description="赤心画布 · 面向高校思政课的互动叙事教学平台（单镜像三入口）" \
      org.opencontainers.image.version="1.0.0"

# 同名覆盖，省掉 rm
COPY deploy/nginx/default.conf /etc/nginx/conf.d/default.conf

# 站点：编辑器 / 学生页 / 打包模板 / 启动脚本
COPY --from=builder /app/dist /usr/share/nginx/html

# 离线放映：干净外壳 + 播放器运行时
COPY --from=builder /app/dist/pack-template/player.js  /usr/share/nginx/html/player/player.js
COPY --from=builder /app/dist/pack-template/player.css /usr/share/nginx/html/player/player.css
COPY deploy/player/index.html                          /usr/share/nginx/html/player/index.html

# 启动时把 FMV_* 环境变量注入成 <script id="fmv-pack-config">
# --chmod 代替 RUN chmod，保住「runtime 零 RUN」
COPY --chmod=0755 deploy/docker-entrypoint.d/40-fmv-runtime-config.sh /docker-entrypoint.d/40-fmv-runtime-config.sh

# /data/course 由 compose 以只读卷挂入；未挂载时 /player/ 会返回 404，不影响其余入口。

ENV TZ=Asia/Shanghai

EXPOSE 80
