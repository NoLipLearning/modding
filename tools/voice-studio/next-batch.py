"""Hand Voice Studio lines that are written but not in the game yet, so they can be recorded first.

  python3 tools/voice-studio/next-batch.py <batch.json> <git branch the lines are on> [ready.json ...]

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


def main(batch: str, branch: str, *ready: str) -> None:
    def show(path: str, at: str = branch):
        return json.loads(subprocess.run(['git', 'show', f'{at}:{path}'], capture_output=True, check=True, cwd=HERE).stdout)
    b = json.loads(Path(batch).read_text(encoding='utf8'))
    game = {f'{l["voice"]}/{l["key"]}': l['text'] for l in show('content/voices/lines.json')}
    sheet = {c['id']: c for c in show('packages/client/public/cast/cast.json')['characters']}
    known = {c['id'] for c in show('packages/client/public/cast/cast.json', 'origin/claude/practical-edison-bwcrqu')['characters']}
    says = {(c['id'], l['k']): l['t'] for c in sheet.values() for l in c['lines']}
    plain = lambda t: re.sub(r'\W+', ' ', t or '').strip().lower()
    hints = show('tools/voice-studio/voices.json')
    lines, new, seen, waiting = [], {}, set(), 0
    for l in b['lines']:
        pid, k = l['character'], f'{l["voice"]}/{l["key"]}'
        text = game.get(k) if pid == 'officer' else says.get((pid, k))  # the sheet's own spelling: then the clip still counts after the merge
        if plain(text) != plain(l['text']):
            sys.exit(f'{pid} {k}: not said on {branch}, or in other words. Make the batch (and tools/cast-sheet.py) again.')
        if l['voice'] == 'dispatch':  # Eric has not picked the dispatcher's new voice yet
            waiting += 1
            continue
        if (pid, k) in seen:  # the officer says it in two calls: one recording
            continue
        seen.add((pid, k))
        lines.append(dict(call=l['call'], who=pid, k=k, t=text))
        if pid != 'officer' and pid not in known and pid not in new:
            c = sheet[pid]
            new[pid] = {**{x: c[x] for x in ('id', 'group', 'name', 'call', 'bio', 'quote', 'where', 'slot', 'sex', 'look') if x in c},
                        'hint': hints[pid], 'lines': []}
    lines.sort(key=lambda l: b['calls'].index(l['call']))
    calls, people = list(b['calls']), list(new.values())
    for f in reversed(ready):
        d = json.loads(Path(f).read_text(encoding='utf8'))
        if lost := {l['who'] for l in d['lines']} - set(sheet) - {p['id'] for p in d['people']}:
            sys.exit(f'{f}: nobody knows {", ".join(sorted(lost))}.')
        calls, people, mine = d['calls'] + calls, d['people'] + people, {(l['who'], l['k']) for l in d['lines']}
        lines = d['lines'] + [l for l in lines if (l['who'], l['k']) not in mine]
    out = dict(calls=calls, people=people, lines=lines)
    (HERE / 'next-batch.json').write_text(json.dumps(out, indent=1, ensure_ascii=False) + '\n', encoding='utf8')
    print(f'{len(lines)} lines, {len({l["who"] for l in lines})} people, new: {", ".join(p["id"] for p in people) or "nobody"}. '
          f'Left out: {waiting} dispatch and Dozer lines, until that voice is picked.')


if __name__ == '__main__':
    main(*sys.argv[1:])
