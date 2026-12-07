#!/usr/bin/env bash
# One command for browser playtests on Eric's Mac (much faster than the cloud browser).
# Usage: bash tools/mac-playtest.sh [smoke|e2e|firsthour|chaos|all]   (default: smoke)
#   smoke      5 short browser tests (boot, calls, a shift, saves, beta questions). A few minutes.
#   e2e        every browser test. Only needed before a friends wave.
# The Mac's own graphics chip draws the picture (PW_GPU=1). If every test fails at once with a
# blank picture, run it again with PW_GPU=0 in front: PW_GPU=0 bash tools/mac-playtest.sh
set -e
cd "$(dirname "$0")/.."
which=${1:-smoke}
export PW_GPU=${PW_GPU:-1}
echo "Stopping leftover game servers so tests use fresh code..."
pkill -f vite 2>/dev/null || true
pkill -f "@ci/server" 2>/dev/null || true
npm install --silent
npx playwright install chromium >/dev/null
case "$which" in
  smoke) npm run test:smoke ;;
  e2e) npm run test:e2e ;;
  firsthour) npm run firsthour ;;
  chaos) npm run chaos ;;
  all) npm run test:e2e; npm run firsthour; npm run chaos ;;
  *) echo "Pick one: smoke, e2e, firsthour, chaos or all"; exit 1 ;;
esac
echo "Done. Paste the last lines above into the Claude thread."
