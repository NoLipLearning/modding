"""run.py <study> [step ...]: runs the measuring steps in order, or only the ones named.
First time: python3 -m venv ~/measure && ~/measure/bin/pip install -r tools/measure/requirements.txt
Steps: join hear words voice sounds camera bodies place mood report. Stops when a person has something to write.
Nothing leaves the computer; only the listening and looking models are downloaded, once."""
import os, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MODELS = os.environ.setdefault('MEASURE_MODELS', os.path.expanduser('~/.cache/measure'))
BASE = 'https://storage.googleapis.com/mediapipe-models/'
FILES = {'yamnet.tflite': 'audio_classifier/yamnet/float32/1/yamnet.tflite', 'face_landmarker.task': 'face_landmarker/face_landmarker/float16/1/face_landmarker.task'}
NEEDS = {
    'words': ('script.tsv', 'the checked wording of every line'), 'place': ('marks.tsv', 'points marked on a few stills'),
    'mood': ('acts.tsv', 'who does what, by eye'), 'report': ('beats.tsv', 'the parts of the scene'),
}
STEPS = ['join', 'hear', 'words', 'voice', 'sounds', 'camera', 'bodies', 'place', 'mood', 'report']
if len(sys.argv) < 2:
    sys.exit(__doc__)
study, steps = os.path.abspath(sys.argv[1]), sys.argv[2:] or STEPS
os.makedirs(MODELS, exist_ok=True)
for name, url in FILES.items():
    if not os.path.exists(os.path.join(MODELS, name)):
        urllib.request.urlretrieve(BASE + url, os.path.join(MODELS, name))
for step in steps:
    need = NEEDS.get(step)
    if need and not os.path.exists(os.path.join(study, need[0])):
        sys.exit(f'Next is yours: write {need[0]} ({need[1]}) in {study}, then run "{step}" and on. See docs/real-calls.md.')
    print('==', step, flush=True)
    if subprocess.run([sys.executable, os.path.join(HERE, step + '.py'), study]).returncode:
        sys.exit(f'{step} failed')
