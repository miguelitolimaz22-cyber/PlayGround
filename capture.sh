#!/usr/bin/env bash
set -uo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR" || exit 1

URL="${CAPTURE_URL:?CAPTURE_URL is required}"
OUT="${CAPTURE_DIR:?CAPTURE_DIR is required}"
mkdir -p "$OUT" || exit 1

export CAPTURE_URL="$URL"
export CAPTURE_DIR="$OUT"

HELPER="/tmp/last-light-capture.mjs"
printf '[capture:playwright] '
/usr/bin/time -f 'elapsed=%e sec' node "$HELPER"
rc=$?
printf '[capture:exit] rc=%s\n' "$rc"
exit "$rc"
