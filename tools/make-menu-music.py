"""
Makes the main menu music: packages/client/public/sfx/menuMusic.m4a.

Everything here is synthesized from scratch (no samples, no outside recordings), so the track is
ours to use anywhere, including a paid release.

A dark, slow "night shift" loop in D minor at 84 BPM: a wide synth pad, a pulsing bass that ducks
under the kick, a lonely bell line, half-time drums with a big room, and a faint bed of radio
static. 32 bars (about 91 s). The reverb tail at the end is folded back onto the start, so it
loops with no seam.

Usage: python3 tools/make-menu-music.py   (needs numpy, scipy and ffmpeg)
"""

import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
BPM = 84
BEAT = 60 / BPM
BARS = 32
LOOP_S = BARS * 4 * BEAT
TAIL_S = 6.0
N = int(round(LOOP_S * SR))
TOTAL = N + int(TAIL_S * SR)
OUT = Path(__file__).resolve().parent.parent / "packages/client/public/sfx/menuMusic.m4a"

rng = np.random.default_rng(1312)


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def at(beat):
    return int(round(beat * BEAT * SR))


def lowpass(x, f, order=2):
    return sosfilt(butter(order, f, "low", fs=SR, output="sos"), x)


def highpass(x, f, order=2):
    return sosfilt(butter(order, f, "high", fs=SR, output="sos"), x)


def bandpass(x, lo, hi, order=2):
    return sosfilt(butter(order, [lo, hi], "band", fs=SR, output="sos"), x)


def saw(freq, n, phase=0.0):
    t = np.arange(n) / SR
    return 2 * ((freq * t + phase) % 1.0) - 1


def adsr(n, a, d, s, r):
    """Envelope n samples long: attack, decay to sustain level s, release at the end (seconds)."""
    env = np.full(n, s, dtype=float)
    na, nd, nr = int(a * SR), int(d * SR), int(r * SR)
    na = min(na, n)
    env[:na] = np.linspace(0, 1, na, endpoint=False)
    nd = min(nd, n - na)
    env[na : na + nd] = np.linspace(1, s, nd, endpoint=False)
    nr = min(nr, n)
    env[n - nr :] *= np.linspace(1, 0, nr)
    return env


def place(buf, x, start):
    end = min(len(buf), start + len(x))
    if end > start:
        buf[start:end] += x[: end - start]


def stereo():
    return np.zeros((2, TOTAL))


def reverb_ir(seconds, damp_hz, seed):
    r = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    decay = np.exp(-6.9 * t / seconds)
    ir = np.zeros((2, n))
    for c in range(2):
        noise = r.standard_normal(n) * decay
        ir[c] = lowpass(noise, damp_hz)
        # A few early reflections, different per side for width.
        for k in range(6):
            ir[c, int(r.uniform(0.008, 0.06) * SR)] += r.uniform(0.3, 0.7) * (1 if k % 2 else -1)
    ir /= np.sqrt((ir**2).sum(axis=1, keepdims=True))
    return ir


def reverb(x, ir, wet):
    out = np.zeros_like(x)
    for c in range(2):
        out[c] = fftconvolve(x[c], ir[c])[: x.shape[1]]
    return x * (1 - wet) + out * wet


def delay(x, beats, feedback, taps=5, pingpong=True):
    out = x.copy()
    step = at(beats)
    g = 1.0
    for k in range(1, taps + 1):
        g *= feedback
        src = x[::-1] if (pingpong and k % 2) else x
        out[:, step * k :] += src[:, : TOTAL - step * k] * g
    return out


# --- Arrangement ----------------------------------------------------------------------------
# Two bars per chord: Dm, Bb, Gm, A (the first A bar is a sus4). Repeats four times.
CHORDS = [
    ([50, 53, 57, 62], 38),
    ([46, 53, 58, 62], 34),
    ([43, 50, 55, 58], 31),
    ([45, 52, 57, 61], 33),
]


def chord_at(bar):
    return CHORDS[(bar // 2) % 4]


# Sections (bars, 0-based): intro 0-7, build 8-15, full 16-27, breakdown 28-31.
def section(bar):
    if bar < 8:
        return "intro"
    if bar < 16:
        return "build"
    if bar < 28:
        return "full"
    return "down"


# --- Pad --------------------------------------------------------------------------------------
pad = stereo()
for bar in range(0, BARS, 2):
    notes, _ = chord_at(bar)
    # (note, from beat, to beat) inside the two bars. The A chord starts as a sus4 (D over A) and
    # resolves to C# on its second bar.
    parts = [(x, 0, 8) for x in notes]
    if bar % 8 == 6:
        parts = [(x, 0, 8) for x in notes if x != 61] + [(62, 0, 4.3), (61, 4, 8)]
    start = at(bar * 4)
    bright = 900 if section(bar) == "full" else 620
    for ci, ch in enumerate((-1, 1)):
        voice = np.zeros(at(8) + int(1.6 * SR))
        for note, b0, b1 in parts:
            n = at(b1 - b0) + int(1.6 * SR)
            env = adsr(n, 1.4 if b0 == 0 else 0.5, 1.0, 0.85, 1.6)
            tone = np.zeros(n)
            for det in (-0.11, 0.0, 0.12):
                f = midi(note) * 2 ** ((det * ch + rng.uniform(-0.03, 0.03)) / 12)
                tone += saw(f, n, rng.uniform())
            place(voice, tone * env, at(b0))
        voice = lowpass(voice, bright, 4)
        place(pad[ci], voice * 0.035, start)
pad = highpass(pad, 70)

# --- Bass -------------------------------------------------------------------------------------
bass = stereo()
for bar in range(BARS):
    _, root = chord_at(bar)
    for e in range(8):
        n = at(0.5)
        if section(bar) == "intro" and e % 2:
            continue
        f = midi(root)
        body = 0.6 * saw(f, n) + 0.8 * np.sin(2 * np.pi * f * np.arange(n) / SR)
        body = lowpass(np.tanh(body * 1.6), 240, 4)
        env = adsr(n, 0.004, 0.18, 0.35, 0.05)
        accent = 1.0 if e % 2 == 0 else 0.7
        x = body * env * 0.16 * accent
        place(bass[0], x, at(bar * 4 + e * 0.5))
        place(bass[1], x, at(bar * 4 + e * 0.5))

# --- Drums ------------------------------------------------------------------------------------
drums = stereo()
kick_times = []


def kick(start, vol):
    n = int(0.55 * SR)
    t = np.arange(n) / SR
    f = 42 + 70 * np.exp(-t * 28)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 6.5)
    click = lowpass(rng.standard_normal(n), 3000) * np.exp(-t * 300) * 0.3
    x = np.tanh((x + click) * 1.4) * vol
    place(drums[0], x, start)
    place(drums[1], x, start)
    kick_times.append(start)


def snare(start, vol):
    n = int(0.45 * SR)
    t = np.arange(n) / SR
    noise = bandpass(rng.standard_normal(n), 900, 7000) * np.exp(-t * 14)
    body = np.sin(2 * np.pi * 185 * t) * np.exp(-t * 22)
    x = (noise * 0.8 + body * 0.6) * vol
    place(drums[0], x, start)
    place(drums[1], x, start)


def hat(start, vol, pan):
    n = int(0.06 * SR)
    t = np.arange(n) / SR
    x = highpass(rng.standard_normal(n), 7000, 4) * np.exp(-t * 90) * vol
    place(drums[0], x * (1 - pan), start)
    place(drums[1], x * (1 + pan), start)


for bar in range(BARS):
    s = section(bar)
    b = bar * 4
    if s == "build":
        kick(at(b), 0.28)
        for e in range(8):
            hat(at(b + e * 0.5), 0.03 if e % 2 else 0.045, 0.3)
    elif s == "full":
        kick(at(b), 0.42)
        kick(at(b + 2.5), 0.3)
        if bar % 4 == 3:
            kick(at(b + 3.25), 0.22)
        snare(at(b + 2), 0.3)
        for e in range(16):
            v = 0.035 if e % 4 == 2 else 0.02
            hat(at(b + e * 0.25), v, -0.25 if e % 2 else 0.25)

# A noise swell rising into the full section, and a soft hit where it lands.
riser = stereo()
n = at(4)
t = np.linspace(0, 1, n)
sw = bandpass(rng.standard_normal(n), 400, 6000) * t**3 * 0.12
place(riser[0], sw, at(15 * 4))
place(riser[1], sw, at(15 * 4))

# --- Bell line --------------------------------------------------------------------------------
# (beat in the 8-bar phrase, MIDI note, beats long)
PHRASE = [
    (0, 69, 1.5), (1.5, 65, 1), (2.5, 64, 0.5), (3, 62, 3),
    (8, 65, 1.5), (9.5, 62, 1), (10.5, 60, 0.5), (11, 58, 3),
    (16, 74, 1.5), (17.5, 70, 1), (18.5, 69, 0.5), (19, 67, 3),
    (24, 64, 1), (25, 61, 1), (26, 64, 1), (27, 69, 4),
]
bell = stereo()
for bar in range(8, 28, 8):
    for beat, note, dur in PHRASE:
        if section(bar) == "build" and beat >= 16 and bar == 8:
            continue
        n = at(dur) + int(1.5 * SR)
        tt = np.arange(n) / SR
        f = midi(note)
        mod = np.sin(2 * np.pi * f * 3.5 * tt) * 1.4 * np.exp(-tt * 5)
        x = np.sin(2 * np.pi * f * tt + mod) * np.exp(-tt * 1.6)
        x += 0.25 * np.sin(2 * np.pi * f * 2 * tt) * np.exp(-tt * 4)
        x = lowpass(x, 3500) * 0.075
        place(bell[0], x * 0.9, at(bar * 4 + beat))
        place(bell[1], x * 1.1, at(bar * 4 + beat))
bell = delay(bell, 0.75, 0.38)

# --- Radio static bed -------------------------------------------------------------------------
radio = stereo()
bed = bandpass(rng.standard_normal(TOTAL), 500, 3200)
wob = 0.5 + 0.5 * np.sin(2 * np.pi * np.arange(TOTAL) / SR / 11.0)
radio += bed * (0.004 + 0.004 * wob)
# A couple of far-off squelch bursts, like someone else's shoulder mic.
for bar in (11, 23):
    n = int(0.35 * SR)
    tt = np.arange(n) / SR
    burst = bandpass(rng.standard_normal(n), 1400, 2600) * np.minimum(1, tt * 60) * np.exp(-tt * 6) * 0.05
    place(radio[0], burst * 0.6, at(bar * 4 + 3.5))
    place(radio[1], burst * 1.2, at(bar * 4 + 3.5))

# --- Mix --------------------------------------------------------------------------------------
duck = np.ones(TOTAL)
for k in kick_times:
    n = int(0.35 * SR)
    shape = 1 - 0.55 * np.exp(-np.arange(n) / SR * 9)
    end = min(TOTAL, k + n)
    duck[k:end] = np.minimum(duck[k:end], shape[: end - k])

room = reverb_ir(3.8, 5000, 7)
plate = reverb_ir(2.2, 7000, 9)
mix = (
    reverb(pad * duck, room, 0.45)
    + reverb(bass * duck, plate, 0.08)
    + reverb(drums, plate, 0.22)
    + reverb(bell, room, 0.5)
    + reverb(riser, room, 0.3)
    + radio
)
# Fold the tail onto the start so the loop has no seam.
mix[:, : TOTAL - N] += mix[:, N:]
mix = mix[:, :N]
mix = np.tanh(mix * 1.2) / np.tanh(1.2)
mix /= np.abs(mix).max() / 0.89
if not np.isfinite(mix).all():
    sys.exit("bad samples")

with tempfile.TemporaryDirectory() as tmp:
    wav = Path(tmp) / "menu.wav"
    wavfile.write(wav, SR, (mix.T * 32767).astype(np.int16))
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-c:a", "aac", "-b:a", "128k", str(OUT)],
        check=True,
    )
rms = 20 * np.log10(np.sqrt((mix**2).mean()))
print(f"{OUT.name}: {LOOP_S:.2f} s, RMS {rms:.1f} dBFS")
