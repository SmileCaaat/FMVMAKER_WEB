#!/bin/sh
# 赤心画布 · 运行时配置注入
#
# 为什么要在运行期做这件事，而不是构建期：
#   Vite 会把 VITE_* 在 build 阶段内联成 JS 字面量。若用 build-arg 传入，
#   密钥就等于被焊死在镜像层里，任何拿到镜像的人都能 strings 出来。
#   改为容器每次启动时把配置写成 <script id="fmv-pack-config">，
#   前端 packRuntimeConfig 的优先级是「运行时配置 > import.meta.env」，
#   于是换教室、换网段、换 CloudBase 环境都不用重建镜像。
set -eu

HTML_EDITOR=/usr/share/nginx/html/index.html
HTML_PLAYER=/usr/share/nginx/html/player/index.html

envid="${FMV_CLOUDBASE_ENV_ID:-}"
key="${FMV_CLOUDBASE_ACCESS_KEY:-}"
region="${FMV_CLOUDBASE_REGION:-ap-shanghai}"
audience="${FMV_AUDIENCE_PUBLIC_URL:-}"

# 去掉会破坏 JSON 结构的字符（引号、反斜杠、换行）
clean() {
    printf '%s' "$1" | tr -d '"\\' | tr -d '\r\n'
}

envid=$(clean "$envid")
key=$(clean "$key")
region=$(clean "$region")
audience=$(clean "$audience")

if [ -z "$envid" ] && [ -z "$audience" ]; then
    echo "[fmv] 未提供 FMV_* 环境变量，跳过注入。"
    echo "[fmv] 编排、课堂放映、/player/ 离线放映照常可用；现场投票与弹幕不可用。"
    exit 0
fi

json=""
append() {
    if [ -z "$json" ]; then
        json="$1"
    else
        json="$json,$1"
    fi
}

# cloudbase 必须 envId + accessKey 成对出现。
# 前端规定：一旦检测到 pack 配置，就要求 accessKey 存在，否则现场互动会从
# 「未配置」变成「报错」——比没配置更难排查。
if [ -n "$envid" ] && [ -n "$key" ]; then
    append "\"cloudbase\":{\"envId\":\"$envid\",\"region\":\"$region\",\"accessKey\":\"$key\"}"
fi

if [ -n "$audience" ]; then
    append "\"audiencePublicUrl\":\"$audience\""
fi

if [ -z "$json" ]; then
    echo "[fmv] 只提供了 envId 或 accessKey 其中之一，未成对，跳过注入。"
    exit 0
fi

json="{$json,\"injectedAt\":\"$(date -u +%Y-%m-%dT%H:%M:%SZ)\"}"

CFG=/tmp/fmv-pack-config.html
printf '<script id="fmv-pack-config" type="application/json">%s</script>' "$json" > "$CFG"

inject() {
    f="$1"
    if [ ! -f "$f" ]; then
        return 0
    fi
    # 幂等：重启容器时 .orig 已存在，不会重复插入
    if grep -q 'id="fmv-pack-config"' "$f"; then
        return 0
    fi
    if [ ! -f "$f.orig" ]; then
        cp "$f" "$f.orig"
    fi
    # 用 index() 做字面量定位，避免 sed 里 & 和 # 的转义地狱
    awk -v cfgfile="$CFG" '
        BEGIN { while ((getline line < cfgfile) > 0) cfg = cfg line }
        {
            i = index($0, "</body>")
            if (i > 0 && !done) {
                printf "%s%s%s\n", substr($0, 1, i - 1), cfg, substr($0, i)
                done = 1
            } else {
                print
            }
        }
    ' "$f.orig" > "$f"
    echo "[fmv] 已注入运行时配置: $f"
}

inject "$HTML_EDITOR"
inject "$HTML_PLAYER"
