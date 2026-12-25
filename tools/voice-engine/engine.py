"""Paid Leave PD voice engine: makes the game's VoxCPM2 voice lines faster, with a live log page.

Runs on Eric's Windows PC with the existing VoxCPM2 install (D:\\PaidLeaveVoices\\Vox2). Same model,
same voice reference clips, same settings (cfg 2.0, 10 steps, same seed rule as PD-All.py, which made the first 7,567 lines), so the
voices sound the same. The speed comes from doing less and wasting less:
  * only lines the game has today (content/voices/lines.json) that have no VoxCPM clip yet
    (dispatch too, since Dec 23); lines already made in an earlier batch are reused, not remade
  * the model loads once; each voice's reference clip is encoded once and reused for every line
  * saving, checking and m4a encoding run on background threads while the graphics card keeps going
  * one take per line; a checker listens for silence, clipping, wrong length and wrong words
    (a helper with its own folder, see Ear), retakes once, and lists the rest under "Needs a listen"
  * safe to stop any time (Pause button, pause.txt or Ctrl+C); a rerun skips finished lines

Live log: a page at http://127.0.0.1:8765 (opens by itself), the console, and engine.log in the
output folder. Commands (Voice-Engine.cmd runs these for you):
  plan     what would be made, nothing generated (no graphics card needed)
  bench    speed test + proof: 30 golden lines the old way and the new way, same seeds; reports the
           speed of each and whether the audio is identical
  run      make the clips (resumes)
  send     copy finished clips (and matching ones from earlier batches) into the game's voice/vox
           folder and rebuild the voice index
  page     just open the live page for the last run
  words    install and try the word check (it also installs itself when it is needed)
Add --fake to any command to test the plumbing with a beep instead of the voice model.
"""
from __future__ import annotations

import argparse
import contextlib
import difflib
import hashlib
import importlib.util
import json
import os
import queue
import random
import re
import shutil
import subprocess
import sys
import threading
import time
import traceback
import webbrowser
import zlib
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

HERE = Path(__file__).resolve().parent
REPO = HERE.parent.parent
VOX = Path(os.getenv('PD_VOX', r'D:\PaidLeaveVoices\Vox2'))
SR = 48000
# The voice settings. Do not lower these for speed: that is the quality rule of plan 17.
CFG, STEPS = 2.0, 10
SETTINGS = f'voxcpm2 cfg={CFG} steps={STEPS} seed=crc32(key)'
VOICES = ['officer', 'civilian', 'driver', 'medic', 'narrator', 'dispatch']  # dispatch: Eric, Dec 23, "pick the vox voice anyday"
PORT = 8765
GAME = 'claude/practical-edison-bwcrqu'


# ---------------------------------------------------------------------------------------------
# Live log: console + engine.log + status for the page
# ---------------------------------------------------------------------------------------------
class Live:
    def __init__(self, out: Path):
        self.out = out
        self.lock = threading.Lock()
        self.lines: list[str] = []
        self.s: dict = dict(state='starting', mode='', done=0, total=0, made=0, retakes=0, flagged=0,
                            errors=0, current=None, started=time.time(), gpu='', speed={}, eta=None,
                            paused=False, note='', recent=[])
        self.timing: dict[str, list[float]] = {}

    def log(self, msg: str, level: str = 'info') -> None:
        line = time.strftime('%H:%M:%S ') + msg
        print(line, flush=True)
        with self.lock:
            self.lines.append(f'{level}|{line}')
            del self.lines[:-400]
            with open(self.out / 'engine.log', 'a', encoding='utf8') as f:
                print(line, file=f)

    def set(self, **kw) -> None:
        with self.lock:
            self.s.update(kw)
        self.dump()

    def time(self, phase: str, seconds: float) -> None:
        with self.lock:
            t = self.timing.setdefault(phase, [])
            t.append(seconds)
            del t[:-200]

    def snapshot(self) -> dict:
        with self.lock:
            s = dict(self.s)
            s['log'] = list(self.lines[-150:])
            s['avg'] = {k: round(sum(v) / len(v), 3) for k, v in self.timing.items() if v}
            s['elapsed'] = round(time.time() - s['started'])
        return s

    def dump(self) -> None:
        with contextlib.suppress(OSError):
            tmp = self.out / 'status.json.part'
            tmp.write_text(json.dumps(self.snapshot()), encoding='utf8')
            tmp.replace(self.out / 'status.json')


def serve(live: Live, out: Path, actions: dict) -> None:
    page = (HERE / 'dashboard.html').read_bytes()

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):  # keep the console for the engine's own log
            pass

        def send(self, code, body: bytes, kind='application/json'):
            self.send_response(code)
            self.send_header('Content-Type', kind)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            path = urlparse(self.path).path
            if path in ('/', '/index.html'):
                return self.send(200, page, 'text/html; charset=utf-8')
            if path == '/status.json':
                return self.send(200, json.dumps(live.snapshot()).encode())
            if path == '/flagged.json':
                return self.send(200, json.dumps(read_json(out / 'flagged.json', {})).encode())
            if path.startswith('/clip/'):
                f = (out / unquote(path[6:])).resolve()
                if f.is_relative_to(out.resolve()) and f.suffix in ('.wav', '.m4a') and f.exists():
                    return self.send(200, f.read_bytes(), 'audio/wav' if f.suffix == '.wav' else 'audio/mp4')
            self.send(404, b'{}')

        def do_POST(self):
            name = urlparse(self.path).path.strip('/')
            n = int(self.headers.get('Content-Length') or 0)
            body = json.loads(self.rfile.read(n) or b'{}') if n else {}
            if name in actions:
                actions[name](body)
                return self.send(200, b'{"ok":true}')
            self.send(404, b'{}')

    try:
        srv = ThreadingHTTPServer(('127.0.0.1', PORT), H)
    except OSError:
        live.log(f'Live page port {PORT} is busy (another run open?). The log still goes to engine.log.', 'warn')
        return
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    live.log(f'Live page: http://127.0.0.1:{PORT}')


# ---------------------------------------------------------------------------------------------
# Lines and files
# ---------------------------------------------------------------------------------------------
def read_json(p: Path, default):
    for wait in (0.05, 0.2, 0.5, 1, None):
        try:
            return json.loads(p.read_text(encoding='utf-8-sig'))
        except PermissionError:  # Windows: another program is looking at it. Taking it for empty would lose it.
            if wait is None:
                raise
            time.sleep(wait)
        except (OSError, ValueError):
            return default


def load_json(p: Path, default):
    """read_json for a file that is about to be written again: a damaged one stops here instead of being taken for empty."""
    d = read_json(p, None)
    if d is None and p.exists():
        raise RuntimeError(f'{p} is damaged, so nothing was changed. Tell Claude: there is a copy from another day.')
    return default if d is None else d


def write_json(p: Path, data) -> None:
    tmp = p.with_suffix('.part')
    tmp.write_text(json.dumps(data, indent=1), encoding='utf8')
    for wait in (0.05, 0.2, 0.5, 1, 2, None):
        try:
            tmp.replace(p)
            return
        except PermissionError:  # Windows: another thread has it open for a moment
            if wait is None:
                raise
            time.sleep(wait)


def reference(voice: str) -> Path:
    if voice == 'dispatch':  # designed from words alone; the older clip on the PC is a copy of the Kokoro dispatcher
        return REPO / 'tools/voice-studio/dispatch.wav'
    return VOX / 'GameBatch' / 'references' / f'{voice}.wav'


def seed_for(key: str, text: str, attempt: int) -> int:
    # Same seed rule as PD-All.py, the script that made the first 7,567 lines.
    return (zlib.crc32(key.encode()) + attempt) % 2**32


_LINES: list | None = None
_NEXT: dict | None = None


def next_batch(fresh: bool = False) -> dict:
    """Lines that are written but not in the game yet, to be recorded first (tools/voice-studio/next-batch.py), or {}.
    fresh: read it again, for a check. What the app works with stays as it was at the start, in step with its other lists."""
    global _NEXT
    if _NEXT is None or fresh:
        path = 'tools/voice-studio/next-batch.json'
        if shutil.which('git') and not os.getenv('PD_LOCAL_LINES') and not git('rev-parse', '--verify', '--quiet', f'origin/{GAME}').returncode:
            r = git('show', f'origin/{GAME}:{path}')
            got = json.loads(r.stdout) if r.returncode == 0 else {}
        else:
            got = read_json(REPO / path, None) or {}
        if fresh:
            return got
        _NEXT = got
    return _NEXT


def news() -> str:
    """The newest version of the game branch on GitHub, or '' when it cannot be reached."""
    if os.getenv('PD_LOCAL_LINES'):  # tests: the list in this folder
        return hashlib.sha256((REPO / 'tools/voice-studio/next-batch.json').read_bytes()).hexdigest()
    if not shutil.which('git') or git('fetch', '--quiet', 'origin', GAME).returncode:
        return ''
    return git('rev-parse', f'origin/{GAME}').stdout.strip()


def reread() -> None:
    """Take the lists from the game branch again, all together, while the app is open."""
    global _NEXT, _LINES
    _NEXT = next_batch(fresh=True)
    _LINES = None


def latest_lines(live: Live | None = None) -> list:
    """The game's line list from the game branch on GitHub (fetched once), without touching your files."""
    global _LINES
    lines = _LINES
    if lines is None:
        if shutil.which('git') and not os.getenv('PD_LOCAL_LINES'):
            git('fetch', '--quiet', 'origin', GAME)
            r = git('show', f'origin/{GAME}:content/voices/lines.json')
            if r.returncode == 0:
                lines = json.loads(r.stdout)
                if live:
                    live.log(f'Line list: latest game on GitHub ({GAME}).')
        if lines is None:
            lines = read_json(REPO / 'content/voices/lines.json', None)
            if lines is None:
                raise SystemExit(f'Cannot read {REPO / "content/voices/lines.json"}. Run this from the game folder.')
            if live:
                live.log('Line list: content/voices/lines.json in this folder (could not reach GitHub).', 'warn')
        there = {f'{l["voice"]}/{l["key"]}': l for l in lines}
        new = next_batch()
        # Two spellings can share a key ("Ow! Ow.", "Ow! Ow!"): the shared voices' own lines come first, so theirs counts.
        for l in sorted(new.get('lines', []), key=lambda l: not l['who'].startswith(('officer', 'radio-units', 'x-', 'dispatch'))):
            if l['k'] not in there:
                voice, key = l['k'].split('/')
                there[l['k']] = dict(voice=voice, key=key, text=l['t'])
                lines.append(there[l['k']])
            if l.get('how') and l['who'] == 'officer':  # a cast person's delivery is theirs alone, not the shared voice's
                there[l['k']]['how'] = l['how']
        _LINES = lines  # whole, so another thread never sees half a list
    return lines


def game_lines(voices: list[str], live: Live | None = None) -> list[dict]:
    lines = latest_lines(live)
    seen, out = set(), []
    for l in lines:
        k = (l['voice'], l['key'])
        if l['voice'] in voices and '{' not in l['text'] and l['text'].strip() and k not in seen:
            seen.add(k)
            out.append(l)
    rank = {v: i for i, v in enumerate(voices)}
    out.sort(key=lambda l: rank[l['voice']])  # stable: keeps the game's order inside each voice
    return out


def in_game(l: dict) -> bool:
    base = REPO / 'packages/client/public/voice'
    return any(next((base / kind / l['voice']).glob(l['key'] + '.*'), None) for kind in ('vox', 'mine'))


def earlier_takes(dirs: list[Path]) -> dict[str, Path]:
    """WAVs from earlier batches (PD-Vox.py, Voice Studio), by '<voice>/<key>' and by bare key."""
    found: dict[str, Path] = {}
    for d in dirs:
        if not d.exists():
            continue
        for p in d.rglob('*.wav'):
            if 'references' in p.parts or p.parent.name == 'dispatch' or p.name.endswith('.part.wav'):  # dispatch has a new voice since
                continue
            found.setdefault(f'{p.parent.name}/{p.stem}', p)
            found.setdefault(p.stem, p)
    return found


class Job:
    __slots__ = ('voice', 'key', 'text', 'attempt', 'how', 'say')

    def __init__(self, l: dict, attempt: int = 0):
        self.voice, self.key, self.text, self.attempt = l['voice'], l['key'], l['text'], attempt
        self.how = l.get('how') or ''  # how it is said, over the voice: "shouting, out of breath"
        self.say = l.get('say', self.how)  # the same, but '' for a second take without it

    @property
    def name(self) -> str:
        return f'{self.voice}/{self.key}'


# ---------------------------------------------------------------------------------------------
# The checker (plan 17 step 3)
# ---------------------------------------------------------------------------------------------
WORD = re.compile(r"[a-z0-9']+")


def words(t: str) -> list[str]:
    return WORD.findall(t.lower().replace('’', "'"))


class Ear:
    """Speech-to-text for the word check, in a helper program with its own Python folder: <Vox2>/wordcheck. Nothing is ever
    installed into the voice model's folder. `state` is what the page shows: off, installing, starting, on or broken."""
    HOME = Path(os.getenv('PD_WORDCHECK') or VOX / 'wordcheck')
    WANT = ['faster-whisper>=1.1,<2']

    def __init__(self, live: Live):
        self.live, self.p, self.state, self.why = live, None, 'off', ''
        self.lock, self.starting, self.answers = threading.Lock(), threading.Lock(), queue.Queue()
        self.wanted, self.falls, self.folder = True, 0, 'env'
        exe = Path(sys.executable)
        self.me = exe.with_name('python.exe') if os.name == 'nt' else exe
        self.have = not os.getenv('PD_WORDCHECK') and importlib.util.find_spec('faster_whisper') is not None  # a rented machine comes with it

    def python(self) -> Path:
        return self.me if self.have else self.HOME / self.folder / ('Scripts/python.exe' if os.name == 'nt' else 'bin/python')

    def run(self, *cmd, log) -> None:
        log.write(f'\n> {" ".join(map(str, cmd))}\n'.encode())
        log.flush()
        r = subprocess.run([str(c) for c in cmd], stdin=subprocess.DEVNULL, stdout=log, stderr=log, env=self.env(), timeout=1800, **self.quiet())
        if r.returncode:
            raise RuntimeError(f'step failed: {" ".join(str(c) for c in cmd[1:4])}')

    def env(self) -> dict:
        """This program's settings without the ones that would point the helper at the voice model's Python or model folder."""
        drop = ('PYTHONHOME', 'PYTHONPATH', 'VIRTUAL_ENV', '__PYVENV_LAUNCHER__', 'HF_HUB_OFFLINE', 'TRANSFORMERS_OFFLINE', 'PIP_TARGET', 'PIP_PREFIX', 'PIP_USER')
        return {**{k: v for k, v in os.environ.items() if k not in drop}, 'HF_HOME': str(self.HOME / 'hf'), 'PYTHONNOUSERSITE': '1', 'PYTHONUTF8': '1',
                'CUDA_VISIBLE_DEVICES': ''}  # the graphics card is for the voices

    def quiet(self) -> dict:
        return dict(creationflags=0x08000000) if os.name == 'nt' else {}  # no black window

    def start(self) -> bool:
        """Install it if it is missing (once, about 500 MB), then start it. Slow the first time: call it on a thread."""
        with self.starting:
            if self.state == 'on' or not self.wanted:
                return self.state == 'on'
            try:
                self.HOME.mkdir(parents=True, exist_ok=True)
                with open(self.HOME / 'log.txt', 'ab') as log:
                    done = self.HOME / 'installed.txt'
                    note = read_json(done, None) or {}
                    self.folder = note.get('folder', 'env')
                    if not self.have and (note.get('want') != self.WANT or not self.python().exists()):
                        self.state = 'installing'
                        self.live.log('Installing the word check, once (about 500 MB, a few minutes). It has its own folder, apart from the voice model.')
                        done.unlink(missing_ok=True)
                        for old in self.HOME.glob('env*'):  # an install that was cut off, unless it could still be going
                            if time.time() - old.stat().st_mtime > 3600:
                                shutil.rmtree(old, ignore_errors=True)
                        self.folder = f'env-{int(time.time())}-{os.getpid()}'  # always a new folder, so nothing left running can be in the way
                        self.run(self.me, '-m', 'venv', self.HOME / self.folder, log=log)
                        self.run(self.python(), '-m', 'pip', 'install', '--disable-pip-version-check', '--only-binary=:all:', *self.WANT, log=log)
                        write_json(done, dict(want=self.WANT, folder=self.folder))
                    model = self.HOME / 'model.txt'  # there once the speech model has been fetched
                    self.state = 'starting' if model.exists() else 'installing'
                    self.answers = answers = queue.Queue()
                    self.p = p = subprocess.Popen([str(self.python()), '-I', str(HERE / 'listener.py'), str(self.HOME / 'model')], stdin=subprocess.PIPE,
                                                  stdout=subprocess.PIPE, stderr=log, env=self.env(), **self.quiet())

                    def listen():
                        for line in p.stdout:
                            answers.put(json.loads(line))
                        answers.put(dict(closed=True))
                    threading.Thread(target=listen, daemon=True).start()
                    if not self.answers.get(timeout=900).get('ready'):
                        raise RuntimeError('it did not start')
                    model.touch()
                if not self.wanted:  # switched off while it was getting ready
                    self.stop()
                    return False
                self.state, self.why = 'on', ''
                self.live.log('Word check on: every new clip is listened back to (on the processor, not the graphics card).')
                return True
            except Exception as e:  # no internet, no room, blocked by an antivirus...
                self.fail(str(e) or type(e).__name__)
                return False

    def turn(self, on: bool) -> None:
        """Switch it on (in the background) or off."""
        self.wanted = on
        if on:
            self.falls = 0
            threading.Thread(target=self.start, daemon=True).start()
        elif self.state == 'on':
            self.stop()

    def fail(self, why: str) -> None:
        self.stop()
        self.state, self.why = 'broken', why
        self.live.log(f'THE WORD CHECK IS OFF ({why}). Voices still work, but nobody checks that the right words are said. Details: {self.HOME / "log.txt"}', 'error')

    def stop(self) -> None:
        p, self.p, self.state = self.p, None, 'off'
        if p:
            with contextlib.suppress(OSError):
                p.kill()

    def hear(self, a) -> str | None:
        """The words in a clip, or None when nobody listened."""
        import numpy as np
        until = time.time() + 60
        while self.state == 'starting' and self.wanted and time.time() < until:  # a few seconds; installing takes minutes: not waited for
            time.sleep(0.2)
        with self.lock:
            p = self.p
            if self.state != 'on' or not p:
                return None
            x = np.asarray(a, np.float32)
            x = x[:len(x) // 3 * 3].reshape(-1, 3).mean(1).astype(np.float32)  # 48 kHz to 16 kHz is all it needs
            try:
                p.stdin.write(len(x).to_bytes(4, 'little') + x.tobytes())
                p.stdin.flush()
                r = self.answers.get(timeout=120)
                if 'heard' in r:
                    return r['heard']
                if 'error' in r:  # this one clip could not be read; the next one can
                    self.live.log(f'Word check: could not listen to a clip ({r["error"]})', 'warn')
                    return None
                why = 'it closed'
            except (OSError, queue.Empty) as e:
                why = f'no answer ({type(e).__name__})'
            if not self.wanted or self.p is not p:  # switched off mid-clip (and maybe on again)
                return None
            self.fail(why)
            self.falls += 1
            if self.falls <= 3:  # try again by itself, but not forever
                self.live.log('Starting the word check again.')
                self.state = 'starting'
                threading.Thread(target=self.start, daemon=True).start()
            return None


SAME = {'gonna': 'going to', 'wanna': 'want to', 'gotta': 'got to', "'cause": 'because', 'cuz': 'because', "'em": 'them', 'ok': 'okay', 'alright': 'all right',
        'til': 'until', "'til": 'until', 'mister': 'mr', "ma'am": 'maam', 'yeah': 'yeah', 'yea': 'yeah'}
NUMBER = set('zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty thirty '
             'forty fifty sixty seventy eighty ninety hundred thousand oh'.split())


def likeness(said: str, heard: str) -> float:
    """How alike two lines are, 0 to 1. The same words spelled another way, and numbers, never count against a clip."""
    def plain(t: str) -> list[str]:
        out: list[str] = []
        for w in words(t.replace('-', ' ')):
            for x in SAME.get(w, w).split():
                x = '#' if x in NUMBER or x[0].isdigit() else x.strip("'")
                if x and not (x == '#' and out[-1:] == ['#']):
                    out.append(x)
        return out
    a, b = plain(said), plain(heard)
    letters = difflib.SequenceMatcher(None, ''.join(a), ''.join(b), False).ratio()  # "drive way" is "driveway"; loosely alike is not enough
    return max(difflib.SequenceMatcher(None, a, b).ratio(), letters if letters >= 0.75 else 0)


def shape(a, text: str) -> list[str]:
    """What the word check cannot hear: a take that starts or stops in the middle of a sound, has a long hole in it (often with
    a stray syllable after it), or drags or races. The limits come from 1,500 good clips and 235 bad ones (Dec 24)."""
    import numpy as np
    n = SR // 100
    e = np.sqrt((np.asarray(a, np.float32)[:len(a) // n * n].reshape(-1, n) ** 2).mean(1))
    loud = float(np.percentile(e, 95)) if len(e) >= 20 else 0.0
    if not loud:
        return []
    on = np.flatnonzero(e > 0.1 * loud)
    body, hole = (on[-1] - on[0] + 1) / 100, float(np.diff(on).max()) / 100 if len(on) > 1 else 0.0
    letters = sum(c.isalnum() for c in text)
    out = []
    if float(e[:2].mean()) > 0.3 * loud:
        out.append('starts in the middle of a sound')
    if float(e[-2:].mean()) > 0.2 * loud:
        out.append('stops in the middle of a sound')
    if hole > 1.2:
        out.append(f'a hole of {hole:.1f}s in it')
    if letters >= 12 and body > 2.5 and letters / body < 5:
        out.append(f'drags ({body:.1f}s for {letters} letters)')
    if letters >= 8 and letters / body > 25:
        out.append(f'races ({body:.1f}s for {letters} letters)')
    return out


def breathe(a, text: str, least: float = 0.35):
    """A real pause at the end of a sentence (Eric, Dec 24: they must not rush through sentences). Where the voice ran on past
    a full stop, the short gap it did leave is made longer. A shout runs on by nature, so one ending in ! is left alone."""
    import numpy as np
    text = re.sub(r'\s+', ' ', text).strip()
    ends = [m for m in re.finditer(r'[.?]+["\']?\s+(?=\S)', text)]
    n = SR // 100
    if not ends or len(a) < 40 * n:
        return a
    a = np.asarray(a, np.float32)
    e = np.sqrt((a[:len(a) // n * n].reshape(-1, n) ** 2).mean(1))
    on = np.flatnonzero(e > 0.1 * float(np.percentile(e, 95)))
    if len(on) < 2:
        return a
    gaps = [(int(x), int(y)) for x, y in zip(on, on[1:]) if y - x > 8]  # a consonant closes the mouth for less than that
    said, add = on[-1] - on[0] + 1, {}
    for m in ends:
        at = on[0] + said * m.start() / len(text)
        near = [g for g in gaps if abs((g[0] + g[1]) / 2 - at) < 0.15 * said and g not in add]
        if near:
            g = max(near, key=lambda g: g[1] - g[0])
            add[g] = max(0, round(least * 100) - (g[1] - g[0]))
    out, last, fade = [], 0, np.linspace(1, 0, n // 2, dtype=np.float32)
    for (x, y), more in sorted(add.items()):
        if more:
            cut = (x + y + 1) * n // 2
            head, tail = a[last:cut].copy(), a[cut:cut + n // 2] * fade[::-1]
            head[-len(fade):] *= fade
            a = np.concatenate([a[:cut], tail, a[cut + n // 2:]])
            out += [head, np.zeros(more * n, np.float32)]
            last = cut
    return np.concatenate([*out, a[last:]]) if out else a


class Checker:
    def __init__(self, live: Live, ear: Ear | None):
        self.live, self.ear, self.unheard = live, ear, 0

    def report(self) -> None:
        """Say at the end of a job if nobody listened to some of it."""
        if self.unheard:
            self.live.log(f'Nobody checked the words of {self.unheard} clips: the word check was off or not ready.', 'warn')

    def check(self, a, text: str, how: str = '') -> list[str]:
        """how: the style words it was made with, which must not be heard in it."""
        import numpy as np
        problems = []
        dur = len(a) / SR
        peak = float(np.max(np.abs(a))) if len(a) else 0.0
        n = max(1, len(words(text)))
        if peak < 0.003:
            problems.append('silent')
        if len(a) and float(np.mean(np.abs(a) >= 0.999)) > 0.001:
            problems.append('clipping')
        if dur < 0.18 or dur < 0.11 * n:
            problems.append(f'too short ({dur:.1f}s for {n} words)')
        if dur > 3.5 + 1.1 * n:
            problems.append(f'too long ({dur:.1f}s for {n} words)')
        tail = a[-int(0.04 * SR):] if len(a) > SR // 10 else a
        if len(a) > SR // 2 and float(np.sqrt(np.mean(tail ** 2))) > 0.25 * max(peak, 1e-6):
            problems.append('cut off at the end')
        problems += shape(a, text) if not problems else []
        aloud = {w for w in words(how) if len(w) > 3} - set(words(text))
        if self.ear and (n >= 3 or aloud) and not problems:
            heard = self.ear.hear(a)
            if heard is None:
                self.unheard += 1
            elif said := aloud & set(words(heard)):
                problems.append(f'said its own direction out loud ({", ".join(sorted(said))}): heard "{heard[:80]}"')
            elif n >= 3 and (score := likeness(text, heard)) < 0.6:
                problems.append(f'words differ ({score:.0%}): heard "{heard[:80]}"')
        return problems


# ---------------------------------------------------------------------------------------------
# The model
# ---------------------------------------------------------------------------------------------
class Voice:
    """VoxCPM2, loaded once, with each voice reference encoded once (plan 17 step 2).

    precision: 'bf16' is how the model ships (and how the first 7,567 lines were made). 'fp16' is Turbo: the
    RTX 20 cards (Turing) have no bfloat16 hardware, so bf16 runs on a slow path there, while fp16 uses the
    card's tensor cores. Same model and settings; the speed test proves the speed and lets Eric listen blind.
    graphs: experimental. Records the model's per-step work once and replays it (torch.compile), which cuts
    the thousands of tiny launches per line. Falls back to normal on any error.
    """

    def __init__(self, live: Live, fake: bool, fast: bool = True, precision: str = 'bf16', graphs: bool = False):
        self.live, self.fake, self.fast, self.cache = live, fake, fast, {}
        self.stamps: dict[str, tuple] = {}  # each cached clip's file time and size
        self.precision, self.graphs, self._raw = 'bf16', False, None
        self.power, self._woke, self._owed, self._hook = 100, 0.0, 0.0, None  # see brake()
        if fake:
            live.set(gpu='stand-in beep (--fake)')
            self.precision, self.graphs = precision, graphs
            return
        os.environ.setdefault('HF_HOME', str(VOX / 'hf'))
        os.environ.setdefault('HF_HUB_CACHE', str(VOX / 'hf' / 'hub'))
        os.environ.setdefault('TORCH_HOME', str(VOX / 'torch'))
        os.environ.setdefault('TQDM_DISABLE', '1')
        os.environ.setdefault('HF_HUB_OFFLINE', '1')
        os.environ.setdefault('NUMBA_CACHE_DIR', str(VOX / 'GameBatch' / 'numba-cache'))
        import torch
        if not torch.cuda.is_available():
            raise SystemExit('The graphics card is not available to Python (CUDA). Check the NVIDIA driver.')
        self.torch = torch
        t = time.perf_counter()
        live.set(state='loading the voice model', gpu=torch.cuda.get_device_name(0))
        live.log(f'Loading VoxCPM2 on {torch.cuda.get_device_name(0)}...')
        from voxcpm import VoxCPM
        self.model = VoxCPM.from_pretrained('openbmb/VoxCPM2', load_denoiser=False, local_files_only=True,
                                            optimize=False, device='cuda')
        if self.model.tts_model.sample_rate != SR:
            raise RuntimeError('Expected the 48 kHz model')
        self.tts = self.model.tts_model
        if not (hasattr(self.tts, 'build_prompt_cache') and hasattr(self.tts, '_generate_with_prompt_cache')):
            self.fast = False
            live.log('This VoxCPM version has no voice cache, so each line re-reads its voice clip (slower).', 'warn')
        dt = time.perf_counter() - t
        live.time('model load', dt)
        live.log(f'Model loaded in {dt:.0f}s.')
        self.set_mode(precision, graphs)
        self._hang_brake()

    def set_mode(self, precision: str, graphs: bool) -> bool:
        """Switch speed mode in place. Going back from fp16 to bf16 needs a reload: returns False then."""
        if self.fake:
            self.precision, self.graphs = precision, graphs
            return True
        if precision == 'bf16' and self.precision == 'fp16':
            return False
        if precision == 'fp16' and self.precision != 'fp16':
            self._half()
        if graphs != self.graphs:
            self._graphs(graphs)
        return True

    def brake(self, *_) -> None:
        """Use only `power` percent of the graphics card: after each small piece of work (many a second), rest in proportion.
        The clip comes out exactly the same, only later. At 100 it does nothing."""
        now = time.perf_counter()
        if self.power >= 100 or not self._woke:
            self._woke, self._owed = now, 0.0
            return
        self.torch.cuda.synchronize()  # wait for the piece to really finish, so its time is known
        now = time.perf_counter()
        self._owed = min(2.0, self._owed + (now - self._woke) * (100 / self.power - 1))
        self._woke = now
        if self._owed >= 0.015:  # Windows cannot sleep much shorter than this
            time.sleep(self._owed)
            self._woke = time.perf_counter()
            self._owed -= self._woke - now

    def _hang_brake(self) -> None:
        if self._hook:
            self._hook.remove()
        # A compiled model must stay free of hooks, so with graphs on the pieces are bigger.
        dec = self.tts.feat_decoder
        self._hook = (dec if self.graphs else dec.estimator).register_forward_pre_hook(self.brake)

    def _half(self) -> None:
        torch, tts = self.torch, self.tts
        self._graphs(False)
        dt = torch.float16
        for name, mod in tts.named_children():
            if name != 'audio_vae':  # the audio decoder stays float32, as the model ships
                mod.to(dt)
        tts.config.dtype = 'float16'
        for lm in (tts.base_lm, tts.residual_lm):
            lm.setup_cache(1, tts.config.max_length, tts.device, dt)
        self.cache.clear()  # voice clips are re-encoded in the new precision
        torch.cuda.empty_cache()
        self.precision = 'fp16'
        self.live.log('Turbo on: the model runs in fp16 on the tensor cores.')

    def _graphs(self, on: bool) -> None:
        tts = self.tts
        if self._raw:  # undo first
            tts.base_lm.forward_step, tts.residual_lm.forward_step, tts.feat_decoder.estimator = self._raw
            self._raw = None
        self.graphs = False
        if not on:
            if self._hook:
                self._hang_brake()
            return
        if self._hook:
            self._hook.remove()
            self._hook = None
        torch = self.torch
        try:
            import triton  # noqa: F401
            kw = dict(mode='reduce-overhead')
            how = 'compiled kernels + graphs'
        except Exception:
            kw = dict(backend='cudagraphs')  # needs no Triton
            how = 'graphs'
        self._raw = (tts.base_lm.forward_step, tts.residual_lm.forward_step, tts.feat_decoder.estimator)
        tts.base_lm.forward_step = torch.compile(self._raw[0], fullgraph=True, **kw)
        tts.residual_lm.forward_step = torch.compile(self._raw[1], fullgraph=True, **kw)
        tts.feat_decoder.estimator = torch.compile(self._raw[2], fullgraph=True, **kw)
        self.graphs = True
        self._hang_brake()
        self.live.log(f'Graph mode on ({how}, experimental). The first lines are slow while it records.')

    @property
    def mode(self) -> str:
        return ('Turbo' if self.precision == 'fp16' else 'Standard') + (' + graphs' if self.graphs else '')

    def gpu_note(self) -> str:
        if self.fake:
            return ''
        free, total = self.torch.cuda.mem_get_info()
        return f'{(total - free) / 2**30:.1f} of {total / 2**30:.1f} GB in use'

    def prompt(self, ref):
        """Encoded voice clip, once per clip. ref is a voice name (the game's 5 voices) or a WAV path."""
        path = str(reference(ref) if isinstance(ref, str) and ref in VOICES else ref)
        stt = os.stat(path)
        stamp = (stt.st_mtime_ns, stt.st_size)
        if self.stamps.get(path) != stamp:  # a person's new voice lands in the same file: never reuse the old one
            self.cache.pop(path, None)
        if path not in self.cache:
            t = time.perf_counter()
            self.stamps[path] = stamp
            self.cache[path] = self.tts.build_prompt_cache(reference_wav_path=path)
            self.live.time('voice clip encode', time.perf_counter() - t)
            self.live.log(f'Voice clip {Path(path).stem} encoded once, reused for every line in that voice.')
        return self.cache[path]

    def say(self, job: Job, fast: bool | None = None):
        return self.make(job.text, job.voice, seed_for(job.key, job.text, job.attempt), style=job.say, fast=fast)

    def make(self, text: str, ref, seed: int, style: str = '', steps: int = STEPS, cfg: float = CFG,
             fast: bool | None = None):
        """One clip. ref: voice name, WAV path, or None to design a voice from the style words alone."""
        import numpy as np
        text = said = re.sub(r'\s+', ' ', text.replace('\n', ' ')).strip()
        if style:
            text = f'({style.strip().strip("()")}){text}'
        if self.fake:
            rng = np.random.default_rng(seed)
            n = int(SR * (0.4 + 0.32 * len(words(text))))
            t = np.arange(n) / SR
            a = 0.3 * np.sin(2 * np.pi * (180 + rng.integers(0, 80)) * t) * np.hanning(n)
            time.sleep((0.05 if self.precision == 'bf16' else 0.03) * 100 / getattr(self, 'power', 100))
            bad = os.getenv('PD_FAKE_BAD')
            if bad and seed % 4 == 0 and seed % 100 < 50 * int(bad):
                a[:] = 0  # test hook: some silent takes, to exercise retakes and the listen list
            return a.astype(np.float32)
        torch = self.torch
        torch.manual_seed(seed)
        random.seed(seed)
        np.random.seed(seed)
        fast = (self.fast if fast is None else fast) or ref is None or style
        try:
            return breathe(self._gen(text, ref, steps, cfg, fast), said)
        except Exception as e:
            if not self.graphs:
                raise
            self.live.log(f'Graph mode failed ({type(e).__name__}: {str(e)[:120]}); back to normal mode.', 'warn')
            self._graphs(False)
            torch.cuda.empty_cache()
            torch.manual_seed(seed)
            return breathe(self._gen(text, ref, steps, cfg, fast), said)

    def _gen(self, text, ref, steps, cfg, fast):
        import numpy as np
        self._woke, self._owed = time.perf_counter(), 0.0  # time spent waiting between clips is not work
        with self.torch.inference_mode(), open(os.devnull, 'w') as dev, contextlib.redirect_stderr(dev):
            if fast:
                gen = self.tts._generate_with_prompt_cache(
                    target_text=text, prompt_cache=None if ref is None else self.prompt(ref), min_len=2,
                    max_len=4096, inference_timesteps=steps, cfg_value=cfg, retry_badcase=True,
                    retry_badcase_max_times=3, retry_badcase_ratio_threshold=6.0, streaming=False)
                try:
                    wav, _, _ = next(gen)
                finally:
                    gen.close()
                a = wav.squeeze(0).float().cpu().numpy()
            else:
                path = str(reference(ref) if ref in VOICES else ref)
                a = np.asarray(self.model.generate(text=text, reference_wav_path=path, cfg_value=cfg,
                                                   inference_timesteps=steps)).squeeze()
        self.brake()  # the end of the clip counts too
        if not np.isfinite(a).all():  # fp16 overflow: hand back silence so the checker retakes it
            self.live.log('A take came out broken (number overflow); it will be retaken.', 'warn')
            a = np.zeros(SR // 2, dtype=np.float32)
        return a


# ---------------------------------------------------------------------------------------------
# Saving and encoding (background threads)
# ---------------------------------------------------------------------------------------------
def stamp(job: Job) -> str:
    ref = reference(job.voice)
    ref_hash = hashlib.sha256(ref.read_bytes()).hexdigest() if ref.exists() else 'none'
    return styled(hashlib.sha256(f'{SETTINGS}|{job.voice}|{ref_hash}|{job.text}'.encode()).hexdigest(), job.how)


def styled(sig: str, how: str) -> str:
    """A clip's stamp with how it is said. Only added when there is a direction, so no other clip goes stale."""
    return f'{sig}+{hashlib.sha256(how.encode()).hexdigest()[:12]}' if how else sig


def same(saved: str | None, sig: str) -> bool:
    """Is the finished clip still right? Directions live in next-batch.json, so once that file is gone the line asks for
    none: a clip made with one still counts."""
    return bool(saved) and (saved == sig or ('+' not in sig and saved.split('+')[0] == sig))


def plainer(how: str, problems: list[str]) -> str:
    """The direction for a second take: none, if the first one's words went wrong because of it."""
    return '' if any(p.startswith(('said its', 'words differ', 'too long')) for p in problems) else how


def finished(out: Path, job: Job, sig: str) -> bool:
    base = out / job.voice / job.key
    try:
        return base.with_suffix('.m4a').exists() and same(base.with_suffix('.sig').read_text(), sig)
    except OSError:
        return False


def write_wav(p: Path, a) -> None:
    import numpy as np
    import soundfile as sf
    if not np.isfinite(a).all():
        raise ValueError('broken samples')
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix('.part.wav')
    sf.write(tmp, a, SR, subtype='PCM_16')
    tmp.replace(p)


def to_m4a(wav: Path, m4a: Path) -> None:
    ff = shutil.which('ffmpeg')
    if not ff:
        raise SystemExit('ffmpeg is missing. Install it: winget install --id Gyan.FFmpeg -e')
    m4a.parent.mkdir(parents=True, exist_ok=True)
    tmp = m4a.with_name(m4a.stem + '.part.m4a')
    subprocess.run([ff, '-loglevel', 'error', '-y', '-i', str(wav), '-ac', '1', '-ar', str(SR), '-c:a', 'aac',
                    '-b:a', '64k', str(tmp)], check=True, creationflags=NO_WINDOW)
    tmp.replace(m4a)


# ---------------------------------------------------------------------------------------------
# Commands
# ---------------------------------------------------------------------------------------------
def plan(args, live: Live) -> tuple[list[Job], dict[str, Path]]:
    lines = game_lines(args.voices, live)
    have = earlier_takes(args.have)
    todo, skip_game, skip_done, reuse = [], 0, 0, 0
    flagged = read_json(args.out / 'flagged.json', {})
    attempts = read_json(args.out / 'attempts.json', {})
    done_elsewhere = set(read_json(REPO / 'rent-skip.json', []))  # on a rented machine: made on the PC already
    for l in lines:
        job = Job(l, attempts.get(f"{l['voice']}/{l['key']}", 0))
        if in_game(l) or job.name in done_elsewhere:
            skip_game += 1
        elif finished(args.out, job, stamp(job)) or job.name in flagged:
            skip_done += 1
        elif job.name in have or job.key in have:
            reuse += 1
        else:
            todo.append(job)
    by = {}
    for j in todo:
        by[j.voice] = by.get(j.voice, 0) + 1
    live.log(f'Game lines for VoxCPM ({", ".join(args.voices)}): {len(lines)}.')
    live.log(f'  already in the game: {skip_game}')
    live.log(f'  already made by this engine: {skip_done}')
    live.log(f'  made in an earlier batch, reused by "send": {reuse}')
    live.log(f'  TO MAKE: {len(todo)}  ({", ".join(f"{v} {n}" for v, n in by.items()) or "nothing"})')
    if not args.have or not any(d.exists() for d in args.have):
        live.log(f'  (no earlier batch folder found at {", ".join(map(str, args.have))}; use --have PATH)', 'warn')
    missing = sorted({j.voice for j in todo if not reference(j.voice).exists()})
    if missing and not args.fake:
        live.log(f'Missing voice clips for: {", ".join(missing)} (looked in {VOX / "GameBatch" / "references"})', 'error')
    live.set(total=len(todo), note=f'{skip_game} already in game, {reuse} reusable from earlier batches')
    return todo, have


def run(args, live: Live) -> int:
    todo, _ = plan(args, live)
    if args.limit:
        todo = todo[:args.limit]
    if not todo:
        live.set(state='nothing to do', total=0)
        live.log('Nothing to make. Use "send" to put finished clips in the game.')
        return 0
    if not args.fake and any(not reference(j.voice).exists() for j in todo):
        raise SystemExit('A voice reference clip is missing (see above). Set PD_VOX to your Vox2 folder.')
    pause_file = args.out / 'pause.txt'
    flagged = read_json(args.out / 'flagged.json', {})
    attempts = read_json(args.out / 'attempts.json', {})
    state_lock = threading.Lock()
    retakes: 'queue.Queue[Job]' = queue.Queue()
    work: 'queue.Queue[tuple]' = queue.Queue(maxsize=6)
    first_take = {j.name: j.attempt for j in todo}
    inflight = [0]  # clips handed to the writers and not finished yet
    stats = dict(done=0, made=0, retakes=0, flagged=0, errors=0, audio=0.0)
    total = len(todo)
    live.set(state='getting ready', mode='run', total=total, done=0)

    def pause(_=None):
        pause_file.write_text('paused from the live page')

    def resume(_=None):
        with contextlib.suppress(OSError):
            pause_file.unlink()

    serve(live, args.out, dict(pause=pause, resume=resume, keep=lambda b: review(args.out, b, True),
                               redo=lambda b: review(args.out, b, False)))
    if not args.no_page:
        webbrowser.open(f'http://127.0.0.1:{PORT}')
    if pause_file.exists():
        live.log('pause.txt was left from last time; removing it and carrying on.')
        resume()
    ear = None if args.no_words or args.fake else Ear(live)
    if ear:
        threading.Thread(target=ear.start, daemon=True).start()
    checker = Checker(live, ear)
    model = Voice(live, args.fake)
    if os.name == 'nt':  # keep the PC awake while it works
        with contextlib.suppress(Exception):
            import ctypes
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
    start = time.time()

    def writer():
        while True:
            item = work.get()
            if item is None:
                return
            job, a, sig, gen_s = item
            try:
                base = args.out / job.voice / job.key
                t = time.perf_counter()
                write_wav(base.with_suffix('.wav'), a)
                live.time('save', time.perf_counter() - t)
                t = time.perf_counter()
                problems = checker.check(a, job.text, job.say)
                live.time('check', time.perf_counter() - t)
                if problems and job.attempt == first_take.get(job.name, job.attempt):  # one retake, then a human listens
                    with state_lock:
                        stats['retakes'] += 1
                        attempts[job.name] = job.attempt + 1
                        write_json(args.out / 'attempts.json', attempts)
                    live.log(f'RETAKE {job.name}: {"; ".join(problems)}', 'warn')
                    retakes.put(Job(dict(voice=job.voice, key=job.key, text=job.text, how=job.how, say=plainer(job.say, problems)), job.attempt + 1))
                    continue
                t = time.perf_counter()
                to_m4a(base.with_suffix('.wav'), base.with_suffix('.m4a'))
                live.time('m4a encode', time.perf_counter() - t)
                base.with_suffix('.sig').write_text(sig)
                with state_lock:
                    stats['done'] += 1
                    stats['made'] += 1
                    stats['audio'] += len(a) / SR
                    if problems:
                        stats['flagged'] += 1
                        flagged[job.name] = dict(text=job.text, problems=problems, file=f'{job.name}.wav')
                        write_json(args.out / 'flagged.json', flagged)
                if problems:
                    live.log(f'NEEDS A LISTEN {job.name}: {"; ".join(problems)}', 'warn')
                wall = time.time() - start
                rate = stats['done'] / wall if wall else 0
                live.set(done=stats['done'], made=stats['made'], retakes=stats['retakes'], flagged=stats['flagged'],
                         eta=round((total - stats['done']) / rate) if rate else None,
                         speed=dict(lines_per_min=round(60 * rate, 1),
                                    audio_per_wall=round(stats['audio'] / wall, 2) if wall else 0),
                         recent=([dict(name=job.name, text=job.text, secs=round(len(a) / SR, 1), gen=round(gen_s, 1),
                                       file=f'{job.name}.m4a', flag=bool(problems))] + live.s['recent'])[:12])
            except Exception as e:
                with state_lock:
                    stats['errors'] += 1
                live.log(f'ERROR saving {job.name}: {e}', 'error')
                live.set(errors=stats['errors'])
            finally:
                with state_lock:
                    inflight[0] -= 1

    writers = [threading.Thread(target=writer, daemon=True) for _ in range(2)]
    for w in writers:
        w.start()
    pending = list(todo)
    fails_in_row = 0
    try:
        while pending or not retakes.empty() or inflight[0] > 0:
            if pause_file.exists():
                if not live.s['paused']:
                    live.log('Paused. Press Resume on the page (or delete pause.txt) to carry on.')
                    live.set(paused=True, state='paused', current=None)
                time.sleep(1)
                continue
            if live.s['paused']:
                live.log('Resumed.')
                live.set(paused=False)
            try:
                job = retakes.get_nowait()
            except queue.Empty:
                if not pending:  # only retakes from clips still being checked can come now
                    time.sleep(0.2)
                    continue
                job = pending.pop(0)
            live.set(state='making voices', current=dict(name=job.name, text=job.text, attempt=job.attempt),
                     gpu_mem=model.gpu_note())
            live.log(f'{stats["done"] + 1}/{total} {job.voice}: {job.text}')
            t = time.perf_counter()
            try:
                a = model.say(job)
                fails_in_row = 0
            except Exception as e:
                fails_in_row += 1
                with state_lock:
                    stats['errors'] += 1
                live.log(f'ERROR making {job.name}: {e}', 'error')
                live.set(errors=stats['errors'])
                if not args.fake:
                    with contextlib.suppress(Exception):
                        model.torch.cuda.empty_cache()
                if fails_in_row >= 3:
                    raise SystemExit('Three lines in a row failed; stopping so nothing is wasted. See engine.log.')
                continue
            gen_s = time.perf_counter() - t
            live.time('generate', gen_s)
            live.time('audio seconds per generate second', (len(a) / SR) / gen_s if gen_s else 0)
            with state_lock:
                inflight[0] += 1
            work.put((job, a, stamp(job), gen_s))
        live.set(state='finishing the last saves', current=None)
        for _ in writers:
            work.put(None)
        for w in writers:
            w.join()
        checker.report()
        live.set(state='done', current=None, eta=0)
        live.log(f'Done: {stats["made"]} clips made, {stats["retakes"]} retakes, {stats["flagged"]} need a listen, '
                 f'{stats["errors"]} errors, in {(time.time() - start) / 60:.0f} min. Next: "send".')
    except KeyboardInterrupt:
        live.set(state='stopped (Ctrl+C)', current=None)
        live.log('Stopped. Run again to carry on; finished lines are kept.')
        return 130
    finally:
        live.dump()
    hold(args, live)
    return 0


def hold(args, live: Live) -> None:
    """Keep the live page up until Enter is pressed, so the last run can still be looked at."""
    if args.exit_when_done or args.no_page:
        return
    live.log('The live page stays up. Press Enter here to close it.')
    with contextlib.suppress(KeyboardInterrupt, EOFError):
        input()


def review(out: Path, body: dict, keep: bool) -> None:
    flagged = load_json(out / 'flagged.json', {})
    name = body.get('name', '')
    if name not in flagged:
        return
    if keep:
        kept = load_json(out / 'kept.json', {})
        kept[name] = flagged.pop(name)
        write_json(out / 'kept.json', kept)
    else:
        flagged.pop(name)
        attempts = load_json(out / 'attempts.json', {})
        attempts[name] = attempts.get(name, 0) + 1
        write_json(out / 'attempts.json', attempts)
        for ext in ('.wav', '.m4a', '.sig'):
            with contextlib.suppress(OSError):
                (out / (name + ext)).unlink()
    write_json(out / 'flagged.json', flagged)


def bench(args, live: Live) -> int:
    """Speed test and proof (plan 17 steps 0 and 2): the golden lines, old way vs new way, same seeds."""
    import numpy as np
    lines = game_lines(args.voices, live)
    pick, per = [], max(1, 30 // len(args.voices))
    for v in args.voices:
        mine = [l for l in lines if l['voice'] == v]
        mine.sort(key=lambda l: len(l['text']))
        if mine:  # short, middle and long lines for each voice
            step = max(1, len(mine) // per)
            pick += mine[::step][:per]
    gold = args.out / 'golden'
    live.set(mode='bench', total=2 * len(pick), state='speed test')
    serve(live, args.out, {})
    if not args.no_page:
        webbrowser.open(f'http://127.0.0.1:{PORT}')
    model = Voice(live, args.fake)
    results = {'old': [0.0, 0.0], 'new': [0.0, 0.0]}
    same, diff = 0, []
    for i, l in enumerate(pick):
        job = Job(l)
        outs = {}
        for way in ('old', 'new'):
            live.set(current=dict(name=job.name, text=job.text, attempt=way), done=2 * i + (way == 'new'))
            t = time.perf_counter()
            a = model.say(job, fast=(way == 'new'))
            dt = time.perf_counter() - t
            results[way][0] += dt
            results[way][1] += len(a) / SR
            outs[way] = a
            write_wav(gold / way / job.voice / f'{job.key}.wav', a)
            live.log(f'{way} way {job.name}: {dt:.1f}s for {len(a) / SR:.1f}s of speech')
        if outs['old'].shape == outs['new'].shape and np.array_equal(outs['old'], outs['new']):
            same += 1
        else:
            diff.append(job.name)
    o, n = results['old'], results['new']
    rep = [f'Golden lines: {len(pick)}',
           f'Old way: {o[0]:.0f}s for {o[1]:.0f}s of speech ({o[1] / o[0]:.2f}x real time)' if o[0] else '',
           f'New way: {n[0]:.0f}s for {n[1]:.0f}s of speech ({n[1] / n[0]:.2f}x real time)' if n[0] else '',
           f'Speed-up inside the generator: {o[0] / n[0]:.2f}x' if n[0] else '',
           f'Identical audio: {same} of {len(pick)} lines' + (f' (different: {", ".join(diff[:5])})' if diff else ''),
           'Background saving and encoding add more on a real run: the graphics card never waits for them.',
           f'Listen: {gold}']
    for r in filter(None, rep):
        live.log(r)
    (args.out / 'bench.txt').write_text('\n'.join(filter(None, rep)), encoding='utf8')
    live.set(state='speed test done', done=2 * len(pick), current=None)
    hold(args, live)
    return 0


def send(args, live: Live) -> int:
    """Copy finished clips into the game (packages/client/public/voice/vox) and rebuild the index."""
    lines = game_lines(args.voices, live)
    have = earlier_takes(args.have)
    flagged = read_json(args.out / 'flagged.json', {})
    vox = REPO / 'packages/client/public/voice/vox'
    added = from_engine = from_batch = held = 0
    encode: list[tuple[Path, Path]] = []
    for l in lines:
        if in_game(l):
            continue
        job = Job(l)
        dest = vox / l['voice'] / f"{l['key']}.m4a"
        mine = args.out / l['voice'] / f"{l['key']}.m4a"
        if job.name in flagged:
            held += 1
            continue
        sig = args.out / job.voice / f'{job.key}.sig'
        if mine.exists() and sig.exists() and (job.voice != 'dispatch' or same(sig.read_text(), stamp(job))):  # never the old dispatcher
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(mine, dest)
            from_engine += 1
        elif job.name in have or job.key in have:
            encode.append((have.get(job.name) or have[job.key], dest))
            from_batch += 1
    if encode:
        from concurrent.futures import ThreadPoolExecutor
        live.log(f'Turning {len(encode)} earlier WAVs into small m4a files for the game...')
        live.set(state='copying into the game', total=len(encode), done=0)
        done = [0]
        def one(pair):
            to_m4a(*pair)
            done[0] += 1
            if done[0] % 250 == 0:
                live.log(f'  {done[0]} of {len(encode)}')
                live.set(done=done[0])
        with ThreadPoolExecutor(max(1, min(6, (os.cpu_count() or 2) - 1))) as pool:
            list(pool.map(one, encode))
    added = from_engine + from_batch
    live.log(f'Added {added} clips to the game ({from_engine} from this engine, {from_batch} from earlier batches). '
             f'{held} still need a listen on the live page and were held back.')
    if not added and not getattr(args, 'before', None):
        return 0
    npm = shutil.which('npm')
    if not npm:
        live.log('Node.js is missing (winget install --id OpenJS.NodeJS.LTS -e). The clips are copied; '
                 'run "npm run voices -- --index" in the game folder after installing it.', 'warn')
        return 1
    if args.save:
        return save_to_github(live, npm, getattr(args, 'before', None))
    for cmd in (['voices', '--', '--index'], ['line-lengths']):
        live.log('Running npm run ' + ' '.join(cmd))
        if npm_run(live, npm, *cmd):
            live.log('That step failed. Run "npm ci" once in the game folder, then try again.', 'error')
            return 1
    live.log('Clips are in the game folder. Use option 5 in Voice-Engine.cmd to put them on GitHub as a pull request.')
    return 0


VOICE_FILES = ['packages/client/public/voice', 'content/dialogue/lineLengths.json', 'content/voices/cast.json',
               'content/voices/cast-review.json']


NO_WINDOW = getattr(subprocess, 'CREATE_NO_WINDOW', 0)  # no black boxes popping up from the app window


def git(*a: str) -> subprocess.CompletedProcess:
    if a[0] == 'fetch':  # a stalled line or a sign-in question must not hold the app up all night
        try:
            return subprocess.run(['git', *a], cwd=REPO, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=120,
                                  env={**os.environ, 'GIT_TERMINAL_PROMPT': '0'}, creationflags=NO_WINDOW)
        except subprocess.TimeoutExpired:
            return subprocess.CompletedProcess(a, 124, '', 'took too long')
    return subprocess.run(['git', *a], cwd=REPO, capture_output=True, text=True, creationflags=NO_WINDOW)


def npm_run(live: 'Live', npm: str, *cmd: str) -> int:
    """npm run, with its output in the live log instead of a console."""
    r = subprocess.run([npm, 'run', '--silent', *cmd], cwd=REPO, capture_output=True, text=True,
                       encoding='utf8', errors='replace', creationflags=NO_WINDOW)
    for ln in (r.stdout + r.stderr).splitlines()[-15:]:
        if ln.strip():
            live.log('  ' + ln.rstrip())
    return r.returncode


def author() -> list[str]:
    """Git refuses to commit on a PC that never told it a name. Then use the game's own GitHub name, for this
    commit only: no git setting is changed."""
    if git('config', 'user.name').stdout.strip() and git('config', 'user.email').stdout.strip():
        return []
    return ['-c', 'user.name=NoLipLearning', '-c', 'user.email=65476327+NoLipLearning@users.noreply.github.com']


def save_to_github(live: Live, npm: str, before=None) -> int:
    """Commit ONLY the voice files on a new voices/<date> branch made from the latest game, push it and open the
    pull request page. Your own branch and edits are left as they were."""
    if not shutil.which('git'):
        live.log('Git is missing: winget install --id Git.Git -e', 'error')
        return 1
    start = git('rev-parse', '--abbrev-ref', 'HEAD').stdout.strip()
    branch = 'voices/engine-' + time.strftime('%Y%m%d-%H%M')
    aside = 'stash@{0}'  # where your own edits are
    stashed = bool(git('status', '--porcelain', '--untracked-files=no').stdout.strip())
    if stashed and git('stash', 'push', '--quiet', '-m', 'put aside by the voice engine').returncode:
        live.log('Could not put your unsaved edits aside. Save or discard them, then try again.', 'error')
        return 1
    try:
        if git('fetch', '--quiet', 'origin', GAME).returncode or git('switch', '-c', branch, f'origin/{GAME}').returncode:
            live.log('Could not get the latest game from GitHub. Check the internet and try again.', 'error')
            return 1
        if before:  # e.g. the Voice Studio putting each person's own voice in (content/voices/cast.json)
            before()
        for cmd in (['voices', '--', '--index'], ['line-lengths']):
            if npm_run(live, npm, *cmd):
                live.log('npm run ' + ' '.join(cmd) + ' failed. Run "npm ci" once in the game folder, then retry.', 'error')
                return 1
        git('add', '--', *[f for f in VOICE_FILES if (REPO / f).exists()])
        if not git('diff', '--cached', '--quiet').returncode:
            live.log('Nothing new to save.')
            return 0
        n = len(git('diff', '--cached', '--name-only').stdout.split())
        c = git(*author(), 'commit', '-m', f'Voice lines from the voice engine ({n} files)')
        if c.returncode:
            live.log('Commit failed: ' + c.stderr[:300], 'error')
            # Put the prepared files aside, or all of them would land on the player's own branch as unsaved edits.
            if not git('stash', 'push', '--quiet', '-m', f'voice clips prepared for {branch}').returncode:
                aside = 'stash@{1}'
            live.log('The prepared files are set aside in "git stash list". The recordings themselves are safe in the '
                     'output folder, so you can also just press Send again.', 'warn')
            return 1
        live.log(f'Saved {n} files on {branch}. Pushing to GitHub (sign in if a window asks)...')
        if git('push', '-u', 'origin', branch).returncode:
            live.log(f'Push failed. The clips are safe on the {branch} branch; run "git push -u origin {branch}" later.',
                     'error')
            return 1
        live.log('Pushed. Opening the pull request page: press "Create pull request", then tell the Claude thread.')
        webbrowser.open(f'https://github.com/NoLipLearning/modding/compare/{GAME}...{branch}?expand=1')
        return 0
    finally:
        git('switch', '--quiet', start)
        if stashed and git('stash', 'pop', '--quiet', aside).returncode:
            live.log('Your put-aside edits are safe: see "git stash list".', 'warn')


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('command', choices=['plan', 'bench', 'run', 'send', 'page', 'words'])
    ap.add_argument('--out', type=Path, default=Path(os.getenv('PD_VOICE_OUT', r'D:\PaidLeaveVoices\Engine')))
    ap.add_argument('--have', type=Path, action='append',
                    help='folder with WAVs from an earlier batch (default: Vox2\\GameBatch); repeatable')
    ap.add_argument('--voices', default=','.join(VOICES), help='which speakers, comma separated')
    ap.add_argument('--limit', type=int, help='make at most this many lines (a quick test)')
    ap.add_argument('--fake', action='store_true', help='test the plumbing with a beep, no voice model')
    ap.add_argument('--no-words', action='store_true', help='skip the speech-to-text word check')
    ap.add_argument('--no-page', action='store_true', help='do not open the live page')
    ap.add_argument('--exit-when-done', action='store_true')
    ap.add_argument('--save', action='store_true', help='with send: commit the voice files and open a pull request')
    args = ap.parse_args(argv)
    args.voices = [v.strip() for v in args.voices.split(',') if v.strip()]
    args.have = args.have or [VOX / 'GameBatch']
    args.out.mkdir(parents=True, exist_ok=True)
    live = Live(args.out)
    live.log(f'Paid Leave PD voice engine: {args.command}{" (stand-in beep)" if args.fake else ""}. '
             f'Output: {args.out}. Log: {args.out / "engine.log"}')
    if args.command == 'page':
        live.s.update(read_json(args.out / 'status.json', {}))
        serve(live, args.out, {})
        webbrowser.open(f'http://127.0.0.1:{PORT}')
        hold(args, live)
        return 0
    if args.command == 'words':
        ear = Ear(live)
        ok = ear.start()
        ear.stop()
        return 0 if ok else 1
    lock = args.out / 'engine.lock'
    if args.command in ('run', 'bench', 'send'):
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
        except FileExistsError:
            pid = lock.read_text().strip()
            if pid_alive(pid):
                raise SystemExit(f'Another voice engine run is going (process {pid}). Close it first.')
            lock.write_text(str(os.getpid()))
    try:
        if args.command == 'plan':
            plan(args, live)
            return 0
        return dict(run=run, bench=bench, send=send)[args.command](args, live)
    except SystemExit as e:
        live.log(str(e), 'error')
        live.set(state='stopped: ' + str(e))
        return 1
    except Exception:
        live.log(traceback.format_exc(), 'error')
        live.set(state='crashed (see log)')
        return 1
    finally:
        if args.command in ('run', 'bench', 'send'):
            with contextlib.suppress(OSError):
                lock.unlink()


def pid_alive(pid: str) -> bool:
    try:
        n = int(pid)
    except ValueError:
        return False
    if os.name == 'nt':
        r = subprocess.run(['tasklist', '/FI', f'PID eq {n}'], capture_output=True, text=True, creationflags=NO_WINDOW)
        return str(n) in r.stdout and 'python' in r.stdout.lower()  # a reused PID of another program is not us
    try:
        os.kill(n, 0)
        return True
    except OSError:
        return False


if __name__ == '__main__':
    sys.exit(main())
