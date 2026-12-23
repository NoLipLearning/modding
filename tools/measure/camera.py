"""camera.py <study> [degrees across the picture]: how the camera turns, shakes and leans, and the light, into camera.json.
Follows points of the background between frames 10 times a second. Turn, tip and lean are measured in the picture and
changed to degrees with the lens width (default 120, a guess for a chest camera: say so when you quote degrees).
Cuts (no points in common) are listed. Light: brightness 0-255, and how blue or yellow the picture is."""
import sys
import cv2, numpy as np
from common import study_from_args

s = study_from_args(__doc__)
WIDE = float(sys.argv[2]) if len(sys.argv) > 2 else 120.0
STEP, W = 0.1, 480
prev, rows, cuts = None, [], []
for t, img in s.frames(STEP, W):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    b, gr, r = img.reshape(-1, 3).mean(0)
    row = {'t': t, 'light': float(g.mean()), 'warm': float(r - b), 'yaw': 0.0, 'pitch': 0.0, 'roll': 0.0, 'ok': 0}
    if prev is not None:
        mask = np.zeros_like(g)
        mask[: int(g.shape[0] * 0.8), int(W * 0.06) : int(W * 0.94)] = 255  # leaves out the watermark and the officer's hands
        p = cv2.goodFeaturesToTrack(prev, 250, 0.01, 8, mask=mask)
        if p is not None and len(p) > 12:
            q, st, _ = cv2.calcOpticalFlowPyrLK(prev, g, p, None, winSize=(21, 21), maxLevel=4)
            good = st[:, 0] == 1
            M, inl = cv2.estimateAffinePartial2D(p[good], q[good], ransacReprojThreshold=2) if good.sum() > 10 else (None, None)
            if M is not None and inl.sum() > 8:
                c = M @ np.array([W / 2, g.shape[0] / 2, 1]) - np.array([W / 2, g.shape[0] / 2])
                row.update(yaw=-c[0] * WIDE / W, pitch=c[1] * WIDE / W, roll=-np.degrees(np.arctan2(M[1, 0], M[0, 0])), ok=int(inl.sum()) / max(1, len(p)))
        h0, h1 = (cv2.calcHist([x], [0], None, [32], [0, 256]) for x in (prev, g))
        if row['ok'] < 0.08 and cv2.compareHist(h0, h1, cv2.HISTCMP_CORREL) < 0.7:
            cuts.append(t)
    rows.append(row)
    prev = g
A = {k: np.array([r[k] for r in rows]) for k in rows[0]}
sec = []
n = round(1 / STEP)
for i in range(0, len(rows) - 1, n):
    j = slice(i, i + n)
    y, p, o = A['yaw'][j], A['pitch'][j], A['roll'][j]
    jerk = np.hypot(np.diff(y, prepend=y[0]), np.diff(p, prepend=p[0]))
    sec.append({'t': round(float(A['t'][i])), 'turn': round(float(y.sum()), 1), 'tip': round(float(p.sum()), 1), 'lean': round(float(o.sum()), 1),
                'shake': round(float(jerk.mean() / STEP), 1), 'followed': round(float(A['ok'][j].mean()), 2),
                'light': round(float(A['light'][j].mean())), 'warm': round(float(A['warm'][j].mean()))})
turns = []
for x in sec:
    d = 1 if x['turn'] > 0 else -1
    if abs(x['turn']) >= 12:
        if turns and turns[-1]['e'] == x['t'] and turns[-1]['deg'] * d > 0:
            turns[-1]['e'], turns[-1]['deg'] = x['t'] + 1, round(turns[-1]['deg'] + x['turn'], 1)
        else:
            turns.append({'t': x['t'], 'e': x['t'] + 1, 'deg': x['turn']})
s.write('camera.json', {'lensDegreesAcross': {'value': WIDE, 'how': 'guess'}, 'signs': 'turn + is right, tip + is up, lean + is clockwise; per second, degrees; shake is degrees a second of jitter',
                        'how': 'measured', 'cuts': cuts, 'turns': turns, 'seconds': sec})
print(len(sec), 'seconds;', len(cuts), 'possible cuts', cuts[:20], ';', len(turns), 'big turns')
