#!/usr/bin/env bash
# One command for long browser playtests on Eric's Mac (much faster than the cloud browser).
# Usage: bash tools/mac-playtest.sh [e2e|firsthour|chaos|all]   (default: e2e)
set -e
cd "$(dirname "$0")/.."
which=${1:-e2e}
echo "Stopping leftover game servers so tests use fresh code..."
pkill -f vite 2>/dev/null || true
pkill -f "@ci/server" 2>/dev/null || true
npm install --silent
npx playwright install chromium >/dev/null
case "$which" in
  e2e) npm run test:e2e -- --trace off ;;
  firsthour) npm run firsthour ;;
  chaos) npm run chaos ;;
  all) npm run test:e2e -- --trace off; npm run firsthour; npm run chaos ;;
  *) echo "Pick one: e2e, firsthour, chaos or all"; exit 1 ;;
esac
echo "Done. Paste the last lines above into the Claude thread."
