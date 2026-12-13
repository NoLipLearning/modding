"""Speaks game lines with Kokoro-82M (https://huggingface.co/hexgrad/Kokoro-82M, Apache-2.0).

Called by tools/make-voices.sh, which handles which lines need clips and encodes the results.
Reads one job per line on stdin, tab separated:  who  key  text  wav_path
and writes a 24 kHz mono WAV to wav_path for each. Prints one line per clip made.
"""

import sys

import numpy as np
import soundfile as sf
from kokoro import KPipeline

# One Kokoro voice per speaker, chosen for the role. A voice can also be a blend of several, written
# "am_michael:0.6,am_onyx:0.4" (the weights mix the voices' styles; they should add up to 1).
# The officer candidates for plan S3 (samples in /mnt/project-files/plans/voices/):
#   A tired and dry:        "am_michael:0.6,am_onyx:0.4"  speed 0.9
#   B eager rookie:         "am_puck:0.6,am_liam:0.4"     speed 1.08
#   C local-radio smooth:   "am_eric:0.5,am_adam:0.5"     speed 0.97
# Once Eric picks one, put it on "officer" below and run `bash tools/make-voices.sh --again`.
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


def style(pipe: KPipeline, spec: str):
    """A plain voice name, or a weighted blend of voices ("a:0.6,b:0.4") as one style."""
    if ":" not in spec:
        return spec
    mix = None
    for part in spec.split(","):
        name, weight = part.split(":")
        v = pipe.load_single_voice(name.strip()) * float(weight)
        mix = v if mix is None else mix + v
    return mix


def main() -> None:
    pipe = KPipeline(lang_code="a", repo_id="hexgrad/Kokoro-82M")
    try:  # say which chip is doing the work (an NVIDIA card is much faster than the CPU)
        import torch

        where = f"GPU ({torch.cuda.get_device_name(0)})" if torch.cuda.is_available() else "CPU"
        print(f"voice program is using the {where}", file=sys.stderr, flush=True)
    except Exception:
        pass
    styles: dict = {}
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
        if voice not in styles:
            styles[voice] = style(pipe, voice)
        parts = [
            np.asarray(audio)
            for _, _, audio in pipe(
                text, voice=styles[voice], speed=SPEEDS.get(who, 1.0)
            )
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
