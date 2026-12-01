#!/usr/bin/env python3
"""禁用 nginx 中的 /player/ 离线放映入口（保留原配置备份）。"""
import shutil

FILES = ["default.conf", "default-tls.conf"]
BASE = "/home/skysi/chixin-canvas/deploy/nginx"

# 需要替换的 /player/ 相关 location 块（两份配置中的块内容一致）
OLD_BLOCKS = [
    """    location = /player {
        return 301 /player/;
    }
""",
    """    location = /player/project.fmvmaker.json {
        alias /data/course/project.fmvmaker.json;
        default_type application/json;
        add_header Cache-Control "no-store";
    }
""",
    """    location /player/Assets/ {
        alias /data/course/Assets/;
        expires 1h;
        aio threads;
    }
""",
    """    location /player/ {
        add_header Cache-Control "no-cache";
        try_files $uri $uri/ =404;
    }
""",
]

DISABLED = """    # 离线放映已禁用（原 /player/ 配置见 *.player-disabled.bak）
    location ^~ /player {
        return 404;
    }
"""

for name in FILES:
    path = f"{BASE}/{name}"
    with open(path, encoding="utf-8") as fh:
        s = fh.read()
    if "离线放映已禁用" in s:
        print("already disabled:", name)
        continue
    shutil.copy(path, path + ".player-disabled.bak")
    # 找到第一个 /player location 的位置，最后一个块的结束位置
    first = s.find("    location = /player {")
    if first < 0:
        print("no player block:", name)
        continue
    # 逐块删除
    for block in OLD_BLOCKS:
        s = s.replace(block, "")
    # 在原第一个位置插入禁用块
    s = s[:first] + DISABLED + "\n" + s[first:]
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(s)
    print("disabled:", name)
