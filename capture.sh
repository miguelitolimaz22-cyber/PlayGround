#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")"
: "${CAPTURE_URL:?CAPTURE_URL is required}"
: "${CAPTURE_DIR:?CAPTURE_DIR is required}"

mkdir -p "$CAPTURE_DIR"
/usr/bin/time -p node "${RUNTIME_DIR:?}/scripts/default-capture.mjs"

DESKTOP_SHOT="$CAPTURE_DIR/final-desktop.png"
MOBILE_SHOT="$CAPTURE_DIR/final-mobile.png"
[[ -s "$DESKTOP_SHOT" && -s "$MOBILE_SHOT" ]] || { echo 'Capture completed but a final PNG is missing or empty.' >&2; exit 1; }
exit 0
