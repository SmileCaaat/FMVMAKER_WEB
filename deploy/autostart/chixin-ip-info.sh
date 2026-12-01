#!/bin/bash
# 赤心画布连接信息 —— 设备搬运 / IP 变化后双击运行
# 若当前 IP 与证书 SAN 不一致，会自动重签证书、更新二维码地址并重建网页容器。

set -u
DEPLOY=/home/skysi/chixin-canvas/deploy
CERT_DIR="$DEPLOY/certs"
ENV_FILE="$DEPLOY/.env"
COMPOSE="$DEPLOY/docker-compose.tls.yml"

echo "=============================================="
echo "        赤心画布 · 当前连接信息"
echo "=============================================="
echo

# 1. 收集全局 IPv4（排除 docker / 虚拟网卡）
mapfile -t IPS < <(ip -4 -o addr show scope global | awk '
  $2 !~ /^(docker|br-|veth|virbr|lo)/ {
    split($4, a, "/"); print a[1]
  }')
if [ ${#IPS[@]} -eq 0 ]; then
  echo "未找到可用的 IPv4 地址，请先连接网络。"
  [ "${1:-}" = "--no-pause" ] || read -r -p "按回车关闭..."
  exit 1
fi

# 主 IP：优先 192.168 网段
MAIN_IP="${IPS[0]}"
for ip in "${IPS[@]}"; do
  case "$ip" in 192.168.*) MAIN_IP="$ip"; break;; esac
done

# 2. 证书 SAN 与二维码地址同步
MISSING=0
for ip in "${IPS[@]}"; do
  grep -q "IP:$ip" "$CERT_DIR/san.cnf" || MISSING=1
done

if [ "$MISSING" -eq 1 ]; then
  echo ">>> 检测到 IP 已变化，正在自动同步证书与二维码地址 ..."
  STAMP=$(date +%Y%m%d-%H%M%S)
  BK="$CERT_DIR/backup-$STAMP"
  mkdir -p "$BK"
  cp "$CERT_DIR/server.crt" "$CERT_DIR/server.key" "$CERT_DIR/san.cnf" "$ENV_FILE" "$BK/" 2>/dev/null

  {
    printf 'subjectAltName='
    first=1
    for ip in "${IPS[@]}"; do
      [ "$first" -eq 0 ] && printf ','
      printf 'IP:%s' "$ip"
      first=0
    done
    printf ',IP:127.0.0.1,DNS:localhost\n'
    printf 'extendedKeyUsage=serverAuth\n'
  } > "$CERT_DIR/san.cnf"

  (cd "$CERT_DIR" && openssl x509 -req -in server.csr -CA rootCA.crt -CAkey rootCA.key \
      -CAcreateserial -out server.crt.new -days 3650 -sha256 -extfile san.cnf >/dev/null 2>&1)

  if [ -s "$CERT_DIR/server.crt.new" ]; then
    mv "$CERT_DIR/server.crt.new" "$CERT_DIR/server.crt"
    sed -i "s|^FMV_AUDIENCE_PUBLIC_URL=.*|FMV_AUDIENCE_PUBLIC_URL=https://$MAIN_IP:8443|" "$ENV_FILE"
    docker compose -f "$COMPOSE" up -d --force-recreate app >/dev/null 2>&1
    echo ">>> 已同步：证书 SAN、二维码地址，网页容器已重建。"
    echo ">>> 原配置备份：$BK"
  else
    echo ">>> 证书重签失败，已保留原证书。备份在：$BK"
  fi
  echo
fi

# 3. 输出连接信息
echo "【本机 IP】"
for ip in "${IPS[@]}"; do echo "  - $ip"; done
echo
echo "【浏览器访问】"
echo "  编排端：  https://$MAIN_IP:8443"
echo "  学生页：  https://$MAIN_IP:8443/?audience=1&room=房间号"
echo "  MCP 端点：https://$MAIN_IP:8443/mcp"
echo
echo "【SSH 连接】（在你的 Windows 电脑上执行）"
echo "  ssh -i ~/.ssh/id_ed25519 skysi@$MAIN_IP -p 22"
echo
echo "【服务状态】"
docker ps --format '  {{.Names}}  {{.Status}}' | grep chixin || echo "  未发现运行中的服务容器"
echo
echo "提示：若 IP 已变，Windows 上 ~/.workbuddy/mcp.json 的 URL 请同步改为"
echo "      https://$MAIN_IP:8443/mcp"
echo
[ "${1:-}" = "--no-pause" ] || read -r -p "按回车关闭..."
