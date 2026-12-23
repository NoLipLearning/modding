"""sounds.py <study>: every other sound with its time, into sounds.json.
Two listeners: YAMNet (Apache-2.0) every half second and AST (BSD-3) every 2.5 s, plus a plain knock finder that
marks sudden loud moments outside the words. Each event says which of them heard it. sounds-checked.tsv
(start, end, what, note) holds the ones confirmed against the picture; those win."""
import json, os
import numpy as np, torch
from common import SR, study_from_args

s = study_from_args(__doc__)
a = s.audio()
words = [w for l in s.read('lines.json', {'lines': []})['lines'] for w in l['words'] if w['t'] is not None]
SKIP = ('Speech', 'Narration', 'Conversation', 'Male speech', 'Female speech', 'Child speech', 'Inside', 'Outside', 'Silence', 'Speech synthesizer', 'Music', 'Animal', 'Domestic', 'Vehicle', 'Environmental')
# labels these listeners mix up; one plain name each
SAME = {
    'wind on the microphone': ('Wind', 'Wind noise (microphone)', 'Boat, Water vehicle', 'Motorboat, speedboat', 'Sailboat, sailing ship', 'Rowboat, canoe, kayak', 'Ocean', 'Waves, surf', 'Water', 'Slosh', 'Rustling leaves', 'Flap'),
    'engine or fan hum': ('Motor vehicle (road)', 'Car', 'Truck', 'Bus', 'Motorcycle', 'Engine', 'Mechanical fan', 'Air conditioning', 'Aircraft', 'Aircraft engine', 'Fixed-wing aircraft, airplane', 'Propeller, airscrew', 'Helicopter', 'Mechanisms', 'Car passing by', 'Traffic noise, roadway noise', 'Accelerating, revving, vroom'),
    'siren': ('Siren', 'Police car (siren)', 'Emergency vehicle', 'Fire engine, fire truck (siren)', 'Ambulance (siren)', 'Alarm', 'Car alarm'),
    'beep or buzz': ('Buzzer', 'Beep, bleep', 'Telephone dialing, DTMF', 'Telephone', 'Smoke detector, smoke alarm', 'Dial tone', 'Reversing beeps'),
    'a cry or groan': ('Screaming', 'Crying, sobbing', 'Wail, moan', 'Whimper', 'Groan', 'Cat', 'Meow', 'Caterwaul', 'Goat', 'Bleat', 'Sheep', 'Baby cry, infant cry', 'Livestock, farm animals, working animals'),
}
SAME = {label: name for name, labels in SAME.items() for label in labels}
MODELS = os.environ.get('MEASURE_MODELS', os.path.expanduser('~/.cache/measure'))


def listen():
    hits = []
    from mediapipe.tasks import python as mp
    from mediapipe.tasks.python import audio, components

    opt = audio.AudioClassifierOptions(base_options=mp.BaseOptions(model_asset_path=os.path.join(MODELS, 'yamnet.tflite')), max_results=8, score_threshold=0.12)
    with audio.AudioClassifier.create_from_options(opt) as c:
        for off in (0.0, 0.4875):
            x = a[int(off * SR) :]
            for r in c.classify(components.containers.AudioData.create_from_array(x.astype(np.float32), SR)):
                t = off + r.timestamp_ms / 1000
                hits += [(t, t + 0.975, k.category_name, k.score, 'yamnet') for k in r.classifications[0].categories if not k.category_name.startswith(SKIP)]

    from transformers import ASTFeatureExtractor, ASTForAudioClassification

    name = 'MIT/ast-finetuned-audioset-10-10-0.4593'
    fe, net = ASTFeatureExtractor.from_pretrained(name), ASTForAudioClassification.from_pretrained(name).eval()
    for t in np.arange(0, len(a) / SR - 1, 2.5):
        x = a[int(t * SR) : int((t + 5) * SR)]
        with torch.inference_mode():
            p = torch.sigmoid(net(**fe(x, sampling_rate=SR, return_tensors='pt')).logits[0]).numpy()
        hits += [(t, t + 5, net.config.id2label[i], float(p[i]), 'ast') for i in np.argsort(-p)[:8] if p[i] > 0.06 and not net.config.id2label[i].startswith(SKIP)]
    return hits


kept, src = s.path('work', 'sound-hits.json'), s.path('work', 'clock.wav')
if os.path.exists(kept) and os.path.getmtime(kept) > os.path.getmtime(src):
    hits = s.read('work/sound-hits.json')  # the slow part is kept, so adding a checked sound is quick
else:
    hits = [[float(h[0]), float(h[1]), h[2], float(h[3]), h[4]] for h in listen()]
    with open(kept, 'w') as f:
        json.dump(hits, f)

hits = [(h[0], h[1], SAME.get(h[2], h[2]), h[3], h[4]) for h in hits]
events = []
for what in sorted({h[2] for h in hits}):
    for tool in ('yamnet', 'ast'):
        for h in sorted(x for x in hits if x[2] == what and x[4] == tool):
            last = events[-1] if events else None
            if last and last['what'] == what and last['by'] == [tool] and h[0] <= last['e'] + 0.6:
                last['e'], last['score'] = round(h[1], 2), round(max(last['score'], h[3]), 2)
            else:
                events.append({'t': round(h[0], 2), 'e': round(h[1], 2), 'what': what, 'by': [tool], 'score': round(h[3], 2), 'how': 'measured'})
for e in events:
    if any(o is not e and o['what'] == e['what'] and o['by'] != e['by'] and o['t'] < e['e'] and e['t'] < o['e'] for o in events):
        e['agree'] = True

# sudden loud moments that no word covers
n = SR // 100
env = 20 * np.log10(np.sqrt(np.mean(a[: len(a) // n * n].reshape(-1, n) ** 2, 1)) + 1e-6)
base = np.array([np.median(env[max(0, i - 50) : i + 1]) for i in range(len(env))])
last = -9
for i in np.where(env - base > 12)[0]:
    t = i / 100
    if t - last > 0.25 and not any(w['t'] - 0.08 < t < w['e'] + 0.08 for w in words):
        events.append({'t': round(t, 2), 'e': round(t + 0.1, 2), 'what': 'knock or thump', 'by': ['onset'], 'score': round(float(env[i] - base[i]), 1), 'how': 'measured'})
        last = t
if os.path.exists(s.path('sounds-checked.tsv')):
    with open(s.path('sounds-checked.tsv')) as f:
        for r in f:
            if r.strip() and not r.startswith('#'):
                c = r.rstrip('\n').split('\t') + ['']
                events.append({'t': float(c[0]), 'e': float(c[1]), 'what': c[2], 'note': c[3], 'how': 'eye', 'checked': True})
events.sort(key=lambda e: e['t'])
s.write('sounds.json', {'events': events})
print(len(events), 'sounds')
