"""Lists what is wrong with the recordings `scan.py` measured: `python3 tools/audio-scan/report.py DIR [texts.json]`.

Writes DIR/faults.json (every fault with its number) and DIR/redo.json (the ones only a new recording can fix:
speaker, key, text, fault, measured number)."""
import json, os, re, sys, collections
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
D = sys.argv[1] if len(sys.argv) > 1 else f'{ROOT}/audio-scan-out'
VOICE = f'{ROOT}/packages/client/public/voice'
S = [json.loads(l) for l in open(f'{D}/clips.jsonl')]
S = {s['id']: s for s in S}
index = json.load(open(f'{VOICE}/index.json'))['clips']
trim = json.load(open(f'{VOICE}/trim.json'))['clips']
levels = json.load(open(f'{VOICE}/castLevels.json'))
windows = json.load(open(f'{VOICE}/castTrim.json'))
cast = json.load(open(f'{ROOT}/content/voices/cast.json'))
text = {}
for l in json.load(open(f'{ROOT}/content/voices/lines.json')): text[l['key']] = l['text']
# Lines written elsewhere (scripts, code) can be handed in: a table of key to words.
if len(sys.argv) > 2: text.update(json.load(open(sys.argv[2])))
base = lambda k: re.sub(r'-t\d+$', '', k)
faults = []


def add(id_, fault, n, redo=False):
    key = id_.split('/')[-1]
    who = id_.split('/')[1] if id_.startswith('cast/') else id_.split('/')[0]
    faults.append(dict(id=id_, speaker=who, key=key, text=text.get(base(key), key), fault=fault, measured=n, redo=redo))


# Files against the lists, both ways.
on_disk = {os.path.relpath(os.path.join(d, f), VOICE) for d, _, fs in os.walk(VOICE) for f in fs if f.endswith('.m4a')}
listed = set(index.values()) | {f'cast/{k}.m4a' for k in cast['seconds']}
for f in sorted(on_disk - listed): add(f[:-4], 'file nobody plays', 0)
for f in sorted(listed - on_disk): add(f[:-4], 'listed but no file', 0, True)
for k in index:
    if k not in trim: add(k, 'no trim entry', 0)
for k in cast['seconds']:
    if k not in levels: add('cast/' + k, 'no level entry', 0)

wps = collections.defaultdict(list)
rows = []
for id_, s in S.items():
    if s.get('missing') or s.get('broken') or s.get('silent') or 'voiced' not in s:
        if not s.get('missing'): add(id_, 'broken or silent file', s.get('dur', 0), True)
        continue
    sfx = id_.startswith('sfx/'); react = '/reaction/' in id_
    if id_.startswith('cast/'): a, n, g = 0, s['dur'], levels.get(id_[5:], 1)
    elif sfx: a, n, g = 0, s['dur'], 1
    else: a, n, g = trim.get(id_, [0, s['dur'], 1])
    lead = max(0, s['lead'] - a); tail = max(0, a + n - (s['dur'] - s['tail']))
    dbg = 20 * np.log10(g)
    s.update(gain=g, heardLead=lead, heardTail=tail, heard=s['level'] + dbg, hiss=s['floor'] + dbg, snr=s['level'] - s['floor'], body=s['dur'] - s['lead'] - s['tail'])
    rows.append(s)
    if not sfx and not react:
        t = text.get(base(id_.split('/')[-1]))
        # Spoken length goes by letters: "911" and "okay" are not one word each.
        if t:
            t = re.sub(r'\([^)]*\)', '', t)  # what stands in brackets is not said
            letters = len(re.sub(r'[^a-z]', '', t.lower())) + 5 * len(re.findall(r'\d', t))
            s['cps'] = letters / max(0.05, s['body']); s['letters'] = letters
            wps[id_.split('/')[1] if id_.startswith('cast/') else id_.split('/')[0]].append(s['cps'])

for s in rows:
    id_ = s['id']; sfx = id_.startswith('sfx/'); react = '/reaction/' in id_
    want = -28 if id_.startswith('dispatch/') else -15.7
    if not sfx and s['heard'] < want - 4: add(id_, 'far too soft even after its gain', round(s['heard'], 1), True)
    if s['clip'] > 40: add(id_, 'flat-topped (clipped) samples', s['clip'], not sfx)
    if abs(s['dc']) > 0.01: add(id_, 'DC offset', s['dc'])
    if s['startDb'] + (0 if sfx else 20 * np.log10(s['gain'])) > -26 and s['start'] > 0.1 and s['lead'] < 0.02 and not sfx and not react: add(id_, 'starts mid-sound', s['start'], True)
    if s['stopDb'] + (0 if sfx else 20 * np.log10(s['gain'])) > -26 and s['stop'] > 0.05 and s['tail'] < 0.02: add(id_, 'stops mid-sound', s['stop'], not sfx)
    if id_.startswith('cast/') and id_[5:] in windows:
        w = windows[id_[5:]]; s['heardLead'] = max(0, s['lead'] - w[0]); s['heardTail'] = max(0, w[0] + w[1] - s['dur'] + s['tail'])
    if s['heardLead'] > 0.35: add(id_, 'silence before', round(s['heardLead'], 2))
    if s['heardTail'] > 0.6: add(id_, 'silence after', round(s['heardTail'], 2))
    if not sfx and s['gap'] > 1.6: add(id_, 'long hole in the middle', s['gap'], True)
    if not sfx and not react and s['snr'] < 18 and s['dur'] > 1: add(id_, 'noisy recording', round(s['snr'], 1), True)
    if s.get('low', 0) > 0.5 and not sfx: add(id_, 'rumble, or a very deep voice', s['low'])
    if 'cps' in s and s['letters'] >= 8:
        if s['cps'] > 27: add(id_, 'too short for its words (cut off or words missing)', round(s['cps'], 1), True)
        elif s['cps'] < 5 and s['body'] > 2.5: add(id_, 'too long for its words (babble or dragging)', round(s['cps'], 1), True)
same = collections.defaultdict(list)
for s in rows: same[s['md5']].append(s['id'])
for ids in same.values():
    keys = {base(i.split('/')[-1]) for i in ids}
    if len(keys) > 1:
        for i in ids: add(i, 'same sound as ' + next(x for x in ids if x != i), len(ids), True)
json.dump(faults, open(f'{D}/faults.json', 'w'), indent=1)
json.dump([{k: f[k] for k in ('speaker', 'key', 'text', 'fault', 'measured', 'id')} for f in faults if f['redo']], open(f'{D}/redo.json', 'w'), indent=1)
print(len(rows), 'measured;', len(faults), 'faults')
for k, n in collections.Counter(re.sub(r'same sound.*', 'same sound as another line', f['fault']) for f in faults).most_common(): print(f'{n:6} {k}')
A = lambda k, r=rows: np.array([s[k] for s in r if s.get(k) is not None])
for k in ('heard', 'peak', 'heardLead', 'heardTail', 'gap', 'snr', 'cps', 'low'):
    a = A(k); print(f'{k:10}', np.round(np.percentile(a, [0, 0.5, 5, 50, 95, 99.5, 100]), 2))
