"""join.py <study>: put every clip on one clock.
Checks each part's start against the sound of the part before it, corrects video.json, writes work/clock.wav,
and one picture per second in work/sheets (six rows of five, stamped).
video.json: {"title": "...", "source": "link", "seconds": 665, "people": {"officer": "wears the camera"},
 "parts": [{"file": "part1.mp4", "at": 0}, {"file": "part2.mp4", "at": 107}],   'at' may be a few seconds off
 "hide": [[52, 70]],   seconds that show papers or an address
 "lens": 120}          degrees across the picture, if you know it"""
import os, wave
import cv2, numpy as np
from scipy.signal import fftconvolve
from common import decode, study_from_args

s = study_from_args(__doc__)
RATE = 44100
os.makedirs(s.path('work', 'sheets'), exist_ok=True)
whole = np.zeros(0, np.float32)
for i, part in enumerate(s.cfg['parts']):
    a = decode(s.path(part['file']), RATE)
    if i:
        probe = a[RATE : int(2.5 * RATE)]
        lo = max(0, int((part['at'] - 11) * RATE))
        hay = whole[lo:]
        x = fftconvolve(hay, probe[::-1], mode='valid') if len(hay) > len(probe) else np.zeros(1)
        k = int(np.argmax(x))
        match = x[k] / (np.linalg.norm(probe) * np.linalg.norm(hay[k : k + len(probe)]) + 1e-9)
        if match > 0.9:
            part['at'] = round((lo + k) / RATE - 1, 3)
        else:
            print(f"part {i + 1}: no overlap found (match {match:.2f}); keeping {part['at']} s from video.json")
        part['match'] = round(float(match), 3)
    at = int(round(part['at'] * RATE))
    whole = np.concatenate([whole[:at], np.zeros(max(0, at - len(whole)), np.float32), a])
with wave.open(s.path('work', 'clock.wav'), 'wb') as w:
    w.setnchannels(1), w.setsampwidth(2), w.setframerate(RATE)
    w.writeframes((np.clip(whole, -1, 1) * 32767).astype(np.int16).tobytes())
s.cfg['seconds'] = round(len(whole) / RATE, 2)
s.write('video.json', s.cfg)
hide = s.cfg.get('hide', [])
cells = []


def flush():
    if not cells:
        return
    t0 = cells[0][0]
    pics = [p for _, p in cells] + [np.zeros_like(cells[0][1])] * (30 - len(cells))
    cv2.imwrite(s.path('work', 'sheets', f'{int(t0):04d}.jpg'), np.vstack([np.hstack(pics[r : r + 5]) for r in range(0, 30, 5)]))
    cells.clear()


for t, img in s.frames(1.0, 384):
    if any(a <= t <= b for a, b in hide):
        img = np.zeros_like(img)
    cv2.putText(img, f'{t:.0f}', (4, 26), 0, 0.9, (0, 255, 255), 2)
    cells.append((t, img))
    if len(cells) == 30:
        flush()
flush()
