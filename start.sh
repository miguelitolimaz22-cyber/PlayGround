#!/usr/bin/env bash
set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)}"
cd "$PROJECT_DIR"
PROJECT_DIR="$(pwd -P)"
BUILD_DIR="$PROJECT_DIR/dist"
PORT="${PORT:-3000}"
OPENCODE_WEB_DIR="${OPENCODE_WEB_DIR:-/content/omgithub/8179882486938597/home/.cache/act/6b2c82f1d14ec452/tmp/omgithub-web}"

[[ "$PORT" =~ ^[0-9]+$ ]] && (( PORT > 0 && PORT < 65536 )) || { echo "Invalid PORT: $PORT" >&2; exit 1; }
[[ -f package.json && -f package-lock.json && -f index.html ]] || { echo 'Missing package metadata or index.html.' >&2; exit 1; }

/usr/bin/time -p npm ci --no-audit --no-fund
/usr/bin/time -p rm -rf "$BUILD_DIR"
/usr/bin/time -p mkdir -p "$BUILD_DIR" "$OPENCODE_WEB_DIR"
/usr/bin/time -p cp -a index.html css js assets "$BUILD_DIR/"
/usr/bin/time -p node -e 'const fs=require("node:fs"); const path=require("node:path"); const [file,project,directory]=process.argv.slice(1); fs.writeFileSync(file, JSON.stringify({project:path.resolve(project),directory:path.resolve(directory)})+"\n");' "$OPENCODE_WEB_DIR/deployment-output.json" "$PROJECT_DIR" "$BUILD_DIR"

# Keep the static server in the foreground so the runtime launcher can supervise it.
/usr/bin/time -p python3 -m http.server "$PORT" --bind 0.0.0.0 --directory "$BUILD_DIR"
