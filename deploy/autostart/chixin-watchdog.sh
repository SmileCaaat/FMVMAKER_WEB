#!/bin/bash
COMPOSE=/home/skysi/chixin-canvas/deploy/docker-compose.tls.yml

if [ "$1" = "--start" ]; then
  exec /usr/bin/docker compose -f "$COMPOSE" up -d
fi

need=0
for c in chixin-canvas-tls chixin-course-api chixin-mcp; do
  /usr/bin/docker inspect -f '{{.State.Running}}' "$c" 2>/dev/null | grep -q true || need=1
done
if [ "$need" != 0 ]; then
  /usr/bin/docker compose -f "$COMPOSE" up -d
fi
