#!/bin/bash
# ab.sh <call>: C# parts on and off, two runs each, taking turns.
cd ~/PaidLeavePD-Unity
ALL="--old-tasers --old-bodies --old-falls --old-cars --old-ground --old-hands --old-stride --old-walk --old-animals --old-flecks --old-breakables --old-faces --old-microFX --old-cameras"
for r in 1 2; do
 for s in "" "$ALL" --old-stride --old-walk --old-falls --old-hands --old-faces "--old-bodies"; do
  n=$(echo "x$s" | cut -c1-14 | tr -d ' '); [ "$s" = "$ALL" ] && n=ALL
  echo "$1 $n: $(EXTRA="$s" ./m-speed.sh ab $1 | grep average) $(grep -o 'DRAW middle [0-9.]* ms' logs/m-speed-ab.log)"
 done; done
