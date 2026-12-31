#!/usr/bin/env bash
set -uo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR" || exit 1

PORT="${PORT:-3000}"
DIST_DIR="$PROJECT_DIR/dist"
METADATA_DIR="${OPENCODE_WEB_DIR:-/home/runner/work/_temp/omgithub-web}"
METADATA_FILE="$METADATA_DIR/deployment-output.json"

run_timed() {
  local label="$1"; shift
  printf '[start:%s] ' "$label"
  /usr/bin/time -f 'elapsed=%e sec' "$@"
  local rc=$?
  if [ "$rc" -ne 0 ]; then
    printf '[start:%s] failed rc=%s\n' "$label" "$rc" >&2
  fi
  return "$rc"
}

printf '[start:setup] building static output in %s\n' "$DIST_DIR"
mkdir -p "$DIST_DIR" "$METADATA_DIR" || exit 1
rm -rf "$DIST_DIR" && mkdir -p "$DIST_DIR" || exit 1

run_timed copy cp index.html style.css game.js README.md "$DIST_DIR/" || exit 1
if [ -f favicon.ico ]; then
  run_timed favicon cp favicon.ico "$DIST_DIR/" || exit 1
fi

run_timed metadata python3 - "$METADATA_FILE" "$PROJECT_DIR" "$DIST_DIR" <<'PY'
import json, sys
metadata_file, project, dist = sys.argv[1:]
with open(metadata_file, "w", encoding="utf-8") as f:
    json.dump({"project": project, "directory": dist}, f)
PY
metadata_rc=$?
[ "$metadata_rc" -eq 0 ] || exit "$metadata_rc"
printf '[start:metadata] %s\n' "$METADATA_FILE"

printf '[start:serve] http://0.0.0.0:%s -> %s\n' "$PORT" "$DIST_DIR"
exec python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$DIST_DIR"
