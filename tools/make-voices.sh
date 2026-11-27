#!/usr/bin/env bash
# Makes the AI voice clips for every line in content/voices/lines.json, with the free Piper voice
# program (runs offline once its voices are downloaded). Run from the repository root:
#   bash tools/make-voices.sh            make clips that don't exist yet
#   bash tools/make-voices.sh --again    remake every clip (after changing a voice below)
# Clips go to packages/client/public/voice/ai/<who>/<file>.m4a (or .mp3 / .wav), then the clip
# list is rebuilt. Your own recordings in voice/mine/ are never touched and always win.
set -euo pipefail

# One Piper voice per speaker (https://huggingface.co/rhasspy/piper-voices). macOS ships bash 3,
# so these are functions rather than lookup tables.
WHO="dispatch officer driver civilian narrator"
voice_of() {
  case "$1" in
    dispatch) echo "en/en_US/amy/medium/en_US-amy-medium" ;;
    officer) echo "en/en_US/ryan/medium/en_US-ryan-medium" ;;
    driver) echo "en/en_US/joe/medium/en_US-joe-medium" ;;
    civilian) echo "en/en_US/kristin/medium/en_US-kristin-medium" ;;
    narrator) echo "en/en_US/norman/medium/en_US-norman-medium" ;;
  esac
}
# Speaking speed per speaker (below 1 is faster).
speed_of() {
  case "$1" in
    officer) echo 0.85 ;;
    civilian) echo 0.9 ;;
    narrator) echo 1.05 ;;
    *) echo 0.95 ;;
  esac
}

AGAIN=0
[[ "${1:-}" == "--again" ]] && AGAIN=1
CACHE=".voices-cache"
OUT="packages/client/public/voice/ai"
mkdir -p "$CACHE/models" "$OUT"

if [[ ! -x "$CACHE/venv/bin/python" ]]; then
  echo "Installing the Piper voice program (one time)..."
  python3 -m venv "$CACHE/venv"
  "$CACHE/venv/bin/pip" install --quiet --upgrade pip
  "$CACHE/venv/bin/pip" install --quiet piper-tts
fi
PY="$CACHE/venv/bin/python"

for who in $WHO; do
  m="$(voice_of "$who")"
  f="$CACHE/models/$(basename "$m").onnx"
  if [[ ! -s "$f" ]]; then
    echo "Downloading the $who voice..."
    curl -fsSL "https://huggingface.co/rhasspy/piper-voices/resolve/main/$m.onnx" -o "$f"
    curl -fsSL "https://huggingface.co/rhasspy/piper-voices/resolve/main/$m.onnx.json" -o "$f.json"
  fi
done

encode() { # wav in, finished clip out (prints the path)
  local wav="$1" base="$2"
  if command -v afconvert >/dev/null; then
    afconvert -f m4af -d aac -b 48000 -c 1 "$wav" "$base.m4a" && echo "$base.m4a" && return
  fi
  if command -v ffmpeg >/dev/null; then
    ffmpeg -loglevel error -y -i "$wav" -ac 1 -b:a 48k "$base.mp3" && echo "$base.mp3" && return
  fi
  cp "$wav" "$base.wav" && echo "$base.wav"
}

made=0
while IFS=$'\t' read -r who key text; do
  dir="$OUT/$who"
  mkdir -p "$dir"
  if [[ $AGAIN == 0 ]] && ls "$dir/$key".* >/dev/null 2>&1; then continue; fi
  rm -f "$dir/$key".*
  model="$CACHE/models/$(basename "$(voice_of "$who")").onnx"
  tmp="$CACHE/line.wav"
  printf '%s\n' "$text" | "$PY" -m piper --model "$model" --length_scale "$(speed_of "$who")" --output_file "$tmp" >/dev/null 2>&1 \
    || printf '%s\n' "$text" | "$PY" -m piper -m "$model" --length-scale "$(speed_of "$who")" -f "$tmp" >/dev/null
  encode "$tmp" "$dir/$key" >/dev/null
  made=$((made + 1))
done < <(node -e '
  const l = require("./content/voices/lines.json");
  for (const x of l) console.log([x.voice, x.key, x.text.replace(/\s+/g, " ")].join("\t"));
')
echo "Made $made clip(s)."
npm run --silent voices -- --index
