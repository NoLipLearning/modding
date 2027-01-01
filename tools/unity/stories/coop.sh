#!/bin/bash
# coop.sh [coop|street|talk|friends]: a co-op server on this computer and two copies of the finished game that play one call together.
# GUEST=browser: the guest plays the browser game, in Chrome.
R="$HOME/PaidLeavePD-Unity"; cd "$R"; P=8790; N="${1:-coop}"; T="$R/feed/coop"; rm -rf film/coop-host film/coop-guest "$T"; mkdir -p "$T"
G="$R/builds/Paid Leave PD Unity test.app/Contents/MacOS/Paid Leave PD Unity test"
(cd game/packages/server && exec env -u GITHUB_TOKEN -u GITHUB_REPO PORT=$P npx tsx src/main.ts) > logs/coop-server.log 2>&1 & S=$!
trap 'pkill -P $S 2>/dev/null; kill $S 2>/dev/null' EXIT
for i in $(seq 20); do grep -q "co-op server" logs/coop-server.log && break; sleep 0.5; done; head -3 logs/coop-server.log
one() { { echo "var room = $2, server = 'ws://127.0.0.1:$P/ws';"; cat game/tools/unity/stories/$N.js; } > "$T/$1.js"
  "$G" -batchmode --live --hum=$([ $1 = host ] && echo 440 || echo 620) --story="$T/$1.js" --film="$R/film/coop-$1" -logFile "$R/logs/coop-$1.log" >/dev/null & }
rm -f logs/coop-host.log; one host null; H=$!
for i in $(seq 40); do C=$(sed -n 's/.*STORY {"code":"\([A-Z]*\)"}.*/\1/p' logs/coop-host.log 2>/dev/null | head -1); [ -n "$C" ] && break; sleep 0.5; done
echo "code $C"
if [ "$GUEST" = browser ]; then (cd game && CHANNEL=chrome ROOM=$C SERVER=ws://127.0.0.1:$P/ws exec node tools/unity/stories/browser.mjs $N "$R/film/coop-guest") > logs/coop-guest.log 2>&1 & U=$!
else one guest "'$C'"; U=$!; fi
for i in $(seq 60); do kill -0 $H 2>/dev/null || kill -0 $U 2>/dev/null || break; sleep 1; done; kill $H $U 2>/dev/null && echo "gave up"
grep -i report logs/coop-server.log; for w in host guest; do echo "== $w"; grep -E "Exception|rror:|STORY|styles" logs/coop-$w.log | cut -c1-400 | uniq -c | head -20; done
python3 tile.py "film/$N.jpg" 5 film/coop-host/*.jpg film/coop-guest/*.jpg
