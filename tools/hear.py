"""hear.py <audio> : what is said, when, how sure (a second opinion on YouTube's captions).
Needs `pip install faster-whisper`. [word?] = it isn't sure: listen again."""
import sys,subprocess
import numpy as np
from faster_whisper import WhisperModel
m=WhisperModel('small.en',compute_type='int8')
raw=subprocess.run(['ffmpeg','-v','error','-i',sys.argv[1],'-ac','1','-ar','16000','-f','s16le','-'],capture_output=True,check=True).stdout
a=np.frombuffer(raw,np.int16).astype(np.float32)/32768
segs,_=m.transcribe(a,word_timestamps=True,beam_size=5)
for s in segs:
    print(f"{s.start:6.1f}-{s.end:6.1f} "+' '.join((w.word.strip() if w.probability>.5 else f"[{w.word.strip()}?]") for w in s.words or []))
