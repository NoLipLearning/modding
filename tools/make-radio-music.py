"""
Makes the car radio's songs (plan S6): packages/client/public/sfx/radio_<name>.m4a, 44 s each.

Synthesized from scratch like the menu music and the stings (no samples, no outside recordings),
so they are ours to use anywhere, including a paid release. Two moods for KPLD:

  lounge   slow electric-piano chords, a walking bass and brushed drums (late-night, smoky)
  oldies   a bouncy organ, a plucked bass and a backbeat snare (the station's "classic hits")

Usage: python3 tools/make-radio-music.py   (needs numpy, scipy and ffmpeg)
"""

import subprocess
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, sosfilt

SR = 44100
LEN = 44.0
OUT = Path(__file__).resolve().parent.parent / "packages/client/public/sfx"
rng = np.random.default_rng(881)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def lp(x, f):
    return sosfilt(butter(2, f, "low", fs=SR, output="sos"), x)


def hp(x, f):
    return sosfilt(butter(2, f, "high", fs=SR, output="sos"), x)


def tone(f, dur, decay, kind="sine", vol=0.2):
    n = int(dur * SR)
    t = np.arange(n) / SR
    if kind == "epiano":
        s = np.sin(2 * np.pi * f * t + 0.8 * np.sin(2 * np.pi * f * 1.0 * t) * np.exp(-t * 4))
    elif kind == "organ":
        s = sum(a * np.sin(2 * np.pi * f * m * t) for m, a in ((1, 1), (2, 0.5), (3, 0.3), (4, 0.15)))
        s *= 1 + 0.15 * np.sin(2 * np.pi * 6 * t)
    elif kind == "pluck":
        s = np.sign(np.sin(2 * np.pi * f * t)) * 0.4 + np.sin(2 * np.pi * f * t)
        s = lp(s, 900)
    else:
        s = np.sin(2 * np.pi * f * t)
    e = np.minimum(1, t / 0.005) * np.exp(-t / decay)
    if kind == "organ":
        e = np.minimum(1, t / 0.01) * np.minimum(1, (dur - t) / 0.03).clip(0)
    return vol * s * e


def noise_hit(dur, decay, lo, hi, vol):
    n = int(dur * SR)
    s = hp(lp(rng.standard_normal(n), hi), lo)
    return vol * s * np.exp(-np.arange(n) / SR / decay)


def kick(vol=0.5):
    n = int(0.3 * SR)
    t = np.arange(n) / SR
    return vol * np.sin(2 * np.pi * (90 - 50 * t) * t) * np.exp(-t * 14)


def put(buf, s, at):
    i = int(at * SR)
    if i >= len(buf):
        return
    buf[i : i + len(s)] += s[: len(buf) - i]


def finish(name, buf):
    buf = lp(buf, 9000)
    fade = int(0.8 * SR)
    buf[:4410] *= np.linspace(0, 1, 4410)
    buf[-fade:] *= np.linspace(1, 0, fade)
    buf = 0.85 * buf / (np.max(np.abs(buf)) + 1e-9)
    with tempfile.TemporaryDirectory() as d:
        wav = Path(d) / "m.wav"
        wavfile.write(wav, SR, (buf * 32767).astype(np.int16))
        out = OUT / f"radio_{name}.m4a"
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ac", "1", "-b:a", "64k", str(out)],
            check=True,
        )
        print(out.name)


def lounge():
    bpm = 84
    beat = 60 / bpm
    buf = np.zeros(int(LEN * SR))
    # ii - V - I - vi in F, each chord a bar.
    chords = [[55, 58, 62, 65], [60, 64, 67, 70], [53, 57, 60, 64], [62, 65, 69, 72]]
    roots = [43, 48, 41, 50]
    bar = 0
    t = 0.0
    while t < LEN:
        c = chords[bar % 4]
        for b in (0, 2.5):
            for m in c:
                put(buf, tone(midi(m), beat * 2, 0.9, "epiano", 0.07), t + b * beat + rng.uniform(0, 0.015))
        walk = [roots[bar % 4], roots[bar % 4] + 4, roots[bar % 4] + 7, roots[(bar + 1) % 4] - 1]
        for i, m in enumerate(walk):
            put(buf, tone(midi(m), beat, 0.35, "pluck", 0.2), t + i * beat)
        for i in range(4):
            put(buf, noise_hit(beat, 0.18, 2000, 7000, 0.03), t + i * beat)
            if i % 2:
                put(buf, noise_hit(0.2, 0.08, 1500, 6000, 0.06), t + i * beat)
        bar += 1
        t += 4 * beat
    finish("lounge", buf)


def oldies():
    bpm = 124
    beat = 60 / bpm
    buf = np.zeros(int(LEN * SR))
    # I - vi - IV - V in G.
    chords = [[55, 59, 62], [52, 55, 59], [48, 52, 55], [50, 54, 57]]
    roots = [43, 40, 36, 38]
    melody = [74, 71, 72, 74, 76, 74, 71, 67, 69, 71, 72, 71, 69, 67, 66, 67]
    bar = 0
    t = 0.0
    while t < LEN:
        c = chords[bar % 4]
        for i in range(4):
            # Organ stabs on the off-beats.
            for m in c:
                put(buf, tone(midi(m + 12), beat * 0.4, 1, "organ", 0.045), t + (i + 0.5) * beat)
            put(buf, tone(midi(roots[bar % 4] + (7 if i % 2 else 0)), beat * 0.9, 0.25, "pluck", 0.22), t + i * beat)
            put(buf, kick(0.45), t + i * beat) if i % 2 == 0 else put(buf, noise_hit(0.25, 0.09, 900, 5000, 0.12), t + i * beat)
            put(buf, noise_hit(0.05, 0.02, 6000, 12000, 0.03), t + (i + 0.5) * beat)
        if bar % 8 >= 4:
            for i in range(4):
                put(buf, tone(midi(melody[(bar % 4) * 4 + i]), beat * 0.95, 1, "organ", 0.06), t + i * beat)
        bar += 1
        t += 4 * beat
    finish("oldies", buf)


lounge()
oldies()
