#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
address=http://127.0.0.1:5187/

function orbit_rally_ready() {
  curl --silent --fail --max-time 1 "${address}health" | grep -q '"game":"orbit-rally"'
}

if orbit_rally_ready; then
  open "$address"
  exit 0
fi

if ! command -v node >/dev/null; then
  echo "Install Node.js 22.12 or newer, then reopen this file."
  exit 1
fi
if [[ ! -f build/server.mjs || ! -f dist/index.html ]]; then
  [[ -d node_modules/vite && -d node_modules/ws ]] || npm ci
  npm run build
fi
echo "Keep this terminal open while you race. Press Control+C here to stop."
(
  for attempt in {1..40}; do
    if orbit_rally_ready; then
      open "$address"
      exit 0
    fi
    sleep 0.15
  done
) &
exec node build/server.mjs --host 127.0.0.1 --port 5187
