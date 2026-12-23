"""captions.py <study> <captions.vtt> [seconds]: the site's own captions as a third listener, work/heard-3.json.
'seconds' is taken off every time, if the captions belong to a copy that starts later (video.json's olderCopy is
used when it is there). Times inside a caption are spread over its words, so they are rough."""
import re, sys
from common import study_from_args

s = study_from_args(__doc__)
off = float(sys.argv[3]) if len(sys.argv) > 3 else 0
old = s.cfg.get('olderCopy')


def ours(t):
    if not old:
        return t - off
    fits = [t - d for k, (at, d) in enumerate(old['from']) if at <= t - d < (old['from'] + [[9e9, 0]])[k + 1][0]]
    return fits[-1] if fits else None


sec = lambda x: sum(float(p) * 60**k for k, p in enumerate(reversed(x.replace(',', '.').split(':'))))
cues = []
with open(sys.argv[2]) as f:
    for block in f.read().split('\n\n'):
        m = re.search(r'([\d:.,]+) --> ([\d:.,]+)', block)
        if m:
            text = re.sub(r'<[^>]*>|&gt;|&nbsp;|\[.*?\]', ' ', block[m.end() :].split('\n', 1)[-1])
            cues.append((sec(m[1]), sec(m[2]), text.split()))
out = []
last = []
for a, b, ws in cues:
    n = next((k for k in range(min(len(last), len(ws)), 0, -1) if last[-k:] == ws[:k]), 0)  # rolling captions repeat the line before
    last = ws or last
    for k, w in enumerate(ws[n:]):
        t = ours(a + (b - a) * k / max(1, len(ws) - n))
        if t is not None and t >= 0:
            out.append({'t': round(t, 2), 'e': round(t + 0.3, 2), 'w': w, 'p': 0.5})
s.write('work/heard-3.json', out)
print(len(out), 'words')
