"""Which sounds each word in the game is made of, for the lip sync (packages/client/src/audio/lipSync.ts).

Reads every word in content/ and the sim's own dialogue, looks it up in the CMU Pronouncing Dictionary
(it comes with `pip install pocketsphinx`) and writes packages/client/src/audio/lipWords.json. Run it
after adding a lot of new lines. A word that is missing still moves the mouth, by its spelling.
"""
import glob
import json
import os
import re

import pocketsphinx

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
OUT = os.path.join(ROOT, 'packages/client/src/audio/lipWords.json')
# Names and slang the dictionary does not have.
EXTRA = {'tased': 'T EY Z D', 'tase': 'T EY Z', 'taser': 'T EY Z ER', 'millbrook': 'M IH L B R UH K'}

sounds = {}
for line in open(pocketsphinx.get_model_path() + '/en-us/cmudict-en-us.dict'):
    word, *phones = line.split()
    sounds.setdefault(word, ' '.join(phones))
sounds.update(EXTRA)

said = set()
for pattern in ('content/**/*.json', 'packages/sim/src/**/*.ts', 'packages/shared/src/**/*.ts'):
    for path in glob.glob(os.path.join(ROOT, pattern), recursive=True):
        text = open(path, encoding='utf8').read().lower().replace('’', "'")
        said.update(w.strip("'") for w in re.findall(r"[a-z']+", text))

words = {w: sounds[w] for w in sorted(said) if w in sounds}
with open(OUT, 'w') as f:
    json.dump(words, f, indent=0, separators=(',', ':'))
print(len(words), 'words,', os.path.getsize(OUT) // 1024, 'KB')
