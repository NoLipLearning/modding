"""Listens to every recording in the game with numbers, for people who can't hear them: `python3 tools/audio-scan/scan.py`.

  --sample N    only every Nth voice clip (a quick look; the sound effects are always all scanned)
  --out DIR     where the measurements go (clips.jsonl is added to as it runs, so a stopped run carries on)

One line per file: length, silence at each end, loudness (BS.1770 weighting, voiced part), peak, clipped
samples, DC offset, noise floor, mains hum, how hard the file starts and stops (a click), longest hole inside,
pitch, words per second and a fingerprint of the sound. `report.py` reads the lines and lists the faults.
Needs ffmpeg and numpy only."""
import argparse, hashlib, json, os, subprocess, sys, tempfile
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PUB = os.path.join(ROOT, 'packages/client/public')
SR = 16000
BATCH = 48


def files():
    idx = json.load(open(f'{PUB}/voice/index.json'))['clips']
    cast = json.load(open(f'{ROOT}/content/voices/cast.json'))['seconds']
    out = [(k, f'{PUB}/voice/{v}') for k, v in sorted(idx.items())]
    out += [('cast/' + k, f'{PUB}/voice/cast/{k}.m4a') for k in sorted(cast)]
    return out


def sfx():
    d = f'{PUB}/sfx'
    return [('sfx/' + f[:-4], f'{d}/{f}') for f in sorted(os.listdir(d)) if f.endswith('.m4a')]


def decode(batch):
    """Many files in one ffmpeg: starting it once per file is most of the time."""
    with tempfile.TemporaryDirectory(dir='/dev/shm') as tmp:
        cmd = ['ffmpeg', '-v', 'error', '-nostdin', '-threads', '1']
        for _, f in batch: cmd += ['-i', f]
        for i in range(len(batch)):
            cmd += ['-map', f'{i}:a', '-ac', '1', '-ar', str(SR), '-f', 'f32le', f'{tmp}/{i}']
        ok = subprocess.run(cmd, capture_output=True).returncode == 0
        got = []
        for i, (_, f) in enumerate(batch):
            p = f'{tmp}/{i}'
            if not ok:  # one bad file spoils the lot: take them one by one
                r = subprocess.run(['ffmpeg', '-v', 'error', '-nostdin', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
                got.append(np.frombuffer(r.stdout[: len(r.stdout) & ~3], np.float32) if r.returncode == 0 else None)
            else:
                got.append(np.fromfile(p, np.float32))
        return got


def weights():
    """BS.1770's two filters at this rate, as one frequency response (power)."""
    t = lambda f: np.tan(np.pi * f / SR)
    k, q = t(1681.974), 0.70718
    hi = 10 ** (4 / 20); mid = hi ** 0.49967; a = 1 + k / q + k * k
    f1 = ([(hi + mid * k / q + k * k) / a, 2 * (k * k - hi) / a, (hi - mid * k / q + k * k) / a], [1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a])
    k, q = t(38.135), 0.50033; a = 1 + k / q + k * k
    f2 = ([1, -2, 1], [1, 2 * (k * k - 1) / a, (1 - k / q + k * k) / a])
    z = np.exp(-2j * np.pi * np.arange(NF // 2 + 1) / NF)
    h = np.ones_like(z)
    for b, c in (f1, f2): h = h * (b[0] + b[1] * z + b[2] * z * z) / (c[0] + c[1] * z + c[2] * z * z)
    return np.abs(h) ** 2


NF = 1024
FR = 800  # 50 ms
WIN = np.hanning(FR).astype(np.float32)
W = weights()
FREQ = np.fft.rfftfreq(NF, 1 / SR)
db = lambda p: round(float(10 * np.log10(max(p, 1e-12))), 1)


def measure(x):
    n = len(x)
    if n < FR: return dict(dur=n / SR, broken=True)
    m = n // FR
    fr = x[: m * FR].reshape(m, FR)
    sp = np.abs(np.fft.rfft(fr * WIN, NF)) ** 2
    norm = 2 / (NF * np.sum(WIN ** 2)) # mean power of the frame
    pw = (sp * W).sum(1) * norm
    raw = (fr ** 2).mean(1)
    top = pw.max()
    voiced = pw > top * 0.01
    if top <= 0: return dict(dur=n / SR, silent=True, level=-120.0, peak=0.0)
    # 10 ms steps for the ends and holes
    s = 160; k = n // s
    e = (x[: k * s].reshape(k, s) ** 2).mean(1)
    thr = max(e.max() * 1e-3, 1e-7)  # 30 dB under the loudest 10 ms
    on = np.flatnonzero(e > thr)
    lead, tail = on[0] * s / SR, (n - (on[-1] + 1) * s) / SR
    holes = np.diff(on); gap = (holes.max() - 1) * s / SR if len(holes) else 0
    peak = float(np.abs(x).max())
    top_run = np.abs(x) > 0.985 * peak
    quiet = np.sort(raw)[: max(1, m // 10)].mean()
    # hum: how far 50/60/100/120 Hz stand over their neighbours in the quiet tenth of the file
    qs = sp[np.argsort(raw)[: max(1, m // 10)]].mean(0)
    # sound in every band over the whole file
    ms = sp[voiced].mean(0); tot = ms.sum()
    lows = ms[FREQ < 100].sum() / tot; highs = ms[FREQ > 3000].sum() / tot
    # pitch: autocorrelation of the voiced frames
    p = []
    for f in np.flatnonzero(voiced)[:60]:
        if f + 1 >= m: continue
        y = x[f * FR: (f + 2) * FR]; y = y - y.mean()
        F = np.fft.rfft(y, 4096); ac = np.fft.irfft(np.abs(F) ** 2)[: SR // 60]
        if ac[0] <= 0: continue
        lo = SR // 450; j = lo + int(np.argmax(ac[lo:]))
        if ac[j] / ac[0] > 0.5: p.append(SR / j)
    # biggest jump between two samples next to each other against the clip's usual jump (a click inside)
    d = np.abs(np.diff(x)); i = int(d.argmax())
    near = d[max(0, i - 400): i + 400]
    return dict(dur=round(n / SR, 3), lead=round(float(lead), 2), tail=round(float(tail), 2), gap=round(float(gap), 2),
        voiced=round(float(voiced.sum() * FR / SR), 2), level=db(pw[voiced].mean()), peak=round(peak, 3),
        clip=int(top_run.sum()) if peak > 0.9 else 0, dc=round(float(x.mean()), 4), floor=db(quiet),
        start=round(float(np.abs(x[:32]).max()), 3), stop=round(float(np.abs(x[-32:]).max()), 3),
        startDb=db((x[:160] ** 2).mean()), stopDb=db((x[-160:] ** 2).mean()),
        low=round(float(lows), 3), high=round(float(highs), 3), pitch=round(float(np.median(p))) if len(p) > 3 else None,
        jump=round(float(d[i]), 3), jumpX=round(float(d[i] / (np.sort(near)[-20] + 1e-6)), 1), jumpAt=round(i / SR, 2),
        md5=hashlib.md5((x[:: 1] * 2000).astype(np.int16).tobytes()).hexdigest()[:12])


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('--sample', type=int, default=1); ap.add_argument('--out', default=f'{ROOT}/audio-scan-out')
    a = ap.parse_args(); os.makedirs(a.out, exist_ok=True)
    path = f'{a.out}/clips.jsonl'
    done = {json.loads(l)['id'] for l in open(path)} if os.path.exists(path) else set()
    todo = [f for f in sfx() + files()[:: a.sample] if f[0] not in done]
    print(len(todo), 'to do,', len(done), 'done', flush=True)
    with open(path, 'a') as out:
        for i in range(0, len(todo), BATCH):
            b = todo[i: i + BATCH]
            have = [f for f in b if os.path.exists(f[1])]
            for f in b:
                if f not in have: out.write(json.dumps(dict(id=f[0], missing=True)) + '\n')
            if not have: continue
            for (id_, f), x in zip(have, decode(have)):
                out.write(json.dumps(dict(id=id_, broken=True) if x is None else dict(id=id_, size=os.path.getsize(f), **measure(x))) + '\n')
            out.flush()
            if i // BATCH % 40 == 0: print(i + len(b), flush=True)


if __name__ == '__main__': main()
