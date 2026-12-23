"""hear.py <study> [model ...]: what each speech tool hears, into work/heard-<n>.json.
Runs in 28 s pieces: whole files make these tools hang or loop on a struggle.
Default models (both MIT): large-v3 and its fast version, so that two opinions can disagree."""
import sys
from faster_whisper import WhisperModel
from common import SR, study_from_args

s = study_from_args(__doc__)
a = s.audio()
STEP, WIN = 20, 28
for n, name in enumerate(sys.argv[2:] or ['Systran/faster-whisper-large-v3', 'deepdml/faster-whisper-large-v3-turbo-ct2']):
    model = WhisperModel(name, device='cpu', compute_type='int8')
    words = []
    for t0 in range(0, max(1, len(a) // SR), STEP):
        piece = a[t0 * SR : (t0 + WIN) * SR]
        if len(piece) < SR // 2:
            break
        segs, _ = model.transcribe(
            piece, language='en', word_timestamps=True, condition_on_previous_text=False,
            beam_size=5 if n else 2, suppress_tokens=[], max_new_tokens=220, temperature=[0, 0.4],
        )
        lo, hi = (t0 + 4 if t0 else 0), t0 + STEP + 4
        for g in segs:
            for w in g.words or []:
                at, end = w.start + t0, w.end + t0
                if lo <= (at + end) / 2 < hi:
                    words.append({'t': round(at, 2), 'e': round(end, 2), 'w': w.word.strip(), 'p': round(w.probability, 3)})
        print(name, t0, flush=True)
    s.write(f'work/heard-{n + 1}.json', words)
