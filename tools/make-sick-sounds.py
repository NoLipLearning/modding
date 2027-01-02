# Coughing fits, retches and being sick, for the march in blow-up suits: cut, slowed, roughened and layered from voices and
# splashes the game already has. python3 tools/make-sick-sounds.py packages/client/public/sfx   (needs numpy, scipy and ffmpeg)
import subprocess, sys
import numpy as np
from scipy.signal import butter, sosfilt, resample_poly
R = 44100
folder = sys.argv[1]
def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f'{folder}/{name}.m4a', '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(float)
src = {n: load(n) for n in ['cough_1', 'cough_2', 'cough_3', 'dying_groan_1', 'dying_groan_2', 'pain_deep_man_1', 'hit_grunt_heavy_1', 'resist_grunt_1', 'fallWater_1', 'fear_gasp_1', 'w_dying_1']}
def cut(name, a, b, fade=0.008):
    x = src[name][int(a * R):int(b * R)].copy()
    n = int(fade * R)
    x[:n] *= np.linspace(0, 1, n); x[-n * 4:] *= np.linspace(1, 0, n * 4)
    return x / max(1e-6, np.abs(x).max())
def slow(x, speed):
    return resample_poly(x, 1000, max(1, round(speed * 1000)))
def band(x, lo, hi, order=2):
    if lo: x = sosfilt(butter(order, lo, 'high', fs=R, output='sos'), x)
    if hi: x = sosfilt(butter(order, hi, 'low', fs=R, output='sos'), x)
    return x
def warp(x, curve):
    """Played at a speed that changes on the way: `curve`, from start to end."""
    at, out = 0.0, []
    while at < len(x) - 2:
        v = np.interp(at / len(x), np.linspace(0, 1, len(curve)), curve)
        i = int(at); out.append(x[i] + (x[i + 1] - x[i]) * (at - i)); at += v
    return np.array(out)
def throat(x, hz, deep, rng):
    """The flutter of a throat that is doing something it should not."""
    t = np.cumsum(hz * (1 + 0.25 * band(rng.standard_normal(len(x)), None, 6) * 60)) / R
    return x * (1 - deep * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * t)) * np.abs(np.sin(2 * np.pi * t)) ** 0.5))
def drive(x, k): return np.tanh(x * k) / np.tanh(k)
def mix(length, parts):
    out = np.zeros(int(length * R))
    for at, loud, x in parts:
        i = int(at * R); n = min(len(x), len(out) - i)
        if n > 0: out[i:i + n] += x[:n] * loud
    return out
def gurgle(seconds, many, lo, hi, rng):
    """Bubbles: short whistles that go up, each dying away at once."""
    out = np.zeros(int(seconds * R))
    for _ in range(many):
        d = rng.uniform(0.015, 0.06); n = int(d * R); t = np.arange(n) / R
        f = rng.uniform(lo, hi) * (1 + t / d * rng.uniform(0.2, 0.9))
        b = np.sin(2 * np.pi * np.cumsum(f) / R) * np.exp(-t / d * 4) * np.minimum(1, t / 0.002) * rng.uniform(0.3, 1)
        i = int(rng.uniform(0, 1) ** 1.3 * (len(out) - n)); out[i:i + n] += b
    return out
def splatter(seconds, rng, thick=0.62):
    """Water, slowed until it is soup, in lumps that come ever further apart."""
    w = src['fallWater_1']; parts = []
    at = 0.0
    while at < seconds * 0.8:
        k = at / seconds; a = rng.choice([0.0, 0.22, 0.28, 1.1, 1.24])
        x = band(slow(w[int(a * R):int((a + 0.24) * R)].copy(), thick * rng.uniform(0.85, 1.2)), 90, 3600 - 1600 * k)
        x *= np.minimum(1, np.arange(len(x)) / 90) * np.linspace(1, 0, len(x)) ** 0.7
        parts.append((at, (1 - 0.75 * k) * rng.uniform(0.6, 1) / max(1e-6, np.abs(x).max()), x)); at += rng.uniform(0.05, 0.1) + 0.16 * k
    return mix(seconds, parts) + 0.3 * gurgle(seconds, int(38 * seconds), 180, 900, rng)
BARKS = [('cough_1', 0, 0.19), ('cough_1', 0.24, 0.36), ('cough_1', 0.49, 0.7), ('cough_1', 0.89, 1.06), ('cough_2', 0.44, 0.8), ('cough_3', 0, 0.3), ('cough_3', 0.44, 0.7)]
def bark(rng, speed): n, a, b = BARKS[rng.integers(len(BARKS))]; return drive(slow(cut(n, a, b, 0.003), speed), 2.2)
def wheeze(speed, rng):
    x = slow(cut('fear_gasp_1', 0.2, 0.5, 0.05)[::-1], speed)
    return band(x, 500, 5000) + 0.25 * band(rng.standard_normal(len(x)), 1400, 3800) * np.hanning(len(x))
def fit(seed, base):
    rng = np.random.default_rng(seed); parts = []; at = 0.0
    # Short ones, closer and closer together, then the two that come from the shoes, and the air going back in.
    for i in range(6): parts.append((at, 0.6 + 0.06 * i, bark(rng, base * rng.uniform(0.96, 1.08)))); at += 0.25 - 0.022 * i
    at += 0.1
    for i in range(2):
        parts += [(at, 1, bark(rng, base * 0.8)), (at + 0.02, 0.5, throat(band(slow(cut('hit_grunt_heavy_1', 0.1, 0.33), base * 0.72), 80, 1800), 34, 0.8, rng))]; at += 0.36
    parts.append((at + 0.02, 0.5, wheeze(base * 0.5, rng)))
    return mix(at + 0.62, parts)
def heave(rng, base, long):
    """Hwwwooorgh: up from below, held, and choked off."""
    n, a = [('dying_groan_1', 0.15), ('dying_groan_2', 0.1), ('pain_deep_man_1', 0.3)][rng.integers(3)]
    x = warp(cut(n, a, a + long * 0.62, 0.03), [base * 0.5, base * 0.78, base * 0.85, base * 0.62, base * 0.42])
    x = throat(x, 27, 0.85, rng)
    # An open mouth with a tongue in the way.
    x = band(x, 120, 2600) + 1.3 * band(band(x, 380, None), None, 900)
    x *= np.minimum(1, np.arange(len(x)) / (0.05 * R))
    return drive(x / np.abs(x).max(), 3)
def retch(seed, base):
    rng = np.random.default_rng(seed); h = heave(rng, base, 0.7); end = len(h) / R
    return mix(end + 0.35, [(0, 0.35, bark(rng, base * 0.75)), (0.03, 0.9, h), (end - 0.06, 0.5, bark(rng, base * 0.7)), (end * 0.5, 0.35, gurgle(0.5, 16, 140, 480, rng))])
def vomit(seed, base):
    rng = np.random.default_rng(seed)
    a, b = heave(rng, base, 0.5), heave(rng, base * 0.95, 1.0); i = len(a) / R + 0.12; j = i + len(b) / R
    wet = splatter(1.25, rng)
    sigh = band(slow(cut('dying_groan_2', 1.3, 1.9, 0.06), base * 0.85), 100, 2200)
    return mix(j + 0.95, [(0, 0.75, a), (i, 0.95, b), (i + 0.16, 1.0, wet), (i + 0.3, 0.45, gurgle(0.9, 40, 120, 420, rng)), (j + 0.12, 0.3, sigh)])
def splat(seed):
    rng = np.random.default_rng(seed)
    t = np.arange(int(0.12 * R)) / R
    return mix(0.75, [(0, 0.9, np.sin(2 * np.pi * (130 * t - 300 * t * t)) * np.exp(-t * 32)), (0.005, 1, splatter(0.6, rng, 0.55))])
out = {'coughfit_1': fit(3, 0.97), 'coughfit_2': fit(8, 0.84), 'coughfit_3': fit(21, 1.12), 'retch_1': retch(4, 1), 'retch_2': retch(9, 0.86), 'retch_3': retch(15, 1.2),
       'vomit_1': vomit(5, 1), 'vomit_2': vomit(12, 0.84), 'vomit_3': vomit(19, 1.18), 'splat_1': splat(2), 'splat_2': splat(7)}
for name, x in out.items():
    x = band(x, 45, None)
    x = drive(x / np.percentile(np.abs(x), 99.7), 1.1) * 0.8
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'aac', '-b:a', '80k', '-movflags', '+faststart', f'{folder}/{name}.m4a'], input=x.astype(np.float32).tobytes(), check=True)
    print(name, round(len(x) / R, 2), 's, loudness', round(20 * np.log10(np.sqrt(np.mean(x ** 2))), 1), 'dB')
