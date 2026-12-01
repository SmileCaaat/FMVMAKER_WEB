# 赤心画布 · 容器化部署

一套镜像，三个入口，一条命令。

| 入口 | 地址 | 谁用 | 说明 |
| --- | --- | --- | --- |
| 编排端 + 课堂模式 | `/` | 教师 | 同一个 SPA，顶栏「课堂模式」进全屏放映 |
| 离线放映 | `/player/` | 教室电脑 | 读挂载卷里的课程 JSON 与媒体，不装任何环境 |
| 学生扫码页 | `/?audience=1&room=xxx` | 学生手机 | 不装 App |

镜像里只有 nginx 和一份静态产物。三种模式靠路径分发，不是三个容器、不是三个进程。

---

## 一、构建（开发机，需要 Docker）

```bash
cd deploy
chmod +x *.sh
./build-image.sh            # 出 amd64 + arm64 两份
```

产物：

- `chixin-canvas:1.0.0-amd64`
- `chixin-canvas:1.0.0-arm64`

`docker images` 里应该在 60 MB 上下。

> 交叉构建 arm64 不慢、也不需要 QEMU：builder 阶段固定跑在构建机原生架构上，
> 运行时阶段一条 `RUN` 都没有（全用 `COPY --chmod`），所以 x86 机器能直接吐出
> arm64 镜像。

## 二、本地起服务

```bash
cd deploy
cp .env.example .env        # 填 CloudBase 那几项；不填也能上课，只是没有投票弹幕
docker compose up -d
```

浏览器打开 <http://localhost:8080>。

## 三、离线交付（U 盘 → 教室 / ME21）

```bash
./export-image.sh arm64     # → out/chixin-canvas-arm64.tar.gz + .sha256
```

目标机三步：

```bash
gunzip -c chixin-canvas-arm64.tar.gz | docker load
docker compose up -d                      # 或者用 load-image.sh 一条命令起
```

1. 目标机已装 Docker（离线环境用系统源或离线 deb/rpm，**镜像本身不需要网络**）。
2. `docker load` 看到 `Loaded image: chixin-canvas:1.0.0-arm64` 即可。
3. `deploy/`（含 compose 与 .env）与 `course/` 一起拷到同一目录，`up -d`，浏览器开 `:8080`。

也可以只用一个脚本：

```bash
./load-image.sh chixin-canvas-arm64.tar.gz
```

## 四、目录与配置

```
deploy/
├── Dockerfile                 多阶段：node 构建 → nginx 运行
├── nginx/default.conf         单端口 HTTP（教学/内网试跑）
├── nginx/default-tls.conf     单端口 HTTPS（局域网正式部署，见下）
├── docker-entrypoint.d/       启动时注入运行时配置
├── player/index.html          离线放映外壳
├── docker-compose.yml         默认编排
├── docker-compose.tls.yml     HTTPS 编排（独立文件）
├── build-image.sh             构建
├── export-image.sh            导出 tar.gz
├── load-image.sh              导入并启动
├── .env.example               配置模板
└── course/                    课程目录（project.fmvmaker.json + Assets/）
```

**配置不进镜像。** 构建期不传任何 `VITE_*`，容器启动时由 entrypoint 把
`FMV_*` 环境变量写成 `<script id="fmv-pack-config">` 注入页面。
好处是换教室、换网段、换 CloudBase 环境都不用重建镜像；坏处是配置改完要
`docker compose up -d`（不是 restart 就行 —— 环境变量在创建容器时确定）。

## 五、必须知道的两件事

### 1. 局域网正式部署请用 HTTPS

编排端的「打开项目」用浏览器的 File System Access API。该 API **只在安全上下文**
（https，或 localhost）下存在。教师从自己电脑访问 `http://192.168.x.x:8080` 时，
浏览器根本没有这个 API，打开项目、课堂模式、打包会全部失效 —— 页面不会报"没权限"，
而是静默退化，很难排查。

```bash
# 生成内网证书（mkcert 最省事，教师机装一次根证书就不再报警）
mkdir -p certs
mkcert -install
mkcert -cert-file certs/server.crt -key-file certs/server.key 192.168.1.50 localhost 127.0.0.1

docker compose -f docker-compose.tls.yml up -d
# → https://192.168.1.50:8443
```

### 2. "断网可用"的边界

| 能力 | 断网时 |
| --- | --- |
| 编排（打开项目、拖节点、保存） | 可用 |
| 课堂全屏放映、方向键导播 | 可用 |
| `/player/` 离线放映 | 可用 |
| 设备侧 AI 答疑（ME21 本地推理） | 可用 |
| 投票 / 弹幕 / 统计 / 二维码房间 | **不可用**（走 CloudBase 公网） |

对外只说前四项，别把第五项也算进去。

## 六、验收（部署完跑一遍）

```bash
curl -fsS http://127.0.0.1:8080/healthz                                   # ok
curl -fsS http://127.0.0.1:8080/ | grep -c 'fmv-pack-config'              # 1 = 注入成功
curl -fsSI http://127.0.0.1:8080/assets/ -o /dev/null -w '%{http_code}\n' # 403/404 都正常
curl -fsS http://127.0.0.1:8080/player/project.fmvmaker.json | head -c 80 # 卷里的 JSON
curl -fsSI -H 'Range: bytes=0-1023' \
     http://127.0.0.1:8080/player/Assets/video/xxx.mp4 | grep -i content-range  # bytes 0-1023/...
docker images | grep chixin-canvas
```

浏览器侧：`/` 打开项目 → 课堂模式全屏 → 二维码出现；`/player/` 直接放映；
断网后 `/player/` 仍可播。

## 七、常见问题

**`/player/` 显示"未读到课程数据"**
挂载目录里没有 `project.fmvmaker.json`。检查 `COURSE_DIR` 与文件名。

**`/player/` 能开但视频 404**
`Assets` 首字母大写且大小写敏感；检查路径是否为 `Assets/video/xxx.mp4`。

**改了 .env 不生效**
环境变量在容器创建时确定，`docker compose up -d` 才会重建容器。

**镜像里能 strings 出密钥吗**
不会。构建期不传 `VITE_*`，`.dockerignore` 排除了 `.env*`；配置只在运行期注入到
`index.html`，位于容器可写层，随容器删除而消失。

**改 `projectPackager.ts` 的打包骨架后，离线放映页错乱**
`deploy/player/index.html` 是那份骨架的手抄副本，必须同步。缺 `#teacher-panel`
会让 `TeacherControlPanel` 构造时抛空引用，整页落到"加载失败"。
