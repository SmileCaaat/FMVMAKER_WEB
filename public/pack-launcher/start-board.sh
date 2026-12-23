#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v node >/dev/null 2>&1; then
  exec node ./flow-server.mjs --open
fi
echo "Node.js 20+ is required for student phones. Open index.html for local presentation."
