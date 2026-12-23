"""mood.py <study>: each person's mood over time and every jump with its cause, into mood.json.
Three things are kept apart on purpose, because loud is not the same as angry:
  heat    how worked up the voice is against that person's own usual voice (measured: loudness, pitch, effort, pace)
  words   what the words are doing (a word list: refusing, pleading, swearing, thanking, ordering, joking)
  mood    the name for it, from mood-checked.tsv, which a person fills in after watching (start, end, who, mood, why)
A jump is a change of heat of 1 or more between a line and that person's lines just before it, or a new mood in
mood-checked.tsv. The cause offered is what happened just before; 'guess' until jumps-checked.tsv says otherwise
(time, who, cause, 'real' or 'false', note)."""
import re
import numpy as np
from common import study_from_args, table

s = study_from_args(__doc__)
lines = {l['id']: l for l in s.lines()}
voice = s.read('voice.json')['lines']
WORDS = {
    'swears': r"\b(damn|hell|shit|bullshit|ass|fuck\w*|god)\b", 'refuses': r"\b(no|not|won't|ain't|don't|can't|nope|never)\b",
    'orders': r"^(get|step|stop|put|turn|roll|give|sit|lay|stand|come|open|let me|hold|stay)\b", 'pleads': r"\b(please|help me|hurts?|let me go|come on)\b",
    'thanks': r"\b(thank|appreciate|yes sir|yes ma'am|yes, ma'am|okay|all right)\b", 'explains': r"\b(because|so that|reason|means|have to|need to)\b",
}


checked = table(s, 'mood-checked.tsv', ['t', 'e', 'who', 'mood', 'why'])
jumps_checked = table(s, 'jumps-checked.tsv', ['t', 'who', 'cause', 'verdict', 'note'])
acts = [{**x, 't': float(x['t'])} for x in table(s, 'acts.tsv', ['t', 'e', 'who', 'does', 'look', 'face', 'note'])]
sounds = [x for x in s.read('sounds.json', {}).get('events', []) if x['how'] == 'eye' and x['e'] - x['t'] < 30]  # a tool's own label is too shaky to be a cause
out, jumps = [], []
for who in dict.fromkeys(v['who'] for v in voice):
    mine = [v for v in voice if v['who'] == who]
    prev_mood = None
    seen = []
    for v in mine:
        parts = [(v.get('zLoud'), 0.35), (v.get('zPitch'), 0.3), (v.get('zEffort'), 0.2), (v.get('zPace'), 0.15)]
        have = [(np.clip(z, -3, 4), w) for z, w in parts if z is not None]
        heat = round(float(sum(z * w for z, w in have) / sum(w for _, w in have)), 2) if have else None
        text = lines[v['id']]['text']
        mid = (v['t'] + v['e']) / 2
        m = next((c for c in checked if c['who'] == who and float(c['t']) <= mid < float(c['e'])), None)
        row = {'line': v['id'], 't': v['t'], 'who': who, 'heat': heat, 'words': [k for k, r in WORDS.items() if re.search(r, text.lower())],
               'mood': m['mood'] if m else None, 'how': 'eye' if m else 'measured'}
        if v['over'] and heat is not None:
            row['note'] = 'two people talk at once here, so heat is less sure'
        out.append(row)
        base = float(np.median(seen[-3:])) if len(seen) >= 2 else None
        step = heat - base if heat is not None and base is not None else 0
        new = bool(m and prev_mood and m['mood'] != prev_mood)
        if abs(step) >= 1 or new:
            before = [x for x in lines.values() if x['who'] != who and x['t'] < v['t'] and v['t'] - x['e'] < 6]
            near = [(x['t'], f"{x['who']}: {x['text']}") for x in before[-1:]]
            near += [(x['t'], f"{x['who']} {x['does']}") for x in acts if -4 < x['t'] - v['t'] <= 0.3][-1:]
            near += [(x['t'], x['what']) for x in sounds if -3 < x['t'] - v['t'] <= 0.3][-1:]
            j = {'t': v['t'], 'line': v['id'], 'who': who, 'step': round(step, 2), 'from': prev_mood, 'to': row['mood'],
                 'cause': '; '.join(c for _, c in sorted(near)[-2:]) or 'nothing recorded just before', 'how': 'guess'}
            c = next((c for c in jumps_checked if c['who'] == who and abs(float(c['t']) - v['t']) < 1.0), None)
            if c:
                j.update(cause=c['cause'] or j['cause'], how='eye', real=c['verdict'] != 'false', **({'note': c['note']} if c.get('note') else {}))
            elif m and new:
                j.update(cause=m.get('why') or j['cause'], how='eye', real=True)
            jumps.append(j)
        if heat is not None:
            seen.append(heat)
        if m:
            prev_mood = m['mood']
out.sort(key=lambda r: r['t'])
jumps.sort(key=lambda r: r['t'])
s.write('mood.json', {'spans': checked, 'lines': out, 'jumps': jumps})
print(len(jumps), 'jumps,', sum(j['how'] == 'guess' for j in jumps), 'not checked against the clip')
