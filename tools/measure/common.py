"""Shared bits for tools/measure: the study folder, its video.json, and the one clock every file uses."""
import json, os, subprocess, sys
import numpy as np

SR = 16000


class Study:
    """A folder outside the repository (it holds real people). video.json lists the parts and people."""

    def __init__(self, folder):
        self.dir = os.path.abspath(folder)
        self.cfg = self.read('video.json')

    def path(self, *p):
        return os.path.join(self.dir, *p)

    def read(self, name, default=None):
        if default is not None and not os.path.exists(self.path(name)):
            return default
        with open(self.path(name)) as f:
            return json.load(f)

    def write(self, name, data):
        os.makedirs(os.path.dirname(self.path(name)) or '.', exist_ok=True)
        with open(self.path(name), 'w') as f:
            json.dump(data, f, indent=1, ensure_ascii=False)
        print('wrote', self.path(name))

    def audio(self, sr=SR):
        """The whole soundtrack on the study's clock, mono, made by join.py."""
        return decode(self.path('work', 'clock.wav'), sr)

    def lines(self):
        return self.read('lines.json')['lines']

    def frames(self, every, width=None, start=0.0, end=None):
        """(time, picture) on the study's clock. OpenCV honours the clips' edit lists; ffmpeg's fps filter does not."""
        import cv2

        nxt = start
        parts = self.cfg['parts']
        for k, part in enumerate(parts):
            stop = parts[k + 1]['at'] if k + 1 < len(parts) else float('inf')
            if end is not None:
                stop = min(stop, end)
            if stop <= nxt:
                continue
            cap = cv2.VideoCapture(self.path(part['file']))
            while nxt < stop - 1e-3:
                if not cap.grab():
                    break
                t = part['at'] + cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
                if t < nxt - 1e-3:
                    continue
                ok, img = cap.retrieve()
                if not ok:
                    break
                if width:
                    img = cv2.resize(img, (width, round(img.shape[0] * width / img.shape[1])))
                yield round(nxt, 3), img
                nxt += every
            cap.release()


# how numbers and codes are said out loud
NUM = {'303': 'three oh three', '305': 'three oh five', '16th': 'sixteenth', '70': 'seventy', '10-4': 'ten four', '10-9': 'ten nine', '10-22': 'ten twenty two', '$80': 'eighty dollars', '80': 'eighty', '6': 'six', '65': 'sixty five', '74': 'seventy four', 'ems': 'e m s', 'dep': 'd e p', 'x\'s': 'exes', '10-4,': 'ten four'}


def decode(path, sr=SR):
    raw = subprocess.run(
        ['ffmpeg', '-v', 'error', '-i', path, '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'],
        capture_output=True, check=True,
    ).stdout
    return np.frombuffer(raw, np.float32).copy()


def study_from_args(doc):
    if len(sys.argv) < 2:
        sys.exit(doc)
    return Study(sys.argv[1])


def table(study, name, cols):
    """Rows of a tab-separated notes file; # starts a comment; empty if the file is not there."""
    if not os.path.exists(study.path(name)):
        return []
    with open(study.path(name)) as f:
        return [dict(zip(cols, r.rstrip('\n').split('\t'))) for r in f if r.strip() and not r.startswith('#')]
