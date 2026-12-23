"""place.py <study>: rough sizes and distances from marks a person puts on a few stills, into place.json.
A chest camera has a very wide, bent lens, so a ruler on the picture lies. This turns each marked point into a
direction first (lens width from video.json 'lens', default 120 degrees across, a guess), then measures with those.
marks.tsv, points as x,y on a picture 960 wide (stills with a grid: sheets.py):
  time  horizon  name  x,y x,y            two far points on the horizon: which way is up at that moment
  time  size     name  x,y x,y  metres    a thing of known size, seen square on: gives how far away it is
  time  height   name  x,y  metres        a ground point that far away: gives how high the camera is
  time  ground   name  x,y                how far away that ground point is, and to which side
  time  span     name  x,y x,y            metres between two ground points
  time  tall     name  x,y x,y            base and top: how tall
Every answer is 'measured from a guess of the lens': take it as good to about 20 percent."""
import json
import numpy as np
from common import study_from_args

s = study_from_args(__doc__)
W, H = 960, 540
F = W / np.radians(s.cfg.get('lens', 120))


def ray(p):
    d = np.array([p[0] - W / 2, H / 2 - p[1]])
    r = np.hypot(*d)
    th = r / F
    return np.array([*(np.sin(th) * d / max(r, 1e-6)), np.cos(th)])


rows = []
with open(s.path('marks.tsv')) as f:
    for r in f:
        if r.strip() and not r.startswith('#'):
            c = r.rstrip('\n').split('\t')
            rows.append((float(c[0]), c[1], c[2], [tuple(map(float, p.split(','))) for p in c[3].split()], float(c[4]) if len(c) > 4 and c[4] else None))
up, out, heights = {}, [], []
for t, kind, name, p, _ in rows:
    if kind == 'horizon':
        n = np.cross(ray(p[0]), ray(p[1]))
        n = n / np.linalg.norm(n) * (1 if n[1] > 0 else -1)
        up[t] = n
        out.append({'t': t, 'what': 'camera tips down', 'value': round(float(np.degrees(np.arcsin(-n[2])) * -1), 1), 'unit': 'degrees'})
for t, kind, name, p, m in rows:
    if kind == 'height':
        dep = np.arcsin(-ray(p[0]) @ up[t])
        heights.append(m * np.tan(dep))
        out.append({'t': t, 'what': f'camera height ({name})', 'value': round(float(heights[-1]), 2), 'unit': 'm'})
cam = float(np.median(heights)) if heights else 1.3


def ground(t, p):
    r, n = ray(p), up[t]
    dep = np.arcsin(-r @ n)
    ahead = np.array([0, 0, 1.0]) - n[2] * n
    ahead /= np.linalg.norm(ahead)
    side = np.cross(n, ahead)
    d = cam / np.tan(max(dep, 0.01))
    flat = np.array([r @ side, r @ ahead])
    return d * flat / np.linalg.norm(flat)


for t, kind, name, p, m in rows:
    e = {'t': t, 'what': name, 'unit': 'm'}
    if kind == 'size':
        e['value'] = m / (2 * np.tan(np.arccos(np.clip(ray(p[0]) @ ray(p[1]), -1, 1)) / 2))
        e['what'] = f'camera to {name}'
    elif kind == 'ground':
        g = ground(t, p[0])
        e['value'], e['toTheRight'] = np.hypot(*g), round(float(g[0]), 1)
        e['what'] = f'camera to {name}'
    elif kind == 'span':
        e['value'] = np.hypot(*(ground(t, p[0]) - ground(t, p[1])))
    elif kind == 'tall':
        d = np.hypot(*ground(t, p[0]))
        e['value'] = cam + d * np.tan(np.arcsin(ray(p[1]) @ up[t]))
    else:
        continue
    e['value'] = round(float(e['value']), 1)
    out.append(e)
out.sort(key=lambda e: e['t'])
s.write('place.json', {'cameraHeight': {'value': round(cam, 2), 'unit': 'm', 'how': 'measured', 'from': [round(float(h), 2) for h in heights]},
                       'lensDegreesAcross': {'value': s.cfg.get('lens', 120), 'how': 'guess'}, 'about': 'good to about 20 percent', 'how': 'measured', 'items': out})
for e in out:
    print(e['t'], e['what'], e['value'], e['unit'], e.get('toTheRight', ''))
