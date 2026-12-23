"""voice.py <study>: how every line is said, into voice.json. Needs lines.json (words.py).
Per line: loudness, pitch, how much the pitch moves, effort (how sharp the voice gets: tells a shout from someone who
is only close to the microphone), pace, pauses inside the line, the wait before it, and who it runs over.
'z' values compare a line with the same person's usual voice: 0 is usual, 2 is far above. All measured."""
import json, os, re
import numpy as np, librosa
from common import NUM, SR, study_from_args

s = study_from_args(__doc__)
a = s.audio()
HOP, WIN = 256, 1024
cache = s.path('work', 'track.npz')
if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(s.path('work', 'clock.wav')):
    k = np.load(cache)
    f0, db, tilt = k['f0'], k['db'], k['tilt']
else:
    f0 = []
    for t in range(0, len(a), SR * 30):  # in pieces: the pitch finder's memory grows with length
        f, v, _ = librosa.pyin(a[t : t + SR * 30], fmin=80, fmax=600, sr=SR, frame_length=WIN, hop_length=HOP, resolution=0.2, center=False)
        n = len(a[t : t + SR * 30]) // HOP
        f0.append(np.pad(np.where(v, f, np.nan), (0, max(0, n - len(f))), constant_values=np.nan)[:n])
    f0 = np.concatenate(f0)
    S = np.abs(librosa.stft(a, n_fft=WIN, hop_length=HOP, center=False)) ** 2
    hz = librosa.fft_frequencies(sr=SR, n_fft=WIN)
    db = 10 * np.log10(S[(hz > 100)].sum(0) / WIN**2 + 1e-12)
    tilt = 10 * np.log10((S[(hz > 1000) & (hz < 4000)].sum(0) + 1e-12) / (S[(hz > 100) & (hz <= 1000)].sum(0) + 1e-12))
    np.savez(cache, f0=f0, db=db, tilt=tilt)
n = min(len(f0), len(db))
f0, db, tilt = f0[:n], db[:n], tilt[:n]
at = lambda t: int(np.clip(t * SR / HOP, 0, n - 1))


def syllables(text):
    text = ' '.join(NUM.get(re.sub(r'[.,?!()]', '', w), w) for w in text.lower().split())
    return sum(max(1, len(re.findall(r'[aeiouy]+', re.sub(r'e$', '', w)))) for w in re.findall(r"[a-z']+", text.lower()))


lines = s.lines()
quiet = np.ones(n, bool)
for l in lines:
    quiet[max(0, at(l['t']) - 5) : at(l['e']) + 6] = False


def tone_behind(i, j):
    """True when something else has a pitch here (a siren): then no pitch is given, because it would be the siren's."""
    lo, hi = max(0, i - 800), j + 800
    around = ~np.isnan(f0[lo:hi][quiet[lo:hi]])
    return len(around) > 30 and around.mean() > 0.3


out = []
for l in lines:
    i, j = at(l['t']), max(at(l['e']), at(l['t']) + 3)
    d, p, k = db[i:j], f0[i:j], tilt[i:j]
    loud = d > d.max() - 18  # the spoken part, without the gaps
    floor = float(np.percentile(db[max(0, i - 400) : j + 400], 5))
    masked = tone_behind(i, j)
    ok = p[:0] if masked else p[~np.isnan(p)]
    timed = [w for w in l['words'] if w['t'] is not None]
    gaps = [(round(b['t'] - x['e'], 2), x['w']) for x, b in zip(timed, timed[1:]) if b['t'] - x['e'] > 0.25]
    talk = max(0.2, l['e'] - l['t'] - sum(g for g, _ in gaps))
    out.append({
        'id': l['id'], 't': l['t'], 'e': l['e'], 'who': l['who'],
        'loudDb': round(float(10 * np.log10(np.mean(10 ** (d[loud] / 10)))), 1), 'aboveNoiseDb': round(float(np.median(d[loud])) - floor, 1),
        'pitchHz': round(float(np.median(ok))) if len(ok) > 5 else None,
        'pitchTopHz': round(float(np.percentile(ok, 95))) if len(ok) > 5 else None,
        'pitchMove': round(float(12 * np.log2(np.percentile(ok, 90) / np.percentile(ok, 10))), 1) if len(ok) > 5 else None,
        'effortDb': round(float(np.median(k[loud])), 1),
        'pace': round(syllables(l['text']) / talk, 1),
        'pauses': [{'after': w, 's': g} for g, w in gaps],
        'wait': l['gapBefore'], 'over': l['over'], 'how': 'measured',
        **({'shared': True} if l['over'] else {}), **({'pitchMasked': True} if masked else {}),
    })
for who in {o['who'] for o in out}:
    mine = [o for o in out if o['who'] == who]
    for key, z in (('loudDb', 'zLoud'), ('pitchHz', 'zPitch'), ('effortDb', 'zEffort'), ('pace', 'zPace')):
        clean = [o[key] for o in mine if o[key] is not None and not o['over']] or [o[key] for o in mine if o[key] is not None]
        if len(clean) < 4:
            continue
        mid = float(np.median(clean))
        wide = max(1.4826 * float(np.median(np.abs(np.array(clean) - mid))), {'loudDb': 1.5, 'pitchHz': 12, 'effortDb': 1.5, 'pace': 0.6}[key])
        for o in mine:
            if o[key] is not None:
                o[z] = round((o[key] - mid) / wide, 2)
usual = {}
for who in {o['who'] for o in out}:
    m = [o for o in out if o['who'] == who]
    med = lambda k: round(float(np.median([o[k] for o in m if o[k] is not None] or [0])), 1)
    usual[who] = {'lines': len(m), 'loudDb': med('loudDb'), 'pitchHz': med('pitchHz'), 'pace': med('pace'), 'wait': med('wait')}
s.write('voice.json', {'usual': usual, 'lines': out})
print(json.dumps(usual, indent=1))
