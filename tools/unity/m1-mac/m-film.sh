#!/bin/bash
# m-film.sh <builds folder> <name> <story file> [switches]: a whole film of a story, as an mp4 and its pictures.
R="$HOME/PaidLeavePD-Unity"; cd "$R"; rm -rf "film/$2"; G="$R/$1/Paid Leave PD Unity test.app/Contents/MacOS/Paid Leave PD Unity test"
"$G" -batchmode --bare --moving=1 --story="$3" --film="$R/film/$2" "${@:4}" -logFile "$R/logs/film-$2.log" >/dev/null & p=$!
for i in $(seq 100); do kill -0 $p 2>/dev/null || break; sleep 1; done; kill $p 2>/dev/null && echo "gave up"; wait $p
grep -E "Exception|TypeError|ReferenceError|styles missing" "logs/film-$2.log" | cut -c1-240 | sort | uniq -c | head -8
./ffmpeg -loglevel error -y -framerate 30 -i "film/$2/f%05d.jpg" -i "film/$2/sound.wav" -c:v libx264 -pix_fmt yuv420p -crf 20 -c:a aac -shortest "film/$2.mp4"; ls film/$2 | wc -l
