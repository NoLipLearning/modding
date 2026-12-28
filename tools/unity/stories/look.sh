#!/bin/bash
# look.sh <film.mp4> [every so many seconds]: its numbers, how loud it is, and a sheet of its pictures beside it.
cd ~/PaidLeavePD-Unity; ./ffmpeg -hide_banner -nostats -i "$1" -af ebur128=peak=true -f null - 2>&1 | grep -E "Stream|Duration|^frame=|    I:|Peak:" | tail -8
W=${3:-480}; ./ffmpeg -loglevel error -y -i "$1" -vf "fps=1/${2:-1},scale=$W:-2,tile=5x4,format=yuvj420p" -frames:v 1 "${1%.mp4}.jpg"
