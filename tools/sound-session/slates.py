#!/usr/bin/env python3
"""Finds the spoken "Cue N, take M" slates in a recording and the sound after each one, writes plan.json for cut.py.

usage: slates.py recording.m4a out-plan.json --expected expected.json [--words words.json]
expected.json: output of `node tools/sound-session.mjs list --part A --priority 1 --takes 2 --json`
Speech comes from a local Whisper model (pip install faster-whisper; nothing is uploaded). A recording's words can be
supplied with --words (a list of [start, end, word]) to skip the model. Whisper mishears slates now and then, so the slates
are matched to the expected list IN ORDER and every mismatch is printed for a human to check.
"""
import json, re, subprocess, sys
import numpy as np

SR = 16000

def load(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(SR), '-f', 's16le', '-'], capture_output=True, check=True).stdout
    return np.frombuffer(raw, 'int16').astype('float32') / 32768

def transcribe(x):
    from faster_whisper import WhisperModel
    m = WhisperModel('base.en', device='cpu', compute_type='int8')
    segs, _ = m.transcribe(x, word_timestamps=True, language='en', condition_on_previous_text=False)
    return [(round(w.start, 2), round(w.end, 2), w.word.strip()) for s in segs for w in s.words]

def bursts(x, gap=5, min_peak=-52):
    W = SR // 50
    k = len(x) // W
    d = 10 * np.log10(np.mean(np.square(x[:k * W].reshape(k, W)), axis=1) + 1e-12)
    thr = max(np.percentile(d, 10) + 10, -55)
    runs, s = [], None
    for i, a in enumerate(list(d > thr) + [False]):
        if a and s is None: s = i
        if not a and s is not None:
            if runs and s - runs[-1][1] <= gap: runs[-1][1] = i
            else: runs.append([s, i])
            s = None
    return [dict(a=a * .02, b=b * .02, p=float(d[a:b].max())) for a, b in runs if b - a >= 3 and d[a:b].max() > min_peak]

tok = lambda t: re.sub(r'[^a-z0-9]', '', t.lower())

def main():
    args = sys.argv[1:]
    rec, out = args[0], args[1]
    expected = json.load(open(args[args.index('--expected') + 1]))
    x = load(rec)
    words = json.load(open(args[args.index('--words') + 1])) if '--words' in args else transcribe(x)
    info = bursts(x)
    for s in info: s['ws'] = [tok(t) for a, b, t in words if b > s['a'] - .3 and a < s['b'] + .1]
    vocab = re.compile(r'q\d*|cue|take|\d+|one|two|three|four|go|okay|end|of|part|you|thank|so|to|for|too|q')
    flag = ['take' in s['ws'] and all(vocab.fullmatch(w) for w in s['ws']) and s['b'] - s['a'] < 2.2 for s in info]
    for i in range(len(info) - 1, 0, -1):  # a short burst right before a slate burst ("Cue 7,") belongs to the slate
        if flag[i] and not flag[i - 1] and info[i - 1]['b'] - info[i - 1]['a'] <= .9 and info[i]['a'] - info[i - 1]['b'] <= .6: flag[i - 1] = True
    chains, cur = [], None
    for i, s in enumerate(info):
        if not flag[i]: continue
        if cur and s['a'] - cur['e'] <= .8: cur['e'] = s['b']; cur['ws'] += s['ws']
        else: cur = dict(s=s['a'], e=s['b'], ws=list(s['ws'])); chains.append(cur)
    chains = [c for c in chains if any(re.fullmatch(r'q\d+|cue|\d+|one|two|three|four', w) for w in c['ws'])]
    # the closing "End of part" is heard as a slate; the expected list decides how many real slates there are
    allc = chains
    chains = chains[:len(expected)]
    if len(chains) != len(expected):
        print(f'found {len(chains)} slates, expected {len(expected)}:')
        for c in chains: print(f"  {c['s']:6.1f}s  {' '.join(c['ws'])}")
        sys.exit(2)
    plan = []
    for k, (c, e) in enumerate(zip(chains, expected)):
        nxt = allc[k + 1]['s'] if k + 1 < len(allc) else 1e9
        cand = [s for s in info if s['a'] >= c['e'] - .01 and s['a'] < nxt and not (s['a'] >= c['s'] - .01 and s['b'] <= c['e'] + .01)]
        cand = [s for s in cand if s['p'] >= max(max([t['p'] for t in cand] or [-99]) - 22, -40)]
        heard = ' '.join(c['ws'])
        note = '' if (f"q{e['cue']}" in c['ws'] or str(e['cue']) in c['ws']) else '  <- cue number not heard, matched by order'
        if not cand:
            print(f"cue {e['cue']} take {e['take']}: NO SOUND found after slate at {c['s']:.1f}s ({heard})"); continue
        plan.append(dict(name=e['name'], take=e['take'], start=round(cand[0]['a'], 2), end=round(cand[-1]['b'], 2)))
        print(f"cue {e['cue']:2d} take {e['take']} {e['name']:20s} slate {c['s']:6.1f}s [{heard[:28]}] sound {plan[-1]['start']:6.2f}-{plan[-1]['end']:6.2f}{note}")
    json.dump(plan, open(out, 'w'), indent=1)

main()
