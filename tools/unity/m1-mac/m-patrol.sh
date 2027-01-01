#!/bin/bash
R="$HOME/PaidLeavePD-Unity"; cd "$R"; G="$R/builds-m/Paid Leave PD Unity test.app/Contents/MacOS/Paid Leave PD Unity test"
"$G" -batchmode $EXTRA --story="$R/game/tools/unity/m1-mac/patrol.js" --speed="$R/logs/m-speed-$1.txt" -logFile "$R/logs/m-speed-$1.log" >/dev/null & p=$!
for i in $(seq 60); do kill -0 $p 2>/dev/null || break; sleep 1; done; kill $p 2>/dev/null && echo "gave up"; wait $p
echo "patrol [$EXTRA] $(tail -1 "logs/m-speed-$1.txt") $(grep -ho "DRAW middle [0-9.]*\|[0-9]* things on screen\|[0-9]* of [0-9]* things close by\|.*Exception.*" logs/m-speed-$1.log | tr '\n' ' ')"
