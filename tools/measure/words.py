"""words.py <study>: exact times and a confidence for every word of script.tsv.
script.tsv is the checked wording, one line of speech per row: start <tab> end <tab> speaker <tab> words <tab> note.
'sure' goes from 0 to 1. [?] marks a word nobody can make out, (word?) a best guess. Times there may be rough (a second either way).
Each row is lined up with the sound by a small speech model (wav2vec2 base 960h, MIT), then compared with what
hear.py's tools heard. Writes lines.json."""
import difflib, json, os, re
import numpy as np, torch, torchaudio
from common import NUM, SR, study_from_args

s = study_from_args(__doc__)
a = s.audio()
heard = [s.read(f'work/heard-{n}.json', []) for n in (1, 2, 3)]  # 3 is the site's own captions, if captions.py was run
bundle = torchaudio.pipelines.WAV2VEC2_ASR_BASE_960H
index = {c: i for i, c in enumerate(bundle.get_labels())}


def letters():
    """How likely every letter is, 50 times a second, for the whole soundtrack; kept, so a corrected script is quick."""
    f, src = s.path('work', 'letters.npy'), s.path('work', 'clock.wav')
    if os.path.exists(f) and os.path.getmtime(f) > os.path.getmtime(src):
        return np.load(f)
    model = bundle.get_model().eval()
    out = np.full((len(a) // 320 + 2, len(index)), -20.0, np.float32)
    for t in range(0, len(a) // SR + 1, 10):  # ten seconds at a time, with a second of context each side
        lo = max(0, t - 1) * SR
        x = torch.from_numpy(a[lo : (t + 11) * SR]).float()
        if len(x) < 800:
            break
        with torch.inference_mode():
            p = torch.log_softmax(model(((x - x.mean()) / (x.std() + 1e-5))[None])[0][0], -1).numpy()
        cut = (t * SR - lo) // 320
        p = p[cut:]
        out[t * 50 : t * 50 + len(p)] = p[: len(out) - t * 50]
        print('letters', t, flush=True)
    np.save(f, out)
    return out


probs = letters()


def plain(w):
    w = w.lower().replace('’', "'")
    return re.sub(r"[^a-z' ]", '', NUM.get(re.sub(r'[.,?!()]', '', w), w)).strip()


def key(w):
    """'gonna' and 'going to' count as the same word."""
    k = plain(w).replace(' ', '').replace("'", '')
    return {'gonna': 'going', 'wanna': 'want', 'gotta': 'got', 'yall': 'you'}.get(k, k)


def anchors(t, e, words, floor):
    """Per listener, {word number: when it heard that word}, matched in order, so a line can't slide onto its neighbour."""
    out = []
    for H in heard[:2]:
        near = [h for h in H if max(floor - 0.1, t - 1.5) < h['t'] < e + 1.5]
        m = difflib.SequenceMatcher(None, [key(w) for w in words], [key(h['w']) for h in near], False)
        out.append({b.a + i: near[b.b + i] for b in m.get_matching_blocks() for i in range(b.size)})
    return out


def settle(t, e, words, floor):
    """Line the words up; where two listeners agree the line sits elsewhere, look again only there."""
    got, (h1, h2) = align(max(floor, t - 0.6), e + 0.6, words), anchors(t, e, words, floor)
    if not got:
        return got
    both = [k for k in h1 if k in h2 and abs(h1[k]['t'] - h2[k]['t']) < 0.4]
    off = [abs(got[k][0] - h2[k]['t']) for k in both if got[k]]
    if len(off) >= 3 and np.median(off) > 0.3:
        k0, k1 = min(both), max(both)
        got = align(max(floor, h2[k0]['t'] - 0.3 - 0.35 * k0), h2[k1]['e'] + 0.3 + 0.35 * (len(words) - 1 - k1), words) or got
    for k in both:
        if got[k] and abs(got[k][0] - h2[k]['t']) > 0.5 and abs(got[k][0] - h1[k]['t']) > 0.5:
            got[k] = (h2[k]['t'], h2[k]['e'], got[k][2])
    for k in range(1, len(got)):  # a word left behind by a moved line goes between its neighbours
        if got[k] and got[k - 1] and got[k][0] < got[k - 1][0]:
            after = next((g[0] for g in got[k + 1 :] if g and g[0] > got[k - 1][1]), got[k - 1][1] + 0.3)
            got[k] = (got[k - 1][1], max(after, got[k - 1][1] + 0.1), got[k][2])
    return got


def align(t0, t1, words):
    """[(start, end, score)] per word, by the best path of the letters through the model's guesses."""
    i0, i1 = max(0, int(t0 * 50)), min(len(probs), int(t1 * 50))
    p, t0, t1 = probs[i0:i1], i0 / 50, i1 / 50
    ids, owner = [], []
    for k, w in enumerate(words):
        for c in '|'.join(plain(w).upper().split()) or '':
            if c in index:
                ids.append(index[c]), owner.append(k)
        ids.append(index['|']), owner.append(-1)
    ids, owner = ids[:-1], owner[:-1]
    T, N = len(p), len(ids)
    if N == 0 or T <= N:
        return None
    # states: before each letter a blank run; free start and end (silence or other speech is a cheap skip)
    skip = np.maximum(p[:, 0], p.max(1) - 2.5)
    best = np.full((T + 1, N + 1), -np.inf)
    back = np.zeros((T + 1, N + 1), np.int8)
    best[:, 0] = np.concatenate([[0], np.cumsum(skip)])
    for t in range(1, T + 1):
        stay_blank = p[t - 1, 0]
        em = p[t - 1, ids]
        stay = best[t - 1, 1:] + np.maximum(stay_blank, em)
        move = best[t - 1, :-1] + em
        best[t, 1:] = np.maximum(stay, move)
        back[t, 1:] = move > stay
    tail = np.concatenate([np.cumsum(skip[::-1])[::-1], [0]])
    t = int(np.argmax(best[:, N] + tail))
    hit = [0] * N
    j = N
    while j > 0 and t > 0:
        if back[t, j]:
            hit[j - 1] = t - 1
            j -= 1
        t -= 1
    sec = (t1 - t0) / T
    out = []
    for k in range(len(words)):
        fs = [hit[i] for i in range(N) if owner[i] == k]
        if not fs:
            out.append(None)
            continue
        ps = [p[max(0, f - 1) : f + 2, ids[i]].max() for i, f in ((i, hit[i]) for i in range(N) if owner[i] == k)]
        out.append((t0 + fs[0] * sec, t0 + (fs[-1] + 2) * sec, float(np.exp(np.mean(ps)))))
    return out


rows = []
with open(s.path('script.tsv')) as f:
    for raw in f:
        if raw.strip() and not raw.startswith('#'):
            c = raw.rstrip('\n').split('\t') + ['', '']
            rows.append((float(c[0]), float(c[1]), c[2], c[3], c[4]))
lines = []
for n, (t, e, who, text, note) in enumerate(rows):
    ws = text.split()
    floor = max([l['e'] for l in lines if l['who'] == who and l['t'] < e], default=0)  # nobody says two lines at once
    sure = [w for w in ws if '[?]' not in w]
    got = settle(t, e, sure, floor) or [None] * len(sure)
    it = iter(got)
    words = []
    for w in ws:
        if '[?]' in w:
            words.append({'w': '[?]', 't': None, 'e': None, 'sure': 0, 'how': 'guess', 'unclear': True})
            continue
        g = next(it)
        want = key(w)
        mid = (g[0] + g[1]) / 2 if g else (t + e) / 2
        both = [any(key(h['w']) == want and abs((h['t'] + h['e']) / 2 - mid) < (0.9 if k < 2 else 2) for h in H) for k, H in enumerate(heard)]
        score = g[2] if g else 0
        sure_ = round(0.3 * min(1, score * 1.3) + 0.35 * min(2, sum(both)), 2)  # two listeners who agree count in full
        word = {'w': re.sub(r'^\(|\?\)', '', w), 't': round(g[0], 2) if g else None, 'e': round(g[1], 2) if g else None,
                'sure': sure_, 'toolsAgree': sum(both), 'how': 'measured' if g and sum(both) else 'eye'}
        if '?)' in w:
            word.update(how='guess', unclear=True)
        words.append(word)
    ts = [w['t'] for w in words if w['t'] is not None]
    es = [w['e'] for w in words if w['e'] is not None]
    line = {'id': n + 1, 't': min(ts) if ts else t, 'e': max(es) if es else e, 'who': who, 'text': text.replace('(', '').replace('?)', ''),
            'sure': round(float(np.mean([w['sure'] for w in words])), 2), 'words': words}
    old = s.cfg.get('olderCopy')
    if old:
        line['tOld'] = round(line['t'] + [d for at, d in old['from'] if at <= line['t'] + 0.01][-1], 2)
    if note:
        line['note'] = note
    lines.append(line)
for i, l in enumerate(lines):
    l['gapBefore'] = round(l['t'] - max([x['e'] for x in lines[:i]], default=0), 2)
    l['over'] = [x['id'] for x in lines if x is not l and x['who'] != l['who'] and min(x['e'], l['e']) - max(x['t'], l['t']) > 0.12]
s.write('lines.json', {'clock': s.cfg['source'], 'lines': lines})
low = [l for l in lines if l['sure'] < 0.6]
print(len(lines), 'lines;', len(low), 'to check by ear:')
for l in low:
    print(f"  {l['t']:.1f} {l['who']}: {l['text']} ({l['sure']})")
