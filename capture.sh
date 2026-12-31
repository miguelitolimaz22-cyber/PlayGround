#!/usr/bin/env bash
set -uo pipefail

PROJECT_DIR="/home/runner/work/PlayGround/PlayGround"
cd "$PROJECT_DIR" || exit 1

URL="${CAPTURE_URL:?CAPTURE_URL is required}"
OUT="${CAPTURE_DIR:?CAPTURE_DIR is required}"
CHROME="${CHROME_BIN:-/usr/bin/chromium}"
mkdir -p "$OUT" || exit 1

run_timed() {
  local label="$1"; shift
  printf '[capture:%s] ' "$label"
  /usr/bin/time -f 'elapsed=%e sec' "$@"
  local rc=$?
  if [ "$rc" -ne 0 ]; then
    printf '[capture:%s] failed rc=%s\n' "$label" "$rc" >&2
  fi
  return "$rc"
}

if [ ! -x "$CHROME" ]; then
  printf '[capture:navigation] Chrome binary unavailable: %s\n' "$CHROME" >&2
  printf '[capture:exit] rc=75\n'
  exit 75
fi

PROFILE=$(mktemp -d /tmp/last-light-chrome.XXXXXX) || exit 75
PORT_FILE="$PROFILE/devtools.port"
cleanup() {
  if [ -n "${CHROME_PID:-}" ]; then kill "$CHROME_PID" 2>/dev/null || true; fi
  rm -rf "$PROFILE"
}
trap cleanup EXIT INT TERM

pick_port() {
  python3 - <<'PY'
import socket
s=socket.socket(); s.bind(('127.0.0.1',0)); print(s.getsockname()[1]); s.close()
PY
}
DEVTOOLS_PORT=$(pick_port)

printf '[capture:navigation] opening %s\n' "$URL"
"$CHROME" --headless=new --disable-gpu --no-sandbox --disable-dev-shm-usage \
  --remote-debugging-port="$DEVTOOLS_PORT" --user-data-dir="$PROFILE/chromium" \
  about:blank >"$PROFILE/chrome.log" 2>&1 &
CHROME_PID=$!

ready=false
for _ in $(seq 1 30); do
  if curl --fail --silent --max-time 1 "http://127.0.0.1:$DEVTOOLS_PORT/json/version" >/dev/null; then ready=true; break; fi
  kill -0 "$CHROME_PID" 2>/dev/null || break
  sleep 0.2
done
if [ "$ready" != true ]; then
  printf '[capture:navigation] browser failed to start\n' >&2
  printf '[capture:exit] rc=75\n'
  exit 75
fi

cat >"$PROFILE/capture.mjs" <<'JS'
import fs from 'node:fs';

const url = process.env.CAPTURE_URL;
const out = process.env.CAPTURE_DIR;
const port = process.env.DEVTOOLS_PORT;
const origin = `http://127.0.0.1:${port}`;

async function jsonFetch(path, options) {
  const response = await fetch(origin + path, options);
  if (!response.ok) throw new Error(`DevTools HTTP ${response.status}`);
  return response.json();
}

async function main() {
  let deadline = Date.now() + 30000;
  let tabs;
  while (Date.now() < deadline) {
    try { tabs = await jsonFetch('/json'); break; } catch {}
    await new Promise(r => setTimeout(r, 200));
  }
  if (!tabs) throw Object.assign(new Error('DevTools unavailable'), {temporary: true});
  const tab = tabs.find(t => t.type === 'page') || await jsonFetch('/json/new?about:blank', {method:'PUT'});
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  let seq = 0;
  const pending = new Map();
  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const p = pending.get(msg.id); pending.delete(msg.id);
      msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
    }
  };
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(Object.assign(new Error('DevTools WebSocket failed'), {temporary:true})); });
  const send = (method, params={}) => new Promise((resolve, reject) => {
    const id = ++seq; pending.set(id, {resolve,reject}); ws.send(JSON.stringify({id,method,params}));
  });

  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDefaultBackgroundColorOverride', {color:{r:10,g:15,b:18,a:255}});
  await send('Page.navigate', {url});
  await new Promise(r => setTimeout(r, 2500));

  const result = await send('Runtime.evaluate', {expression:`({title:document.title, ready:document.readyState, text:(document.body?.innerText||'').length, canvas:document.querySelectorAll('canvas').length, game:document.getElementById('game')?.className||'', intro:document.getElementById('intro')?.className||''})`, returnByValue:true});
  const info = result.result.value;
  if (!info || info.ready === 'loading') throw new Error('Page did not finish rendering');
  if (info.text < 50 || !info.canvas) throw new Error(`Rendering defect: text=${info.text}, canvas=${info.canvas}`);

  async function shot(name, width, height, scale=1) {
    await send('Emulation.setDeviceMetricsOverride', {width,height,deviceScaleFactor:scale,mobile:false});
    await new Promise(r => setTimeout(r, 500));
    const s = await send('Page.captureScreenshot', {format:'png',fromSurface:true,captureBeyondViewport:false});
    fs.writeFileSync(`${out}/${name}`, Buffer.from(s.data,'base64'));
  }
  await shot('final-desktop.png', 1440, 900, 1);
  await shot('final-mobile.png', 390, 844, 1);
  ws.close();
  console.log(JSON.stringify(info));
}
main().catch(e => { console.error(e.stack || e.message); process.exit(e.temporary ? 75 : 1); });
JS

export CAPTURE_URL="$URL"
export CAPTURE_DIR="$OUT"
export DEVTOOLS_PORT="$DEVTOOLS_PORT"
run_timed playwright node "$PROFILE/capture.mjs"
rc=$?
printf '[capture:exit] rc=%s\n' "$rc"
exit "$rc"
