#!/usr/bin/env python3
"""nginx 加 MCP 转发；compose 加 mcp 服务。"""
import shutil

NGINX_DIR = "/home/skysi/chixin-canvas/deploy/nginx"
COMPOSES = ["/home/skysi/chixin-canvas/deploy/docker-compose.yml",
            "/home/skysi/chixin-canvas/deploy/docker-compose.tls.yml"]

NGINX_BLOCK = """    # MCP Server：AI 客户端接入 + 前端状态面板
    location /api/mcp/ {
        proxy_pass http://chixin-mcp:3002/api/mcp/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_buffering off;
    }

    location /mcp {
        proxy_pass http://chixin-mcp:3002/mcp;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Connection "";
        proxy_buffering off;
        proxy_read_timeout 300s;
    }

"""

for name in ["default.conf", "default-tls.conf"]:
    p = f"{NGINX_DIR}/{name}"
    s = open(p, encoding="utf-8").read()
    if "chixin-mcp" in s:
        print("nginx already patched:", name)
        continue
    shutil.copy(p, p + ".mcp.bak")
    marker = "    location = /healthz {"
    if marker in s:
        s = s.replace(marker, NGINX_BLOCK + marker, 1)
    else:
        idx = s.find("    location ")
        s = s[:idx] + NGINX_BLOCK + s[idx:]
    open(p, "w", encoding="utf-8").write(s)
    print("nginx patched:", name)

MCP_SERVICE = """  mcp:
    image: chixin-mcp:1.0.0
    container_name: chixin-mcp
    volumes:
      - /home/skysi/chixin-courses:/courses:rw
    restart: unless-stopped

"""

for p in COMPOSES:
    s = open(p, encoding="utf-8").read()
    if "chixin-mcp" in s:
        print("compose already patched:", p)
        continue
    shutil.copy(p, p + ".mcp.bak")
    s = s.replace("services:\n", "services:\n" + MCP_SERVICE, 1)
    open(p, "w", encoding="utf-8").write(s)
    print("compose patched:", p)
