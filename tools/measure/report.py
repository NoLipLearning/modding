"""report.py <study> [folder to copy to]: puts every measurement on one timeline: breakdown.json (for tools) and
breakdown.md (for people), and lists every stretch where nothing was recorded. Run it last, and again after any fix."""
import json, os, shutil, sys
from common import study_from_args, table

s = study_from_args(__doc__)
cfg = s.cfg
old = cfg.get('olderCopy')


def older(t):
    return round(t + [d for at, d in old['from'] if at <= t + 0.01][-1], 2) if old else None


def clock(t):
    return f'{int(t // 60)}:{t % 60:04.1f}'


lines, voice = s.lines(), {v['id']: v for v in s.read('voice.json')['lines']}
mood, sounds = s.read('mood.json'), s.read('sounds.json')['events']
bodies, camera, place = s.read('bodies.json'), s.read('camera.json'), s.read('place.json')
heat = {m['line']: m for m in mood['lines']}
acts = [{'t': float(a['t']), 'e': float(a['e']), 'who': a['who'], 'does': a['does'], 'looks': a.get('look') or None, 'face': a.get('face') or None,
         **({'note': a['note']} if a.get('note') else {}), 'how': 'eye'} for a in table(s, 'acts.tsv', ['t', 'e', 'who', 'does', 'look', 'face', 'note'])]
beats = [{'id': b['id'], 't': float(b['t']), 'e': float(b['e']), 'what': b['what']} for b in table(s, 'beats.tsv', ['id', 't', 'e', 'what'])]
notes = table(s, 'place-notes.tsv', ['what', 'value', 'how'])
after = table(s, 'after.tsv', ['t', 'who', 'words', 'note'])  # an extra piece from another copy, on its own clock
disputes = table(s, 'disputes.tsv', ['t', 'chosen', 'others', 'why'])
end = cfg['seconds']
BACK = ('wind on the microphone', 'engine or fan hum', 'siren')  # the tools' many short hits; the checked rows cover them


def holes(spans, least):
    out, at = [], 0.0
    for a, b in sorted(spans) + [(end, end)]:
        if a - at >= least:
            out.append({'t': round(at, 1), 'e': round(a, 1), 's': round(a - at, 1)})
        at = max(at, b)
    return out


said = [(l['t'], l['e']) for l in lines]
heard = [(x['t'], x['e']) for x in sounds if x['e'] - x['t'] < 30]  # wind or an idling engine does not fill a gap
shown = [(r['t'], r['t'] + 1 / bodies['rate']) for r in bodies['rows'] if r['people']]
followed = [(c['t'], c['t'] + 1) for c in camera['seconds'] if c['followed'] >= 0.25]
moves = lambda who: [(a['t'], a['e']) for a in acts if a['who'] == who]
main = [w for w in cfg['people'] if len(moves(w)) > 10]
gaps = {'nothing at all': holes(said + heard + [(a['t'], a['e']) for a in acts], 1), 'no word for 4 s or more': holes(said, 4), 'no word and no other sound': holes(said + heard, 1.5),
        **{f'no move noted for {w}': holes(moves(w), 2) for w in main}, 'no body found by the tool': holes(shown, 4), 'camera could not be followed': holes(followed, 1)}
unclear = [{'t': l['t'], 'line': l['id'], 'who': l['who'], 'text': l['text']} for l in lines if any(w.get('unclear') for w in l['words'])]
data = {
    'video': {k: cfg.get(k) for k in ('title', 'source', 'seconds')} | {'clock': 'seconds from the start of the video in source; tOld is the older copy'},
    'keepHidden': cfg.get('hide', []), 'people': cfg['people'], 'segments': beats, 'lines': lines, 'voice': s.read('voice.json'), 'mood': mood, 'sounds': sounds,
    'acts': acts, 'bodies': 'bodies.json (a row every %.1f s)' % (1 / bodies['rate']), 'camera': camera, 'place': {**place, 'notes': notes}, 'after': after, 'disputes': disputes, 'unclear': unclear, 'gaps': gaps,
}
if old:
    for k in ('segments', 'acts', 'sounds'):
        for x in data[k]:
            x['tOld'] = older(x['t'])
s.write('breakdown.json', data)

md = [f"# {cfg['title']}: everything measured", '', f"Source: {cfg['source']}, {clock(end)} long. Times are minutes:seconds of that video.",
      'Marks: **m** measured by a tool, **e** judged by eye or ear, **g** guessed. `[?]` is a word nobody can make out, `(word?)` a best guess.', '']
usual = data['voice']['usual']
md += ['## Usual voices', '', '| Who | Lines | Pitch (Hz) | Syllables a second | Usual wait before answering (s) |', '|---|---|---|---|---|']
md += [f"| {w} | {u['lines']} | {u['pitchHz']:.0f} | {u['pace']} | {u['wait']} |" for w, u in usual.items()]
md += ['', '## Mood over time (e)', '', '| From | To | Who | Mood | What brought it on |', '|---|---|---|---|---|']
md += [f"| {clock(float(m['t']))} | {clock(float(m['e']))} | {m['who']} | {m['mood']} | {m.get('why', '')} |" for m in sorted(mood['spans'], key=lambda m: float(m['t']))]
false = [j for j in mood['jumps'] if j.get('real') is False]
md += ['', f"{len(mood['jumps'])} jumps were flagged; {len(false)} turned out false when checked against the clip" + (': ' + '; '.join(f"{clock(j['t'])} {j['who']} ({j.get('note') or j['cause']})" for j in false) if false else '') + '.', '']
md += ['## The whole stop, in order', '', 'After each line: how worked up the voice is against that person\'s usual (0 usual, 2 far above), pitch, pace, and the wait before it.', '']
every = [('line', l['t'], l) for l in lines] + [('act', a['t'], a) for a in acts] + [('sound', x['t'], x) for x in sounds if x['how'] == 'eye' or x.get('agree') and x['what'] not in BACK]
todo = list(beats)
for kind, t, x in sorted(every, key=lambda q: (q[1], q[0])):
    while todo and todo[0]['t'] <= t + 0.05:
        b = todo.pop(0)
        md += ['', f"### {b['id']} ({clock(b['t'])} to {clock(b['e'])}): {b['what']}", '']
    if kind == 'line':
        v, h = voice[x['id']], heat.get(x['id'], {})
        words = ' '.join(f"({w['w']}?)" if w.get('unclear') and w['w'] != '[?]' else w['w'] for w in x['words'])
        bits = [f"heat {h['heat']:+.1f}" if h.get('heat') is not None else '', f"{v['pitchHz']} Hz" if v['pitchHz'] else 'pitch hidden by a siren or hum' if v.get('pitchMasked') else '', f"{v['pace']} syl/s", f"wait {v['wait']}" if v['wait'] > 0 else 'cuts in', f"over line {', '.join(map(str, x['over']))}" if x['over'] else '']
        md.append(f"- {clock(t)} **{x['who']}**: {words} _({'; '.join(b for b in bits if b)}; sure {x['sure']:.0%})_" + (f" {x['note']}" if x.get('note') else ''))
    elif kind == 'act':
        md.append(f"- {clock(t)}-{clock(x['e'])} {x['who']} {x['does']}" + (f"; looks {x['looks']}" if x['looks'] else '') + (f"; face: {x['face']}" if x['face'] else '') + (f" ({x['note']})" if x.get('note') else '') + ' (e)')
    else:
        md.append(f"- {clock(t)} [sound: {x['what']}{', ' + x['note'] if x.get('note') else ''}] ({x['how'][0]})")
if after:
    md += ['', '## Extra piece from another copy (times are that piece\'s own, e)', ''] + [f"- {clock(float(a['t']))} **{a['who']}**: {a['words']}" + (f" ({a['note']})" if a.get('note') else '') for a in after]
md += ['', '## Camera and light (m)', '', f"Height {place['cameraHeight']['value']} m. Lens about {place['lensDegreesAcross']['value']} degrees across (g).", '', '| Part | Shake (degrees a second) | Brightness 0-255 | Biggest turn |', '|---|---|---|---|']
for b in beats:
    q = [c for c in camera['seconds'] if b['t'] <= c['t'] + 0.5 < b['e']]
    if q:
        big = max(q, key=lambda c: abs(c['turn']))
        md.append(f"| {b['id']} | {sum(c['shake'] for c in q) / len(q):.0f} | {sum(c['light'] for c in q) / len(q):.0f} | {abs(big['turn']):.0f} degrees {'right' if big['turn'] > 0 else 'left'} in the second at {clock(big['t'])} |")
md += ['', '## Sizes and distances (m, good to about 20 percent)', ''] + [f"- {clock(i['t'])} {i['what']}: {i['value']} {i['unit']}" for i in place['items']]
md += [f"- {n['what']}: {n['value']} ({n['how']})" for n in notes]
md += ['', '## Words to be careful with', ''] + [f"- {clock(u['t'])} {u['who']}: {u['text']}" for u in unclear]
md += ['', 'Where the listeners disagreed, and what was kept:', ''] + [f"- {clock(float(d['t']))} kept \"{d['chosen']}\"; others heard {d['others']}. {d.get('why', '')}" for d in disputes]
md += ['', '## Stretches with nothing recorded', '']
for k, g in gaps.items():
    md.append(f"- {k}: " + (', '.join(f"{clock(x['t'])}-{clock(x['e'])}" for x in g[:25]) if g else 'none'))
with open(s.path('breakdown.md'), 'w') as f:
    f.write('\n'.join(md) + '\n')
print('nothing at all:', gaps['nothing at all'], '| unclear:', len(unclear))
if len(sys.argv) > 2:
    os.makedirs(sys.argv[2], exist_ok=True)
    for n in ('breakdown.json', 'breakdown.md', 'lines.json', 'bodies.json'):
        shutil.copyfile(s.path(n), os.path.join(sys.argv[2], n))
