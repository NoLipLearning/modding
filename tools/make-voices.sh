#!/usr/bin/env bash
# Makes the AI voice clips for every line in content/voices/lines.json with Kokoro-82M
# (https://huggingface.co/hexgrad/Kokoro-82M, Apache-2.0, so clips can ship in a paid release).
# Runs offline once the model is downloaded. Run from the repository root:
#   bash tools/make-voices.sh            make clips that don't exist yet (safe to stop and rerun)
#   bash tools/make-voices.sh --again    remake every clip (after changing a voice)
# Voices per speaker are set in tools/make-voices-kokoro.py.
# Clips go to packages/client/public/voice/ai/<who>/<file>.m4a (or .mp3 / .wav), then the clip
# list is rebuilt. Your own recordings in voice/mine/ are never touched and always win.
set -euo pipefail

AGAIN=0
[[ "${1:-}" == "--again" ]] && AGAIN=1
CACHE=".voices-cache"
OUT="packages/client/public/voice/ai"
WORK="$CACHE/kokoro-wav"
mkdir -p "$CACHE" "$OUT"
rm -rf "$WORK" && mkdir -p "$WORK"

# The voice program's own Python lives in .voices-cache/kvenv (bin/ on Mac and Linux, Scripts/ on Windows).
vpy() { if [[ -x "$CACHE/kvenv/Scripts/python.exe" ]]; then echo "$CACHE/kvenv/Scripts/python.exe"; else echo "$CACHE/kvenv/bin/python"; fi; }
PY="$(vpy)"
if [[ ! -x "$PY" ]] || ! "$PY" -c "import kokoro, soundfile" >/dev/null 2>&1; then
  echo "Installing the Kokoro voice program (one time, needs Python 3.10-3.12)..."
  if [[ ! -x "$PY" ]]; then
    # tools/windows-voices.ps1 hands over the Python it found in VOICES_PYTHON.
    PYBIN="${VOICES_PYTHON:-$(command -v python3.12 || command -v python3.11 || command -v python3.10 || command -v python3)}"
    "$PYBIN" -m venv "$CACHE/kvenv"
    PY="$(vpy)"
  fi
  "$PY" -m pip install --quiet --upgrade pip
  # Windows with an NVIDIA card: windows-voices.ps1 sets this so torch comes in its GPU build.
  if [[ -n "${VOICES_TORCH_INDEX:-}" ]]; then
    echo "Downloading the GPU voice engine (a few GB, one time)..."
    "$PY" -m pip install --quiet torch --index-url "$VOICES_TORCH_INDEX"
  fi
  "$PY" -m pip install --quiet "kokoro>=0.9" soundfile
fi

encode() { # wav in, finished clip out (prints the path)
  local wav="$1" base="$2"
  if command -v afconvert >/dev/null; then
    afconvert -f m4af -d aac -b 48000 -c 1 "$wav" "$base.m4a" && echo "$base.m4a" && return
  fi
  if command -v ffmpeg >/dev/null; then
    ffmpeg -loglevel error -y -i "$wav" -ac 1 -c:a aac -b:a 48k "$base.m4a" && echo "$base.m4a" && return
    ffmpeg -loglevel error -y -i "$wav" -ac 1 -b:a 48k "$base.mp3" && echo "$base.mp3" && return
  fi
  cp "$wav" "$base.wav" && echo "$base.wav"
}

# Pick the lines that need a clip and hand them to Kokoro in one go (the model loads once).
JOBS="$WORK/jobs.tsv"
: > "$JOBS"
n=0
while IFS=$'\t' read -r who key text; do
  dir="$OUT/$who"
  if [[ $AGAIN == 0 ]] && ls "$dir/$key".* >/dev/null 2>&1; then continue; fi
  printf '%s\t%s\t%s\t%s\n' "$who" "$key" "$text" "$WORK/$who--$key.wav" >> "$JOBS"
  n=$((n + 1))
done < <(node -e '
  const l = require("./content/voices/lines.json");
  for (const x of l) console.log([x.voice, x.key, x.text.replace(/\s+/g, " ")].join("\t"));
')

made=0
if [[ $n -gt 0 ]]; then
  echo "Speaking $n line(s) with Kokoro. Each clip is saved as soon as it is made, so you can stop"
  echo "(Ctrl+C) and run this again: it carries on from where it stopped."
  start=$(date +%s)
  # Kokoro prints who/key as it finishes each line; turn it into a finished clip right away.
  while IFS= read -r done_line; do
    [[ "$done_line" == */* ]] || continue
    who="${done_line%%/*}"
    key="${done_line#*/}"
    wav="$WORK/$who--$key.wav"
    [[ -f "$wav" ]] || continue
    dir="$OUT/$who"
    mkdir -p "$dir"
    rm -f "$dir/$key".*
    encode "$wav" "$dir/$key" >/dev/null
    rm -f "$wav"
    made=$((made + 1))
    if (( made % 10 == 0 || made == n )); then
      el=$(( $(date +%s) - start ))
      left=$(( el * (n - made) / made ))
      msg="clip $made of $n, about $(( (left + 59) / 60 )) min left"
      echo "$msg"
      echo "Making clips: $msg" > "$CACHE/progress.txt"
    fi
  done < <("$PY" tools/make-voices-kokoro.py < "$JOBS")
  if (( made < n )); then
    echo "The voice program stopped after $made of $n clips. Run this again to make the rest."
  fi
fi
rm -rf "$WORK"
echo "Made $made clip(s)."
echo "Making clips: done, made $made clip(s)." > "$CACHE/progress.txt"
node --import tsx tools/voices.ts --index
# How long each line lasts and where the voice sits in its clip (the game trims the silence when it plays).
if command -v ffmpeg >/dev/null 2>&1; then
  node --import tsx tools/line-lengths.ts
else
  echo "ffmpeg is not installed, so the new clips were not measured. Install it (brew install ffmpeg) and run: npm run line-lengths"
fi
