"""Makes the hit, fall, crash and siren sounds in packages/client/public/sfx/ (Dec 25).

Mixes free CC0 recordings from OpenGameArt (listed in docs/asset-licenses.md) with noise and tones made here.
Usage: python3 -I tools/make-hit-sounds.py FOLDER   where FOLDER holds the unpacked packs:
  a/ sfx_breaking_and_falling.zip   b/ water-splash-slime-sfx.zip   c/ 100-CC0-SFX_0.zip   d/ swishes.zip
  and qubodup-crash.ogg next to them. Then: npm run sounds
"""

import glob
import os
import subprocess
import sys

import numpy as np

SR = 44100
SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../packages/client/public/sfx")


def load(path):
    raw = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", path, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"], capture_output=True, check=True
    ).stdout
    x = np.frombuffer(raw, np.float32).astype(float)
    return x / (abs(x).max() + 1e-9)


def find(folder, name):
    hits = [p for p in glob.glob(f"{SRC}/{folder}/**/{name}.*", recursive=True) if "/._" not in p and "__MACOSX" not in p]
    return load(sorted(hits)[0])


A = lambda n: find("a", f"bfh1_{n}")
B = lambda n: find("b", n)
C = lambda n: find("c", n)
D = lambda n: find("d", n)


def pitch(x, r):
    return np.interp(np.arange(int(len(x) / r)) * r, np.arange(len(x)), x)


def band(x, lo=None, hi=None):
    f = np.fft.rfftfreq(len(x), 1 / SR)
    s = np.fft.rfft(x)
    if hi:
        s = s / np.sqrt(1 + (f / hi) ** 4)
    if lo:
        s = s * np.sqrt((f / lo) ** 4 / (1 + (f / lo) ** 4))
    return np.fft.irfft(s, len(x))


def mix(seconds, *parts):
    y = np.zeros(int(seconds * SR))
    for x, at, gain in parts:
        i = int(at * SR)
        n = min(len(x), len(y) - i)
        y[i : i + n] += x[:n] * gain
    return y


def save(name, y, peak=0.7):
    y = band(y, lo=45)
    fade = int(0.08 * SR)
    y[-fade:] *= np.linspace(1, 0, fade)
    y = np.tanh(y / abs(y).max() * 1.5)
    y = y / abs(y).max() * peak
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-c:a", "aac", "-b:a", "80k", f"{OUT}/{name}.m4a"],
        input=y.astype(np.float32).tobytes(),
        check=True,
    )


rng = np.random.default_rng(12)
thuds = [load(f"{OUT}/thud_{i}.m4a") for i in (1, 2, 3)]

# A bin going over: the body, the sheet metal, and the lid spinning itself still.
for n, (r, lid) in enumerate([(1.0, 1.25), (0.9, 1.12)], 1):
    parts = [(thuds[n - 1], 0, 0.8), (pitch(C("metal_09"), 0.8 * r), 0, 0.8), (pitch(A("metal_falling_01"), 0.85 * r), 0.1, 0.6)]
    for i, t in enumerate([0.75, 1.0, 1.18, 1.31, 1.4, 1.47, 1.53]):
        parts.append((pitch(C("pot_02"), lid + i * 0.02), t * (1.06 - 0.06 * n), 0.4 * 0.8**i))
    save(f"fallBin_{n}", mix(2.1, *parts))
# Onto a car: a big hollow panel, then the springs.
for n, r in enumerate((1.0, 0.88), 1):
    save(
        f"fallCar_{n}",
        mix(1.3, (thuds[n], 0, 0.8), (pitch(C("slam_07"), 0.75 * r), 0, 0.9), (pitch(C("metal_08"), 0.8 * r), 0.02, 0.8), (pitch(C("spring_01"), 1.1 * r), 0.16, 0.3)),
    )
# Into a chain-link fence: the mesh takes them and shakes itself out.
for n in (1, 2):
    parts = [(thuds[3 - n], 0, 0.55), (pitch(C("spring_09"), 0.74 + 0.08 * n), 0, 0.45)]
    t = 0.02
    for i in range(15):
        parts.append((pitch(A(["metal_falling_04", "metal_falling_05", "metal_falling_03", "metal_hit_03"][(i + n) % 4]), rng.uniform(0.7, 1.05)), t, 0.5 * 0.85**i))
        t += rng.uniform(0.03, 0.09)
    save(f"fallFence_{n}", mix(1.6, *parts))
# Into water.
save("fallWater_1", mix(2.0, (thuds[0], 0, 0.3), (pitch(B("splash_04"), 0.85), 0, 0.9), (pitch(B("splash_05"), 0.9), 0.06, 0.7), (B("splash_11"), 0.35, 0.4), (pitch(B("bubble_01"), 0.9), 1.05, 0.4)))


def whoosh(seed, low):
    n = int(0.3 * SR)
    t = np.linspace(0, 1, n)
    x = np.random.default_rng(seed).normal(size=n)
    y = np.zeros(n)
    for c in range(7):
        fc = low + c * 260
        y += band(x, fc * 0.8, fc * 1.25) * np.exp(-(((t - (0.2 + 0.09 * c)) / 0.17) ** 2))
    y *= np.sin(np.pi * t) ** 1.3
    return y / abs(y).max()


for n, (seed, low, sw) in enumerate([(3, 300, 0.75), (5, 260, 0.68), (8, 350, 0.82)], 1):
    save(f"swing_{n}", mix(0.42, (whoosh(seed, low), 0, 0.8), (pitch(D("swish-9"), sw), 0.08, 0.4)), 0.5)
# A fist that lands: a low knock under the slap, so it is felt.
for n, r in enumerate((0.9, 0.82, 0.98), 1):
    t = np.arange(int(0.16 * SR)) / SR
    knock = np.sin(2 * np.pi * np.cumsum(95 * r - 260 * t) / SR) * np.exp(-t * 26)
    save(f"punch_{n}", mix(0.5, (pitch(thuds[n - 1], r), 0, 1.0), (pitch(C("slam_04"), 1.1 * r), 0, 0.4), (knock, 0, 0.7)), 0.8)
# One car into something hard: the hit, the panels folding, glass, and a piece coming off late.
crash = load(f"{SRC}/qubodup-crash.ogg")
for n, r in enumerate((1.0, 0.9), 1):
    save(
        f"carCrash_{n}",
        mix(2.2, (pitch(crash, r), 0, 1.0), (pitch(C("slam_07"), 0.6 * r), 0, 0.8), (pitch(A("metal_falling_01"), 0.7 * r), 0.08, 0.5), (A("glass_breaking_01"), 0.05, 0.4), (pitch(A("glass_falling_01"), r), 0.4, 0.3), (pitch(A("metal_falling_02"), 0.8 * r), 0.7, 0.25)),
        0.8,
    )
# The siren: one wail, 4.2 s, that joins onto itself. A wav, because m4a leaves a gap where a loop joins.
sr = 16000
t = np.arange(int(4.2 * sr)) / sr
f = 560 + 470 * (1 - abs(t / 4.2 * 2 - 1)) ** 0.8
f *= round(f.sum() / sr) / (f.sum() / sr)
ph = 2 * np.pi * np.cumsum(f) / sr
y = np.tanh(1.6 * sum(np.sin(ph * k) / k**1.15 for k in range(1, 7)))
s, fr = np.fft.rfft(y), np.fft.rfftfreq(len(y), 1 / sr)
y = np.fft.irfft(s * np.sqrt((fr / 420) ** 4 / (1 + (fr / 420) ** 4)) / np.sqrt(1 + (fr / 3000) ** 4), len(y))
y = y / abs(y).max() * 0.7
subprocess.run(
    ["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(sr), "-i", "-", "-map_metadata", "-1", f"{OUT}/siren.wav"],
    input=y.astype(np.float32).tobytes(),
    check=True,
)
