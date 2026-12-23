"""Hand Voice Studio lines that are written but not in the game yet, so they can be recorded first.

  python3 tools/voice-studio/next-batch.py <batch.json> <git branch the lines are on> [batch.json or ready.json ...]

Give every batch that is not in the game yet, in the order to record them: only what is in the newest file gets recorded.

A ready.json is a whole call in next-batch.json's own shape, made by its own script (the Real Calls are not on the cast
sheet). Those calls go first. A line may say `how` it is said ("shouting, out of breath"): style words over the voice.

Writes tools/voice-studio/next-batch.json. Merge that file into the game branch: the studio reads it from there and shows a
"Record new calls" button. Only lines from the newest file are recorded, so run this again whenever the words change. Once the
calls are in the game and recorded, delete next-batch.json.
"""
import json
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROLES = {'officer', 'dispatch', 'dozer'}  # one shared voice each: their words are checked against the line list


def main(batch: str, branch: str, *more: str) -> None:
    def show(path: str, at: str = branch):
        return json.loads(subprocess.run(['git', 'show', f'{at}:{path}'], capture_output=True, check=True, cwd=HERE).stdout)
    files = [json.loads(Path(f).read_text(encoding='utf8')) for f in (batch, *more)]
    batches, ready = [d for d in files if 'batch' in d], [(f, d) for f, d in zip((batch, *more), files) if 'batch' not in d]
    b = dict(lines=[l for d in batches for l in d['lines']], calls=list(dict.fromkeys(c for d in batches for c in d['calls'] if c != 'shared')) + ['shared'])
    game = {f'{l["voice"]}/{l["key"]}': l['text'] for l in show('content/voices/lines.json')}
    sheet = {c['id']: c for c in show('packages/client/public/cast/cast.json')['characters']}
    known = {c['id'] for c in show('packages/client/public/cast/cast.json', 'origin/claude/practical-edison-bwcrqu')['characters']}
    says = {(c['id'], l['k']): l['t'] for c in sheet.values() for l in c['lines']}
    plain = lambda t: re.sub(r'\W+', ' ', t or '').strip().lower()
    hints = {**show('tools/voice-studio/voices.json'), **json.loads((HERE / 'voices.json').read_text(encoding='utf8'))}
    lines, new, seen = [], {}, set()
    for l in b['lines']:
        pid, k = l['character'], f'{l["voice"]}/{l["key"]}'
        text = None if pid in ROLES else says.get((pid, k))  # the sheet's own spelling: then the clip still counts after the merge
        if text is None:  # a role's line, or one the sheet gives to nobody in particular by now
            text = game.get(k)
        if plain(text) != plain(l['text']):
            sys.exit(f'{pid} {k}: not said on {branch}, or in other words. Make the batch (and tools/cast-sheet.py) again.')
        if (pid, k) in seen:  # the officer says it in two calls: one recording
            continue
        seen.add((pid, k))
        lines.append(dict(call=l['call'], who=pid, k=k, t=text))
        if pid not in ROLES and pid not in known and pid not in new:
            c = sheet[pid]
            new[pid] = {**{x: c[x] for x in ('id', 'group', 'name', 'call', 'bio', 'quote', 'where', 'slot', 'sex', 'look') if x in c},
                        'hint': hints[pid], 'lines': []}
    lines.sort(key=lambda l: b['calls'].index(l['call']))
    calls, people = list(b['calls']), list(new.values())
    for f, d in reversed(ready):
        if lost := {l['who'] for l in d['lines']} - set(sheet) - ROLES - {p['id'] for p in d['people']}:
            sys.exit(f'{f}: nobody knows {", ".join(sorted(lost))}.')
        calls, people, mine = d['calls'] + calls, d['people'] + people, {(l['who'], l['k']) for l in d['lines']}
        lines = d['lines'] + [l for l in lines if (l['who'], l['k']) not in mine]
    # The rest of the dispatcher's lines, last: one voice for the whole radio, not the old one on some calls
    have = {l['k'] for l in lines}
    lines += [dict(call='shared', who='dispatch', k=k, t=t) for k, t in game.items() if k.startswith('dispatch/') and k not in have and '{' not in t]
    out = dict(calls=calls, people=people, lines=lines)
    (HERE / 'next-batch.json').write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{len(lines)} lines, {len({l["who"] for l in lines})} people, new: {", ".join(p["id"] for p in people) or "nobody"}.')


if __name__ == '__main__':
    main(*sys.argv[1:])
