#!/usr/bin/env bash
# One command to voice every new line on Eric's Mac (the cloud can't run the voice program).
# Usage, from the modding folder:   bash tools/mac-voices.sh
#
# What it does, start to finish:
#   1. gets the latest game from GitHub (the game branch, whatever branch you were on)
#   2. uses the line list that comes with the game (--relist remakes it by playing every call: slow)
#   3. makes a clip for each line that has none (also saved as it goes)
#   4. commits ONLY the voice files to a new branch, pushes it and opens the pull request page
#   5. puts you back on the branch you started on
# Check how far along it is any time, from another Terminal window:   npm run voices:status
# Your own recordings in voice/mine/ are never touched.
set -euo pipefail
cd "$(dirname "$0")/.."

GAME="claude/practical-edison-bwcrqu"
REPO="NoLipLearning/modding"
branch="voices/$(date +%Y%m%d-%H%M)"
# The only files this run may commit.
VOICE_FILES=(content/voices packages/client/public/voice content/dialogue/lineLengths.json)

start_branch="$(git rev-parse --abbrev-ref HEAD)"
# Your own unsaved edits stay safe: they are put aside now and put back at the end.
stashed=0
if [[ -n "$(git status --porcelain --untracked-files=no)" ]]; then
  git stash push --quiet -m "put aside by mac-voices.sh" && stashed=1
  echo "Put your unsaved edits aside; they come back at the end."
fi
back() {
  # npm can rewrite package-lock.json; drop that so switching back and pulling later never trips on it.
  git checkout --quiet -- package-lock.json 2>/dev/null || true
  git checkout --quiet "$start_branch" 2>/dev/null || true
  if [[ $stashed == 1 ]]; then git stash pop --quiet || echo "Your put-aside edits are in: git stash list"; fi
}
trap back EXIT

echo "1/4 Getting the latest game..."
git fetch --quiet origin "$GAME"
git checkout --quiet -B "$branch" "origin/$GAME"
npm ci --silent || npm install --silent

# The line list (content/voices/lines.json) comes with the game, so this skips straight to the clips.
# Add --relist to make the list again by playing every call (slow; only after big dialogue changes).
if [[ " $* " == *" --relist "* ]]; then
  echo "2/4 Listing every line the game can say (the slow part; Ctrl+C is safe, rerun to resume)..."
  npm run --silent voices
else
  echo "2/4 Using the line list that came with the game (add --relist to remake it)."
fi

echo "3/4 Making clips for lines that have none..."
bash tools/make-voices.sh
npm run --silent voices:status

echo "4/4 Saving the voice files to GitHub..."
git add -- "${VOICE_FILES[@]}"
if git diff --cached --quiet; then
  echo "Nothing new to voice. You're done."
  exit 0
fi
git commit --quiet -m "Voice the new lines"
git push --quiet -u origin "$branch"
url="https://github.com/$REPO/compare/$GAME...$branch?expand=1"
if command -v gh >/dev/null && gh pr create --repo "$REPO" --base "$GAME" --head "$branch" \
  --title "Voice the new lines" --body "Made by tools/mac-voices.sh." >/dev/null 2>&1; then
  echo "Done. Pull request opened for $branch. Tell the Claude thread: voices are up."
else
  echo "Done. Pushed $branch. Opening the page to create the pull request..."
  open "$url" 2>/dev/null || echo "Open this page: $url"
fi
