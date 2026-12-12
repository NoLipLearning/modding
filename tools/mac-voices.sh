#!/usr/bin/env bash
# One command to voice every new line on Eric's Mac (the cloud can't run the voice program).
# Usage, from the modding folder:   git pull && bash tools/mac-voices.sh
# It lists every line the game can say (a bot plays every call, so give it a while; it prints progress
# and saves as it goes, so stopping and rerunning picks up where it left off), makes the
# clips that are missing with Kokoro, and pushes them to their own branch for a Claude thread to
# merge. Your own recordings in voice/mine/ are never touched.
set -euo pipefail
cd "$(dirname "$0")/.."
branch="voices/$(date +%Y%m%d-%H%M)"
npm install --silent
echo "Listing every line the game can say (the slow part)..."
npm run voices
bash tools/make-voices.sh
git checkout -b "$branch"
git add content/voices content/dialogue packages/client/public/voice
if git diff --cached --quiet; then
  echo "Nothing new to voice. You're done."
  git checkout -
  exit 0
fi
git commit -m "Voice the new lines"
git push -u origin "$branch"
git checkout -
echo "Done. Tell the Claude thread: voices pushed to $branch"
