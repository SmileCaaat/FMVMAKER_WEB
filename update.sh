#!/bin/bash
# English alias for 更新.sh
set -uo pipefail
cd "$(dirname "$0")"
exec bash "./更新.sh" "$@"
