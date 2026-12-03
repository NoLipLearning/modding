"""Speaks game lines with Kokoro-82M (https://huggingface.co/hexgrad/Kokoro-82M, Apache-2.0).

Called by tools/make-voices.sh, which handles which lines need clips and encodes the results.
Reads one job per line on stdin, tab separated:  who  key  text  wav_path
and writes a 24 kHz mono WAV to wav_path for each. Prints one line per clip made.
"""

import sys

import numpy as np
import soundfile as sf
from kokoro import KPipeline

# One Kokoro voice per speaker, chosen for the role.
VOICES = {
    "officer": "am_michael",  # calm, firm
    "dispatch": "af_sarah",  # flat, professional
    "driver": "am_fenrir",
    "civilian": "af_bella",
    "medic": "am_eric",
    "narrator": "am_onyx",
}
# Speaking speed per speaker (1.0 is normal, above 1 is faster).
SPEEDS = {"officer": 0.95}
FALLBACK_VOICE = "am_adam"
RATE = 24000


def main() -> None:
    pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    made = 0
    for raw in sys.stdin:
        raw = raw.rstrip("\n")
        if not raw:
            continue
        who, key, text, wav = raw.split("\t", 3)
        voice = VOICES.get(who)
        if voice is None:
            voice = FALLBACK_VOICE
            print(f"note: no voice set for speaker '{who}', using {voice}", file=sys.stderr)
        parts = [
            np.asarray(audio)
            for _, _, audio in pipe(text, voice=voice, speed=SPEEDS.get(who, 1.0))
            if audio is not None
        ]
        if not parts:
            print(f"error: no audio for {who}/{key}", file=sys.stderr)
            sys.exit(1)
        gap = np.zeros(int(RATE * 0.12), dtype=np.float32)
        joined = parts[0]
        for p in parts[1:]:
            joined = np.concatenate([joined, gap, p])
        sf.write(wav, joined, RATE)
        made += 1
        print(f"{who}/{key}", flush=True)


if __name__ == "__main__":
    main()
