"""
Makes the short musical stings (plan S6): packages/client/public/sfx/sting_<name>.m4a.

Like the menu music, everything is synthesized from scratch (no samples, no outside recordings),
so the stings are ours to use anywhere, including a paid release. Same key (D minor) and sound
(soft pad, bell, a little room) as the menu loop, so they belong to it.

  shiftStart    a rising three-note bell call over a pad: clocking in
  callAccepted  two quick radio-ish blips and a low note: on your way
  clean         a resolved major chord with a bell on top: nobody died
  disaster      a sagging, detuned brass-ish fall with a thud: paperwork
  rankUp        a short fanfare that ends on a cheap cymbal: promoted, somehow

Usage: python3 tools/make-stings.py   (needs numpy, scipy and ffmpeg)
"""

import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
OUT = Path(__file__).resolve().parent.parent / "packages/client/public/sfx"
rng = np.random.default_rng(911)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def lowpass(x, f):
    return sosfilt(butter(2, f, "low", fs=SR, output="sos"), x)


def env(n, a, r):
    t = np.arange(n) / SR
    e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / r)
    return e


def bell(f, dur, vol=0.3):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = (np.sin(2 * np.pi * f * t) + 0.4 * np.sin(2 * np.pi * f * 2.76 * t) * np.exp(-t * 3)
         + 0.2 * np.sin(2 * np.pi * f * 5.4 * t) * np.exp(-t * 6))
    return vol * s * env(n, 0.003, dur / 3)


def pad(notes, dur, vol=0.12, cut=1800):
    n = int(dur * SR)
    t = np.arange(n) / SR
    s = np.zeros(n)
    for m in notes:
        for d in (-0.08, 0.0, 0.07):
            f = midi(m + d)
            s += 2 * ((t * f) % 1) - 1
    s = lowpass(s / (len(notes) * 3), cut)
    a = np.minimum(1, t / 0.12) * np.minimum(1, (dur - t) / 0.5).clip(0)
    return vol * s * a


def blip(f, dur=0.07, vol=0.25):
    n = int(dur * SR)
    t = np.arange(n) / SR
    return vol * np.sign(np.sin(2 * np.pi * f * t)) * env(n, 0.002, dur / 2)


def brass(m, dur, bend=0.0, vol=0.22):
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = midi(m) * 2 ** (bend * t / dur / 12)
    ph = 2 * np.pi * np.cumsum(f) / SR
    s = np.sign(np.sin(ph)) * 0.5 + np.sin(ph * 2) * 0.3
    s = lowpass(s, 1400)
    return vol * s * np.minimum(1, t / 0.04) * np.minimum(1, (dur - t) / 0.15).clip(0)


def thud(vol=0.6):
    n = int(0.4 * SR)
    t = np.arange(n) / SR
    return vol * np.sin(2 * np.pi * (70 - 40 * t) * t) * np.exp(-t * 12)


def cymbal(dur=1.2, vol=0.08):
    n = int(dur * SR)
    return vol * sosfilt(butter(2, 5000, "high", fs=SR, output="sos"), rng.standard_normal(n)) * env(n, 0.002, 0.35)


def room(x, wet=0.18):
    n = int(1.2 * SR)
    ir = rng.standard_normal(n) * np.exp(-np.arange(n) / SR / 0.35)
    ir = lowpass(ir, 4000)
    r = fftconvolve(x, ir)[: len(x)]
    return x + wet * r / (np.max(np.abs(r)) + 1e-9) * np.max(np.abs(x))


def place(buf, s, at):
    i = int(at * SR)
    buf[i : i + len(s)] += s[: len(buf) - i]


def make(name, total, parts):
    buf = np.zeros(int(total * SR))
    for s, at in parts:
        place(buf, s, at)
    buf = room(buf)
    fade = int(0.05 * SR)
    buf[-fade:] *= np.linspace(1, 0, fade)
    buf = 0.8 * buf / (np.max(np.abs(buf)) + 1e-9)
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "s.wav"
        wavfile.write(wav, SR, (buf * 32767).astype(np.int16))
        out = OUT / f"sting_{name}.m4a"
        subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ac", "1", "-b:a", "96k", str(out)], check=True)
        print(out.name)


D = 62  # D4
make("shiftStart", 2.4, [(pad([D - 12, D - 5, D], 2.4), 0), (bell(midi(D + 12), 1.2), 0.05),
                         (bell(midi(D + 17), 1.2), 0.3), (bell(midi(D + 21), 1.6), 0.55)])
make("callAccepted", 1.2, [(blip(1800), 0), (blip(1800), 0.11), (bell(midi(D), 1.0, 0.35), 0.24),
                           (pad([D - 12, D - 5], 0.9, 0.08), 0.24)])
make("clean", 2.6, [(pad([D - 12, D - 3, D + 2, D + 6], 2.6, 0.14, 2400), 0),
                    (bell(midi(D + 18), 1.8), 0.15), (bell(midi(D + 21), 1.8, 0.2), 0.45)])
make("disaster", 2.4, [(brass(D, 0.5), 0), (brass(D - 1, 0.5), 0.45), (brass(D - 2, 1.3, bend=-3), 0.9),
                       (thud(), 0.95)])
make("rankUp", 2.6, [(brass(D, 0.18), 0), (brass(D, 0.18), 0.2), (brass(D + 5, 0.18), 0.4),
                     (brass(D + 9, 1.1), 0.62), (pad([D - 7, D - 3, D], 1.6, 0.1), 0.62), (cymbal(), 0.62)])
