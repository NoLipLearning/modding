"""compare.py <study of the real video> <study of our scene>: the same measurements side by side; lists what differs.
Make the second folder from a recording of our scene with the same tools (docs/real-calls.md). Any file missing in
ours is skipped and said so. Writes differences.md in our folder."""
import difflib, re, sys
import numpy as np
from common import Study, table

if len(sys.argv) < 3:
    sys.exit(__doc__)
real, ours = Study(sys.argv[1]), Study(sys.argv[2])
clean = lambda x: re.sub(r"[^a-z0-9' ]", '', x.lower().replace('[?]', '')).split()
R, O = real.lines(), ours.lines()
# best one-to-one order of lines (a classic alignment: skip one side, or pair two that share words)
like = np.array([[difflib.SequenceMatcher(None, clean(a['text']), clean(b['text'])).ratio() * (1 if a['who'] == b['who'] else 0.6) for b in O] for a in R]).reshape(len(R), len(O))
best = np.zeros((len(R) + 1, len(O) + 1))
for i in range(len(R)):
    for j in range(len(O)):
        best[i + 1, j + 1] = max(best[i, j + 1], best[i + 1, j], best[i, j] + (like[i, j] if like[i, j] > 0.35 else -1))
pairs, i, j = [], len(R), len(O)
while i and j:
    if best[i, j] == best[i - 1, j]:
        i -= 1
    elif best[i, j] == best[i, j - 1]:
        j -= 1
    else:
        i, j = i - 1, j - 1
        pairs.append((R[i], O[j]))
pairs.reverse()
out = ['# What differs between the real video and our scene', '']
got, used = {a['id'] for a, _ in pairs}, {b['id'] for _, b in pairs}
part = lambda head, rows: out.extend([f'## {head} ({len(rows)})', ''] + ([f'- {r}' for r in rows] or ['- none']) + [''])
part('Lines missing from ours', [f"{a['t']:.1f} {a['who']}: {a['text']}" for a in R if a['id'] not in got])
part('Lines only in ours', [f"{b['t']:.1f} {b['who']}: {b['text']}" for b in O if b['id'] not in used])
part('Words changed', [f"{a['t']:.1f} {a['who']}: \"{a['text']}\" became \"{b['text']}\"" for a, b in pairs if clean(a['text']) != clean(b['text'])])
part('Said by someone else', [f"{a['t']:.1f} {a['who']} in the video, {b['who']} in ours: {a['text']}" for a, b in pairs if a['who'] != b['who']])
part('Wait before a line off by more than half a second', [f"{a['t']:.1f} {a['who']}: {a['gapBefore']:.1f} s in the video, {b['gapBefore']:.1f} in ours: {a['text']}" for a, b in pairs if abs(a['gapBefore'] - b['gapBefore']) > 0.5])
part('Talking over each other lost or added', [f"{a['t']:.1f} {a['who']}: {'lost' if a['over'] else 'added'}: {a['text']}" for a, b in pairs if bool(a['over']) != bool(b['over'])])
has = lambda n: all(s.read(n, {}) for s in (real, ours))
if has('voice.json'):
    v, w = ({x['id']: x for x in s.read('voice.json')['lines']} for s in (real, ours))
    rows = []
    for a, b in pairs:
        x, y = v[a['id']], w[b['id']]
        off = [f"{n} {x[k]:+.1f} in the video, {y[k]:+.1f} in ours" for k, n in (('zLoud', 'loudness'), ('zPitch', 'pitch')) if x.get(k) is not None and y.get(k) is not None and abs(x[k] - y[k]) > 1.5]
        if abs(np.log(max(x['pace'], 0.1) / max(y['pace'], 0.1))) > 0.3:
            off.append(f"pace {x['pace']} syllables a second in the video, {y['pace']} in ours")
        if off:
            rows.append(f"{a['t']:.1f} {a['who']}: {a['text']}: " + '; '.join(off))
    part("Said differently (against each person's own usual voice)", rows)
else:
    out += ['_No voice.json in ours: voices not compared._', '']
if has('mood.json'):
    v, w = ({x['line']: x for x in s.read('mood.json')['lines']} for s in (real, ours))
    part('Mood', [f"{a['t']:.1f} {a['who']}: {v[a['id']]['mood']} in the video, {w[b['id']]['mood']} in ours: {a['text']}" for a, b in pairs if v[a['id']]['mood'] and w[b['id']]['mood'] and v[a['id']]['mood'] != w[b['id']]['mood']])
shift = lambda t: float(np.interp(t, [a['t'] for a, _ in pairs], [b['t'] for _, b in pairs])) if pairs else t
if has('sounds.json'):
    mine = ours.read('sounds.json')['events']
    part('Sounds missing from ours', [f"{x['t']:.1f} {x['what']}" for x in real.read('sounds.json')['events'] if x['how'] == 'eye' and not any(abs(y['t'] - shift(x['t'])) < 2.5 and (y['what'] == x['what'] or y['what'] == 'knock or thump') for y in mine)])
cols = ['t', 'e', 'who', 'does', 'look', 'face', 'note']
A, B = table(real, 'acts.tsv', cols), table(ours, 'acts.tsv', cols)
if B:
    part('Moves missing from ours (same person, within 3 s)', [f"{x['t']} {x['who']} {x['does']}" for x in A if not any(y['who'] == x['who'] and abs(float(y['t']) - shift(float(x['t']))) < 3 for y in B)])
else:
    out += ['_No acts.tsv in ours: moves not compared._', '']
if has('camera.json'):
    ca, cb = (s.read('camera.json')['seconds'] for s in (real, ours))
    m = lambda c, k: float(np.mean([x[k] for x in c]))
    part('Camera and light, whole scene', [f'{n}: {m(ca, k):.1f} in the video, {m(cb, k):.1f} in ours' for k, n in (('shake', 'shake, degrees a second'), ('light', 'brightness 0-255'), ('warm', 'warm (+) or cool (-)'))])
if has('place.json'):
    part('Camera height', [f"{real.read('place.json')['cameraHeight']['value']} m in the video, {ours.read('place.json')['cameraHeight']['value']} in ours"])
with open(ours.path('differences.md'), 'w') as f:
    f.write('\n'.join(out))
print(f'{len(pairs)} of {len(R)} lines found in ours; wrote', ours.path('differences.md'))
