#!/usr/bin/env python3
"""在两份 compose 文件中添加 api 服务（幂等）。"""
import os

API_SERVICE = """  api:
    image: chixin-local-api:1.0.0
    container_name: chixin-api
    volumes:
      - ./local-data:/data
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "-qO-", "http://127.0.0.1:3000/api/health"]
      interval: 30s
      timeout: 3s
      retries: 3
      start_period: 5s

"""

FILES = ["docker-compose.yml", "docker-compose.tls.yml"]

for f in FILES:
    with open(f, encoding="utf-8") as fh:
        s = fh.read()
    if "chixin-api" in s:
        print("already patched:", f)
        continue
    # 在 services: 之后插入 api 服务
    s = s.replace("services:\n", "services:\n" + API_SERVICE, 1)
    # 给 app 服务加 depends_on（精确匹配整行，避免 canvas-tls 被前缀误伤）
    lines = s.split("\n")
    out = []
    for line in lines:
        out.append(line)
        if line.strip() in ("container_name: chixin-canvas", "container_name: chixin-canvas-tls"):
            indent = line[: len(line) - len(line.lstrip())]
            out.append(indent + "depends_on:")
            out.append(indent + "  - api")
    s = "\n".join(out)
    with open(f, "w", encoding="utf-8") as fh:
        fh.write(s)
    print("patched:", f)
