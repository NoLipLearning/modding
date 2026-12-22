"""The word check's ears: a small helper program that listens to a clip and says what words it heard.

It runs by itself, from its own Python folder (<Vox2>/wordcheck), so installing or updating it can never touch the
voice model's own programs, and a crash here never stops the voices. Started by Ear in engine.py.
In: 4 bytes with the number of samples, then the samples (16 kHz, float32). Out: one line of JSON per clip.
"""
import json
import os
import struct
import sys


def main() -> None:
    say = os.fdopen(os.dup(1), 'w', encoding='utf8', buffering=1)
    os.dup2(2, 1)  # whatever the libraries print goes to the log, never into the answers
    import numpy as np
    from faster_whisper import WhisperModel

    kw = dict(device='cpu', compute_type='int8', cpu_threads=4, download_root=sys.argv[1])
    try:
        m = WhisperModel('base.en', local_files_only=True, **kw)
    except Exception:  # the first time: fetch it (about 150 MB)
        m = WhisperModel('base.en', **kw)
    say.write(json.dumps(dict(ready=True)) + '\n')
    while len(head := sys.stdin.buffer.read(4)) == 4:
        x = np.frombuffer(sys.stdin.buffer.read(4 * struct.unpack('<I', head)[0]), np.float32)
        try:
            segs, _ = m.transcribe(x, language='en', beam_size=1, temperature=(0, 0.4), vad_filter=False, condition_on_previous_text=False)
            say.write(json.dumps(dict(heard=' '.join(s.text.strip() for s in segs))) + '\n')
        except Exception as e:
            say.write(json.dumps(dict(error=f'{type(e).__name__}: {e}')) + '\n')


main()
