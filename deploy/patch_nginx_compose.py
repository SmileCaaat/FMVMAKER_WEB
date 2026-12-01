#!/usr/bin/env python3
"""给 nginx 加课程 API 与静态文件 location；给 compose 加 course-api 服务与课程卷。"""
import shutil

NGINX_BASE = "/home/skysi/chixin-canvas/deploy/nginx"
COMPOSE_FILES = ["/home/skysi/chixin-canvas/deploy/docker-compose.yml",
                 "/home/skysi/chixin-canvas/deploy/docker-compose.tls.yml"]

# nginx 要插入的 location 块（放在 /api/ 或 healthz 之前）
NGINX_BLOCK = """    # 服务器端课程：文件索引 API（列课程/目录/读写 JSON）
    location /api/courses {
        proxy_pass http://chixin-course-api:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_buffering off;
    }

    # 服务器端课程：静态文件（视频支持 Range 流式播放）
    location /courses/ {
        alias /data/courses/;
        types {
            video/mp4 mp4;
            image/png png;
            image/jpeg jpg jpeg;
            image/webp webp;
            image/svg+xml svg;
            audio/mpeg mp3;
            audio/mp4 m4a;
            text/plain txt;
            application/json json;
        }
        add_header Accept-Ranges bytes;
        expires 1h;
    }

"""

for name in ["default.conf", "default-tls.conf"]:
    path = f"{NGINX_BASE}/{name}"
    with open(path, encoding="utf-8") as fh:
        s = fh.read()
    if "/api/courses" in s:
        print("nginx already patched:", name)
        continue
    shutil.copy(path, path + ".courses-api.bak")
    marker = "    location = /healthz {"
    if marker in s:
        s = s.replace(marker, NGINX_BLOCK + marker, 1)
    else:
        # TLS 配置里 healthz 前可能有 /api/ 块，找 server { 后第一个 location
        idx = s.find("    location ")
        s = s[:idx] + NGINX_BLOCK + s[idx:]
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(s)
    print("nginx patched:", name)

COURSE_API_SERVICE = """  course-api:
    image: chixin-course-api:1.0.0
    container_name: chixin-course-api
    volumes:
      - /home/skysi/chixin-courses:/courses:ro
    restart: unless-stopped

"""

COURSE_VOLUME = "      - /home/skysi/chixin-courses:/data/courses:ro\n"

for path in COMPOSE_FILES:
    with open(path, encoding="utf-8") as fh:
        s = fh.read()
    if "chixin-course-api" in s:
        print("compose already patched:", path)
        continue
    shutil.copy(path, path + ".courses-api.bak")
    # 插入 course-api 服务（在 services: 之后）
    s = s.replace("services:\n", "services:\n" + COURSE_API_SERVICE, 1)
    # 给 app 的卷加课程目录挂载（在 depends_on 之前的 volumes 块）
    lines = s.split("\n")
    out = []
    in_volumes = False
    inserted = False
    for line in lines:
        if line.strip() == "volumes:" and not inserted:
            in_volumes = True
            out.append(line)
            continue
        if in_volumes:
            # 遇到非缩进更深的行说明 volumes 块结束
            if line.strip() and not line.startswith("      "):
                out.append(COURSE_VOLUME.rstrip("\n"))
                out.append(line)
                in_volumes = False
                inserted = True
                continue
            out.append(line)
            continue
        out.append(line)
    s = "\n".join(out)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(s)
    print("compose patched:", path)
