"""More than one recording of a line, and real shouting (Dec 23). Run on the PC with the graphics card, with the Studio closed.

  python takes.py <list.json> [--fake]

Words like "shouting" do not make a borrowed voice louder: the model copies how the voice clip sounds. So a shout starts
from a clip of the same person already shouting. List:

  {"branch": "voices/takes-...",
   "refs":  {"shout": ["officer/gun-hes-got-a-gun-in-534c6c", ...]},     clips in the game's voice/vox folder, joined into one
   "lines": [{"to": "vox/officer/now-28b19a", "takes": 2, "from": 1, "text": "Now!", "ref": "shout", "how": "", "tries": 8}]}

`ref` is a name from refs, "voice:officer" for a shared voice, or "cast:<person id>". Of the tries whose words are right, the
most forceful are kept, the calmest of them first: take 1 is <to>.m4a, take 2 <to>-t2.m4a and so on, so a line gets angrier.
`calm: true` keeps an even spread instead. `hear: ["$211."]` lists other spellings the word check may hear, for numbers and names.
`"clean": ["shout"]` beside refs takes the background hum out of those refs first. The clips go to GitHub on their own branch; no file or branch in the game folder is
touched, and a report.json beside them says how each one measured.
"""
import argparse
import json
import re
import subprocess
import sys
import zlib
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'voice-engine'), str(HERE)]
import engine as E  # noqa: E402

VOICE = 'packages/client/public/voice'


def force(a) -> tuple[float, float, float]:
    """How hard somebody is speaking: (score, pitch in Hz, dB of the sound above 1 kHz against below). Shouting raises both.
    Loudness itself says nothing: the model evens it out. 0 is this officer's ordinary line, 2 and up is a raised voice."""
    import numpy as np
    x = np.asarray(a, np.float32)
    s, f = np.abs(np.fft.rfft(x)) ** 2, np.fft.rfftfreq(len(x), 1 / E.SR)
    tilt = 10 * np.log10((s[(f > 1000) & (f < 5000)].sum() + 1e-9) / (s[(f > 50) & (f < 1000)].sum() + 1e-9))
    y = x[:len(x) // 4 * 4].reshape(-1, 4).mean(1)  # 12 kHz
    size, got = 600, []
    loud = 0.15 * float(np.abs(y).max())
    for i in range(0, len(y) - size, 120):
        w = y[i:i + size] - y[i:i + size].mean()
        if float(np.sqrt((w ** 2).mean())) < loud:
            continue
        r = np.fft.irfft(np.abs(np.fft.rfft(w, 2048)) ** 2)[:size] / np.arange(size, 0, -1)
        lags = r[20:160] / (r[0] or 1)  # 600 Hz down to 75 Hz
        if lags.max() < 0.6:
            continue
        k = next(j for j in range(len(lags)) if lags[j] >= 0.88 * lags.max()
                 and (j == 0 or lags[j] >= lags[j - 1]) and (j == len(lags) - 1 or lags[j] >= lags[j + 1]))
        got.append(12000 / (20 + k))
    hz = float(np.median(got)) if len(got) >= 5 else 0.0
    return round(((hz - 236) / 55 if hz else 0) + (float(tilt) - 1.2) / 3, 2), round(hz), round(float(tilt), 1)


def pick(good: list[dict], n: int, calm: bool) -> list[dict]:
    """n takes out of the good ones, least forceful first."""
    good = sorted(good, key=lambda g: g['force'])
    if not calm:
        return good[-n:]
    return [good[round(i * (len(good) - 1) / max(1, n - 1))] for i in range(n)] if len(good) > n else good


def hush(a):
    """The hum between the words taken out. The model copies a hum in the voice clip, and then hangs on it for seconds."""
    import numpy as np
    n = E.SR // 100
    if len(a) < 20 * n:
        return a
    e = np.sqrt((a[:len(a) // n * n].reshape(-1, n) ** 2).mean(1))
    on = np.convolve(e > 0.04 * np.percentile(e, 95), np.ones(7), 'same') > 0  # 30 ms kept on both sides of a sound
    gain = np.convolve(np.repeat(on.astype(np.float32), n), np.ones(n) / n, 'same')
    return (a[:len(gain)] * gain).astype(np.float32)


def join_clips(names: list[str], out: Path, clean: bool = False) -> Path:
    """The clips one after the other, with a short breath between, as one WAV for the model to copy."""
    import numpy as np
    parts = []
    for n in names:
        src = E.REPO / VOICE / 'vox' / f'{n}.m4a'
        raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-i', str(src), *(['-af', 'highpass=f=70,afftdn=nr=20:nf=-45'] if clean else []), '-f', 'f32le', '-ac', '1', '-ar', str(E.SR), '-'],
                             capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32)
        parts += [hush(x) if clean else x, np.zeros(int(0.15 * E.SR), np.float32)]
    E.write_wav(out, np.concatenate(parts))
    return out


def push(folder: Path, branch: str) -> None:
    """The folder's files on top of the game branch, as a commit made without touching the checkout or its index."""
    import os
    env = {**os.environ, 'GIT_INDEX_FILE': str(folder.parent / f'{folder.name}.index')}
    def git(*a, text=None):
        r = subprocess.run(['git', *a], cwd=E.REPO, env=env, input=text, capture_output=True, text=True)
        if r.returncode:
            raise SystemExit(f'git {a[0]} failed: {r.stderr.strip()[-400:]}')
        return r.stdout.strip()
    base = git('rev-parse', f'origin/{E.GAME}')
    git('read-tree', base)
    for p in sorted(folder.rglob('*')):
        if p.is_file():
            at = f'{VOICE}/{p.relative_to(folder).as_posix()}' if p.suffix == '.m4a' else 'takes-report.json'
            git('update-index', '--add', '--cacheinfo', f'100644,{git("hash-object", "-w", "--no-filters", str(p))},{at}')
    made = git(*E.author(), 'commit-tree', git('write-tree'), '-p', base, '-m', 'More takes of some lines, from Voice Studio')
    git('push', 'origin', f'{made}:refs/heads/{branch}')
    print(f'PUSHED {branch} {made}', flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument('list', type=Path)
    ap.add_argument('--out', type=Path, default=Path(r'D:\PaidLeaveVoices\Engine'))
    ap.add_argument('--fake', action='store_true')
    ap.add_argument('--no-push', action='store_true')
    a = ap.parse_args()
    job = json.loads(a.list.read_text(encoding='utf8'))
    if not a.fake and (a.out / 'engine.lock').exists():
        raise SystemExit('The Voice Studio is open: close it first, both do not fit on the graphics card.')
    work = a.out / 'takes' / job['branch'].split('/')[-1]
    work.mkdir(parents=True, exist_ok=True)
    live = E.Live(work)
    refs = {k: join_clips(v, work / 'refs' / f'{k}.wav', k in job.get('clean', [])) for k, v in job['refs'].items()}
    ear = None if a.fake else E.Ear(live)
    if ear and not ear.start():
        raise SystemExit('The word check did not start, so nobody would hear a wrong word. Stopped.')
    checker, model = E.Checker(live, ear), E.Voice(live, a.fake, precision='fp16')
    report = []
    try:
        for l in job['lines']:
            r = l['ref']
            ref = (E.reference(r[6:]) if r.startswith('voice:') else a.out / 'cast' / r[5:] / 'voice.wav' if r.startswith('cast:') else refs[r])
            good, bad = [], []
            for i in range(l.get('tries', 8)):
                seed = zlib.crc32(f'{l["to"]}#{i}'.encode())
                how = l.get('how', '') if i % 2 == 0 or l.get('calm') else ''  # half of the shouts without words over them
                x = model.make(l['text'], str(ref), seed, how)
                wrong = checker.check(x, l['text'], how)
                if wrong and any(E.likeness(t, h) >= 0.75 for w in wrong for h in re.findall(r'heard "(.*)"$', w) for t in l.get('hear', [])):
                    wrong = []
                score, hz, tilt = force(x)
                (bad if wrong else good).append(dict(force=score, hz=hz, tilt=tilt, seconds=round(len(x) / E.SR, 2), seed=seed, how=how, wrong=wrong, a=x))
            kept = pick(good, l['takes'], bool(l.get('calm')))
            for j, g in enumerate(kept):
                n = l.get('from', 1) + j
                name = l['to'] + ('' if n == 1 else f'-t{n}')
                wav = work / 'wav' / f'{name}.wav'
                E.write_wav(wav, g['a'])
                E.to_m4a(wav, work / 'send' / f'{name}.m4a')
                report.append(dict(clip=name, text=l['text'], **{k: v for k, v in g.items() if k not in ('a', 'wrong')}))
            live.log(f'{l["text"]}  kept {[g["force"] for g in kept]} of {len(good)} good, {len(bad)} refused {[b["wrong"] for b in bad][:3]}',
                     'warn' if len(kept) < l['takes'] else 'info')
    finally:
        if ear:
            ear.stop()
    (work / 'send' / 'takes-report.json').write_text(json.dumps(report, indent=1), encoding='utf8')
    if not a.no_push:
        push(work / 'send', job['branch'])
    return 0


if __name__ == '__main__':
    sys.exit(main())
