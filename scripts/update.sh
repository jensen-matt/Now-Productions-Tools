#!/bin/bash
# Pull the latest code, rebuild the front-ends, and restart the pm2 server.
# Usage: ./scripts/update.sh [pm2-process-name]
# Find your process name with: pm2 list

set -euo pipefail

PM2_NAME="${1:-nowprod-tools}"
SCRIPT_PATH="$(cd "$(dirname "$0")" && pwd)/$(basename "$0")"

# Run from the repo root no matter where the script is called from.
cd "$(dirname "$0")/.."

# pm2/node installed via Homebrew or nvm may not be on PATH in non-login shells.
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.nvm/versions/node/$(ls "$HOME/.nvm/versions/node" 2>/dev/null | tail -1)/bin:$PATH"

if [ -z "${UPDATE_SH_PULLED:-}" ]; then
	echo "→ Pulling latest changes..."
	git pull --ff-only
	# git pull replaces this file rather than editing it, so bash would keep
	# running the old copy and miss any new steps. Restart as the new copy.
	UPDATE_SH_PULLED=1 exec bash "$SCRIPT_PATH" "$@"
fi

echo "→ Installing dependencies..."
npm install --no-audit --no-fund

echo "→ Building apps..."
npm run app:build
npm run graphics:build
npm run teleprompter:build
npm run opening-title:build

echo "→ Restarting pm2 process '$PM2_NAME'..."
if pm2 describe "$PM2_NAME" > /dev/null 2>&1; then
	pm2 restart "$PM2_NAME"
else
	echo "No pm2 process named '$PM2_NAME'. Current processes:"
	pm2 list
	echo "Re-run with the right name: ./scripts/update.sh <name>"
	exit 1
fi

echo "✓ Done."
