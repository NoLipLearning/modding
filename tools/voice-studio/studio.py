"""Paid Leave Voice Studio: one app window for making the game's VoxCPM2 voices on Eric's Windows PC.

Started by "Paid Leave Voice Studio.exe" (see Build-Voice-Studio.cmd) or by hand:
    D:\\PaidLeaveVoices\\Vox2\\env\\Scripts\\python.exe tools\\voice-studio\\studio.py
It serves its page at http://127.0.0.1:8766 and opens it as an app window (Edge app mode, no tabs or address
bar). The model loads once and stays loaded; everything uses the one graphics card in turn:

  Make      the game's missing lines, most-heard first, with Pause/Stop and the live log
  Cast      a unique voice for every person: design a voice from their bio, audition, keep, make their lines
  Lab       yelps, screams, grunts, laughs or any line in any voice, several takes at once, keep the best
  Speed     speed test of Standard vs Turbo (fp16) vs graph mode, with a blind listening test
  Listen    clips the checker flagged, Keep or Redo
  Send      put finished clips (and every person's cast voices) into the game and open a pull request

Add --fake to test the whole app with a beep instead of the voice model (no graphics card needed).
The engine (tools/voice-engine/engine.py) does the voice work; this file is the app around it.
"""
from __future__ import annotations

import argparse
import contextlib
import hashlib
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
from types import SimpleNamespace
from urllib.parse import parse_qs, unquote, urlparse

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'voice-engine'))
import engine as E  # noqa: E402

PORT = int(os.getenv('PD_PORT', '8766'))  # the rented machine exposes this port
REPO = E.REPO
SR = E.SR
DEFAULTS = dict(precision='bf16', graphs=False, voices=E.VOICES, order='heard', words=True, power=100)
NIGHT_HOURS, NIGHT_LOOK = 6, float(os.getenv('PD_LOOK', '180'))  # by itself: stops after this many hours with nothing new, looks this often (s)
POWER = (100, 60, 35, 15)  # how much of the graphics card making voices may use, in percent
# People who keep one shared voice: you (the officer, one voice for both co-op players), dispatch
# (a designed voice, dispatch.wav), the radio units (many callers in one card). Traffic-stop drivers share one slot in the game today.
# The sound test's four ways: two card modes, and the model's normal or "relaxed" settings (its guide: a cfg nearer
# 1.5 is more relaxed and natural, more steps add detail).
SOUND = [dict(id='turbo', label='Turbo', precision='fp16', cfg=E.CFG, steps=E.STEPS),
         dict(id='turbo-relaxed', label='Turbo, relaxed', precision='fp16', cfg=1.6, steps=24),
         dict(id='standard', label='Standard', precision='bf16', cfg=E.CFG, steps=E.STEPS),
         dict(id='standard-relaxed', label='Standard, relaxed', precision='bf16', cfg=1.6, steps=24)]
# One hand-written voice direction per person (sex, age, texture, manner).
DIRECTIONS: dict[str, str] = json.loads((Path(__file__).parent / 'voices.json').read_text(encoding='utf8'))
NOT_CAST = {'officer', 'dispatch', 'radio-units'}
# Ready-made sound types for the Lab and for each person's own yelp, gasp and scream (the game plays
# reaction/yelp, reaction/gasp and reaction/scream for a cast person when they are hurt).
PRESETS = {
    'scream': dict(label='Scream (shot / hurt bad)', style='screaming in agony, raw strained throat, desperate',
                   text='AAAAGH! AAAAH!'),
    'yelp': dict(label='Yelp (hit, bitten)', style='a sudden sharp yelp of pain, startled', text='Ow! Agh!'),
    'gasp': dict(label='Gasp (shocked)', style='a sharp shocked gasp, frightened', text='[Surprise-wa] Oh!'),
    'tased': dict(label='Tased', style='convulsing, gritted teeth, strained stuttering groan',
                  text='Gaaah-ah-ah-ah-ah!'),
    'terror': dict(label='Terrified, calling for help', style='terrified, panicked, screaming for help',
                   text='Help! Somebody help me!'),
    'grunt': dict(label='Grunt (struggling)', style='short physical effort grunts, struggling, out of breath',
                  text='Hngh! Ugh! Nngh!'),
    'oof': dict(label='Winded (punched)', style='winded, the air knocked out of him', text='Oof! Ugh...'),
    'angry': dict(label='Angry yell', style='furious, yelling at the top of his lungs', text='Get off me! Get the hell off me!'),
    'laugh': dict(label='Laugh', style='laughing hysterically', text='[laughing] Ha ha ha! Oh man!'),
    'sob': dict(label='Crying', style='sobbing, crying, broken trembling voice', text='Why... why did you do that...'),
    'dying': dict(label='Dying groan', style='weak, fading, barely audible dying breath', text='Ugh... uhh...'),
    'sigh': dict(label='Sigh', style='tired, fed up', text='[sigh] Unbelievable.'),
}
REACTIONS = ['yelp', 'gasp', 'scream']


def now() -> str:
    return time.strftime('%H:%M:%S')


def slug(s: str) -> str:
    return re.sub(r'[^a-z0-9]+', '-', s.lower()).strip('-')[:40] or 'voice'


def sha(b: bytes) -> str:
    return hashlib.sha256(b).hexdigest()


class Quiet:
    """A stand-in for the live log, for counting lines without changing what the page shows."""
    def log(self, *a, **k) -> None: ...
    def set(self, **k) -> None: ...
    def time(self, *a, **k) -> None: ...


class Item:
    """One clip to make. name is its path under the output folder (no extension)."""
    __slots__ = ('name', 'text', 'ref', 'seedkey', 'attempt', 'sig', 'n', 'style', 'gen')

    def __init__(self, name, text, ref, seedkey, sig, attempt=0, n=0, style='', gen=None):
        self.name, self.text, self.ref, self.seedkey, self.sig = name, text, ref, seedkey, sig
        self.attempt, self.n, self.style, self.gen = attempt, n, style, gen  # gen: the person's voice version when planned

    @property
    def seed(self) -> int:  # the PD-All.py seed rule, so game lines match the first batch's voices
        return (zlib.crc32(self.seedkey.encode()) + self.attempt) % 2**32


class Stop(Exception):
    pass


class Studio:
    def __init__(self, out: Path, fake: bool):
        self.out, self.fake = out, fake
        self.live = E.Live(out)
        self.ear = E.Ear(self.live)
        self.settings = {**DEFAULTS, **E.read_json(out / 'studio-settings.json', {})}
        self.model: E.Voice | None = None
        self.quick: 'queue.Queue' = queue.Queue()
        self.long: 'queue.Queue' = queue.Queue()
        self.task = ''  # the long job going now
        self.stop_ev, self.pause_ev = threading.Event(), threading.Event()
        self.lock = threading.Lock()  # start(): one long job at a time
        self.jlock = threading.RLock()  # every read-modify-write of actors/flagged/attempts/kept.json
        self.clip_lock = threading.Lock()  # a clip is saved or a person's takes are deleted, never both at once
        self.dlock = threading.RLock()  # the cast sheet is fetched once
        self.vgen: dict[str, int] = {}  # per person: bumped when their voice is dropped or replaced
        self.rev = 0  # bumped by anything that changes what is left to make (the plan cache)
        self.ping = time.time()
        self.lab: list[dict] = [t for t in E.read_json(out / 'lab' / 'takes.json', None) or [] if (out / t['file']).exists()]
        if not self.lab and (out / 'lab' / 'takes.json').exists():  # damaged or stale: set it aside, never write over it
            (out / 'lab' / 'takes.json').replace(out / 'lab' / 'takes-old.json')
        self.heard_all = False  # every voice's pitch is known, so 'wrong voice' can be trusted
        self.undos: list[dict] = []  # what each Love, Redo and pick changed, newest last
        self.called_off: dict[str, int] = {}  # per person: bumped by Undo, so tries still queued for them are not made
        self.text_cache: dict[str, str] = {}
        self.left = 0
        self.batch: set[str] | None = None
        self.clips_now: tuple[float, dict] | None = None
        self.old: dict[str, list[Path]] = {}  # the old lines last shown on the page: only these can be deleted
        self.stops = 0  # bumped by Stop: tries queued before it are dropped
        self.trying: dict[str, int] = {}  # per person: rounds of tries asked for and not finished
        self.picked: set[str] = set()  # voices Eric picked from the tries, waiting for their 3 lines and a scream
        self.prompts_ready = threading.Event()  # set once old prompts are rewritten at startup
        self.cast_cache: dict | None = None
        self.by_id: dict[str, dict] = {}
        self.rows: dict[str, dict] | None = None  # per-person facts that only change with the cast sheet
        self.heard: dict[str, int] | None = None
        self.game_cache: tuple[float, dict] | None = None
        self.plan_cache: tuple = ()
        self.hashes: dict[tuple, str] = {}
        self.night = 0.0  # carrying on by itself: until this time (0: off)
        self.looked = 0.0  # when it last asked GitHub for new lists
        self.list_seen = ''  # the version of the game those lists are from
        self.asked: dict[str, int] = {}  # what it has tried by itself, so one stubborn clip is not made all night
        self.pitches: dict[str, tuple] = {}  # per person: (voice clip's time and size, pitch)
        (out / 'lab').mkdir(parents=True, exist_ok=True)
        (out / 'cast').mkdir(exist_ok=True)
        self.live.set(state='ready', task='', mode='', settings=self.settings)

    # ------------------------------------------------------------------ the graphics card, one job at a time
    def touch(self) -> None:
        self.rev += 1

    def recipe(self) -> dict:
        """How hard the model follows the text (cfg) and how many passes it takes (steps), as the sound test picked."""
        return dict(steps=int(self.settings.get('steps') or E.STEPS), cfg=float(self.settings.get('cfg') or E.CFG))

    def voice(self, prec: str | None = None, graphs: bool | None = None) -> E.Voice:
        prec = prec or self.settings['precision']
        graphs = bool(self.settings['graphs'] if graphs is None else graphs)
        if self.model is None:
            self.live.set(state='loading the voice model (about a minute, once)')
            self.model = E.Voice(self.live, self.fake, precision=prec, graphs=graphs)
            self.live.set(state=self.task or 'ready')
        elif not self.model.set_mode(prec, graphs):
            self.live.log('Going back to Standard needs a fresh load of the model...')
            self.model = None
            with contextlib.suppress(Exception):
                import torch
                torch.cuda.empty_cache()
            self.model = E.Voice(self.live, self.fake, precision=prec, graphs=graphs)
            self.live.set(state=self.task or 'ready')
        self.use_power()
        self.live.set(mode=self.model.mode, gpu_mem=self.model.gpu_note())
        return self.model

    def use_power(self) -> None:
        """Hand the chosen share of the computer to the model (right away, also in the middle of a clip) and, below full
        power, let every other program go first on the processor."""
        p = self.settings['power'] if self.settings.get('power') in POWER else 100
        if self.model:
            self.model.power = p
        if os.name == 'nt':
            with contextlib.suppress(Exception):
                import ctypes
                k = ctypes.windll.kernel32
                k.GetCurrentProcess.restype = ctypes.c_void_p
                k.SetPriorityClass(ctypes.c_void_p(k.GetCurrentProcess()), 0x20 if p == 100 else 0x4000 if p > 35 else 0x40)

    def worker(self) -> None:
        while True:
            try:
                fn = self.quick.get(timeout=0.2)
            except queue.Empty:
                try:
                    name, fn = self.long.get_nowait()
                except queue.Empty:
                    if not self.task:
                        self.stop_ev.clear()  # a Stop pressed with nothing running must not block the next Lab take
                        if self.picked:
                            self.start('making samples', self.sample_picked)
                        elif self.night and time.time() - self.looked > NIGHT_LOOK:
                            self.safely(self.carry_on)
                    continue
                self.stop_ev.clear()
                self.pause_ev.clear()
                self.live.set(task=name, paused=False)
                self.safely(fn)
                self.stop_ev.clear()
                self.pause_ev.clear()
                self.touch()
                if self.night:  # the hours with nothing new count from here, however long the job took
                    self.night = time.time() + NIGHT_HOURS * 3600
                self.live.set(task='', current=None, paused=False)
                self.task = ''
                continue
            self.safely(fn, quick=True)
            if not self.task:
                self.stop_ev.clear()

    def safely(self, fn, quick=False) -> None:
        try:
            fn()
        except Stop:
            if not (quick and self.task):  # a Lab take stopped inside a running job: the job reports it
                self.live.log('Stopped. Finished clips are kept; start again any time to carry on.')
                self.live.set(state='stopped')
        except SystemExit as e:
            self.live.log(str(e), 'error')
            self.live.set(state='stopped: ' + str(e)[:120])
        except Exception:
            self.live.log(traceback.format_exc(), 'error')
            self.live.set(state='something broke (see the log)')
        if quick and not self.task:
            self.live.set(current=None)

    def checkpoint(self, lab: bool = True) -> None:
        """Between clips: run Lab requests first, then honour Pause and Stop. lab=False keeps them waiting, for a test
        that must stay in one mode."""
        while lab and not self.stop_ev.is_set():
            try:
                fn = self.quick.get_nowait()
            except queue.Empty:
                break
            self.safely(fn, quick=True)
        if self.pause_ev.is_set():
            self.live.log('Paused. Press Resume to carry on' + (' (the Lab still works while paused).' if lab else '.'))
            self.live.set(paused=True, state='paused', current=None)
            while self.pause_ev.is_set() and not self.stop_ev.is_set():
                if not lab:
                    time.sleep(0.3)
                    continue
                try:
                    self.safely(self.quick.get(timeout=0.3), quick=True)
                except queue.Empty:
                    pass
            self.live.set(paused=False)
            if not self.stop_ev.is_set():
                self.live.log('Resumed.')
        if self.stop_ev.is_set():
            raise Stop()

    def start(self, name: str, fn) -> str:
        with self.lock:  # two clicks at once must not both get in
            if self.task:
                return f'Busy with "{self.task}". Stop it first.'
            self.task = name
        self.long.put((name, fn))
        return ''

    def edit(self, p: Path, fn, default):
        """Read-modify-write one JSON file under the one lock, so two threads never lose each other's change."""
        with self.jlock:
            d = E.load_json(p, default)
            r = fn(d)
            E.write_json(p, d)
            return r

    # ------------------------------------------------------------------ data from the game
    def cast_data(self) -> dict:
        """The cast sheet (163 people, their bios and lines, how often each line is said) from the game on GitHub."""
        with self.dlock:
            if self.cast_cache is None:
                data = None
                if shutil.which('git') and not os.getenv('PD_LOCAL_LINES'):
                    E.git('fetch', '--quiet', 'origin', E.GAME)
                    r = E.git('show', f'origin/{E.GAME}:packages/client/public/cast/cast.json')
                    if r.returncode == 0:
                        data = json.loads(r.stdout)
                if data is None:
                    data = E.read_json(REPO / 'packages/client/public/cast/cast.json', {'characters': []})
                nxt, by = E.next_batch(), {c['id']: c for c in data.setdefault('characters', [])}
                for c in nxt.get('people', []):  # people and lines that are written but not in the game yet
                    if c['id'] not in by:
                        by[c['id']] = {**c, 'lines': []}
                        data['characters'].append(by[c['id']])
                have = {(p, l['k']): l for p, c in by.items() for l in c.get('lines', [])}
                for l in nxt.get('lines', []):
                    if l['who'] in by:
                        at = (l['who'], l['k'])
                        if at not in have:
                            have[at] = dict(t=l['t'], k=l['k'], v=l['k'].split('/')[0])
                            by[l['who']].setdefault('lines', []).append(have[at])
                        if l.get('how'):  # how it is said: "shouting, out of breath"
                            have[at]['how'] = l['how']
                # Old recordings whose words nobody says any more: the sheet only knows the start of them ("Hes in there…")
                self.text_cache = {f'{l["voice"]}/{l["key"]}': l['text'] for l in E.latest_lines()}
                for c in data.get('characters', []):
                    keep = [l for l in c.get('lines', []) if l['k'] in self.text_cache or not (l.get('t') or '').endswith('…')]
                    self.left += len(c.get('lines', [])) - len(keep)
                    c['lines'] = keep
                self.by_id = {c['id']: c for c in data.get('characters', [])}
                self.cast_cache = data
            return self.cast_cache

    def char(self, pid: str) -> dict:
        self.cast_data()
        return self.by_id.get(pid, {'id': pid})

    def heard_counts(self) -> dict[str, int]:
        with self.dlock:
            if self.heard is None:
                heard: dict[str, int] = {}
                for c in self.cast_data().get('characters', []):
                    for l in c.get('lines', []):
                        heard[l['k']] = max(heard.get(l['k'], 0), int(l.get('n') or 0))
                self.heard = heard
            return self.heard

    def game_cast(self) -> dict:
        """What the game has installed now: content/voices/cast.json on the game branch (looked up at most every 2 minutes)."""
        if self.game_cache and time.time() - self.game_cache[0] < 120:
            return self.game_cache[1]
        r = E.git('show', f'origin/{E.GAME}:content/voices/cast.json') if shutil.which('git') else None
        if r is not None and r.returncode == 0:
            data = json.loads(r.stdout)
        else:
            data = E.read_json(REPO / 'content/voices/cast.json', {'slots': {}, 'seconds': {}})
        self.game_cache = (time.time(), data)
        return data

    def refhash(self, ref: Path) -> str:
        """sha of a voice clip, remembered until the file changes."""
        stt = ref.stat()
        key = (str(ref), stt.st_mtime_ns, stt.st_size)
        if key not in self.hashes:
            self.hashes[key] = sha(ref.read_bytes())
        return self.hashes[key]

    def cast_files(self) -> set[str]:
        """Every person's finished clip, as 'cast/<id>/<key>' (one folder walk instead of a stat per line)."""
        return {m.relative_to(self.out).with_suffix('').as_posix() for m in (self.out / 'cast').rglob('*.m4a')}

    # ------------------------------------------------------------------ making clips (shared by Make and Cast)
    def stale(self, it: Item) -> bool:
        """True when the person this clip is for has dropped or replaced their voice since it was planned."""
        return it.gen is not None and self.vgen.get(it.name.split('/')[1], 0) != it.gen

    def make_all(self, items: list[Item], label: str) -> dict:
        """Make every item: graphics card in front, saving/checking/encoding on two background threads,
        one automatic retake for a clip that fails the checker, then the 'needs a listen' list."""
        live, out = self.live, self.out
        checker = E.Checker(live, self.ear)
        model = self.voice()
        state = threading.Lock()
        work: 'queue.Queue' = queue.Queue(maxsize=6)
        retakes: 'queue.Queue[Item]' = queue.Queue()
        first = {i.name: i.attempt for i in items}
        inflight = [0]
        fatal: list[str] = []
        st = dict(done=0, made=0, retakes=0, flagged=0, errors=0, audio=0.0)
        total = len(items)
        start = time.time()
        live.set(state=label, total=total, done=0, made=0, retakes=0, flagged=0, errors=0, eta=None, recent=[])
        if os.name == 'nt':  # keep the PC awake while it works
            with contextlib.suppress(Exception):
                import ctypes
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)

        def skipped(it):  # the person's voice changed while this clip was waiting: it is not made
            with state:
                st['done'] += 1
                live.set(done=st['done'])
            live.log(f'Skipped {it.name}: that voice was dropped or replaced. Make it again with the new voice.', 'warn')

        def writer():
            while True:
                got = work.get()
                if got is None:
                    return
                it, a, gen_s = got
                try:
                    base = out / it.name
                    wav = base.with_suffix('.new.wav')  # its real name comes once it lands, so it never writes over a clip Undo brought back
                    t = time.perf_counter()
                    E.write_wav(wav, a)
                    live.time('save', time.perf_counter() - t)
                    t = time.perf_counter()
                    how = '' if '/reaction/' in it.name else it.style
                    problems = checker.check(a, re.sub(r'\[[^\]]*\]', '', it.text), how)
                    live.time('check', time.perf_counter() - t)
                    if problems and it.attempt == first.get(it.name, it.attempt):
                        with state:
                            st['retakes'] += 1
                        self.edit(out / 'attempts.json', lambda d: d.__setitem__(it.name, it.attempt + 1), {})
                        wav.unlink(missing_ok=True)
                        live.log(f'RETAKE {it.name}: {"; ".join(problems)}', 'warn')
                        retakes.put(Item(it.name, it.text, it.ref, it.seedkey, it.sig, it.attempt + 1, it.n,
                                         E.plainer(how, problems) if how else it.style, it.gen))
                        continue
                    landed = False
                    with self.clip_lock:  # a Redo on this person waits for the clip to land, or the clip is thrown away
                        if self.stale(it):
                            wav.unlink(missing_ok=True)
                        else:
                            t = time.perf_counter()
                            wav.replace(base.with_suffix('.wav'))
                            E.to_m4a(base.with_suffix('.wav'), base.with_suffix('.m4a'))
                            live.time('m4a encode', time.perf_counter() - t)
                            base.with_suffix('.sig').write_text(it.sig)
                            if problems:
                                self.edit(out / 'flagged.json', lambda d: d.__setitem__(
                                    it.name, dict(text=it.text, problems=problems, file=f'{it.name}.wav')), {})
                            landed = True
                    if not landed:
                        skipped(it)
                        continue
                    if problems:
                        live.log(f'NEEDS A LISTEN {it.name}: {"; ".join(problems)}', 'warn')
                    with state:  # one writer at a time updates the numbers, so they never run backwards
                        st['done'] += 1
                        st['made'] += 1
                        st['audio'] += len(a) / SR
                        st['flagged'] += bool(problems)
                        wall = time.time() - start
                        rate = st['done'] / wall if wall else 0
                        live.set(done=st['done'], made=st['made'], retakes=st['retakes'], flagged=st['flagged'],
                                 eta=round((total - st['done']) / rate) if rate else None,
                                 speed=dict(lines_per_min=round(60 * rate, 1), secs_per_line=round(1 / rate, 1) if rate else None,
                                            audio_per_wall=round(st['audio'] / wall, 2) if wall else 0),
                                 recent=([dict(name=it.name, text=it.text, secs=round(len(a) / SR, 1), gen=round(gen_s, 1),
                                               file=f'{it.name}.m4a', flag=bool(problems))] + live.s.get('recent', []))[:14])
                except (Exception, SystemExit) as e:  # SystemExit (ffmpeg missing) must not kill this thread silently
                    with state:
                        st['errors'] += 1
                        live.set(errors=st['errors'])
                    live.log(f'ERROR saving {it.name}: {e}', 'error')
                    if isinstance(e, SystemExit):
                        fatal.append(str(e))
                finally:
                    with state:
                        inflight[0] -= 1

        writers = [threading.Thread(target=writer, daemon=True) for _ in range(2)]
        for w in writers:
            w.start()
        pending = list(items)
        fails = made_n = 0
        try:
            while pending or not retakes.empty() or inflight[0] > 0:
                self.checkpoint()
                if fatal:
                    raise SystemExit(fatal[0])
                try:
                    it = retakes.get_nowait()
                except queue.Empty:
                    if not pending:
                        time.sleep(0.2)
                        continue
                    it = pending.pop(0)
                if self.stale(it):
                    skipped(it)
                    continue
                live.set(state=label, current=dict(name=it.name, text=it.text, attempt=it.attempt))
                who = it.name.split('/')[1] if it.name.startswith('cast/') else it.name.split('/')[0]
                live.log(f'{st["done"] + 1}/{total} {who}: {it.text}')
                if it.attempt == first.get(it.name):
                    self.ask_once(f'{it.name} {it.sig}')
                t = time.perf_counter()
                try:
                    a = model.make(it.text, it.ref, it.seed, style=it.style, **self.recipe())
                    fails = 0
                except Exception as e:
                    fails += 1
                    with state:
                        st['errors'] += 1
                        live.set(errors=st['errors'])
                    live.log(f'ERROR making {it.name}: {e}', 'error')
                    if not self.fake:
                        with contextlib.suppress(Exception):
                            model.torch.cuda.empty_cache()
                    if fails >= 3:
                        raise SystemExit('Three lines in a row failed; stopped so nothing is wasted. See the log.')
                    continue
                gen_s = time.perf_counter() - t
                live.time('generate', gen_s)
                with state:
                    inflight[0] += 1
                while True:  # a full queue (slow disk, dead writer) must never make Stop unreachable
                    try:
                        work.put((it, a, gen_s), timeout=0.5)
                        break
                    except queue.Full:
                        try:
                            self.checkpoint()
                        except BaseException:
                            with state:
                                inflight[0] -= 1
                            raise
                made_n += 1
                if made_n % 20 == 1:
                    live.set(gpu_mem=model.gpu_note())
        finally:
            for _ in writers:
                work.put(None)
            for w in writers:
                w.join()
            checker.report()
            live.dump()
        mins = (time.time() - start) / 60
        live.log(f'{label}: {st["made"]} clips made, {st["retakes"]} retakes, {st["flagged"]} need a listen, '
                 f'{st["errors"]} errors, in {mins:.0f} min.')
        live.set(state='done: ' + label, current=None, eta=0)
        return st

    # ------------------------------------------------------------------ Make (the game's role voices)
    def args(self, voices=None) -> SimpleNamespace:
        return SimpleNamespace(voices=voices or self.settings['voices'], have=[E.VOX / 'GameBatch'], out=self.out,
                               fake=self.fake)

    def plan_make(self, voices=None, live=None) -> list[Item]:
        live = live or self.live
        todo, _ = E.plan(self.args(voices), live)
        heard = self.heard_counts()
        items = [Item(j.name, j.text, j.voice, j.key, E.stamp(j), j.attempt, heard.get(j.name, 0), style=j.how) for j in todo]
        if self.settings['order'] == 'heard':
            items.sort(key=lambda i: -i.n)  # stable: ties keep the game's order
            live.log(f'Order: most-heard first ({sum(1 for i in items if i.n)} of {len(items)} lines were heard '
                          'in bot play; those go first).')
        return items

    def run_make(self, limit: int | None, voices=None) -> None:
        items = self.plan_make(voices)
        if limit:
            items = items[:limit]
        if not items:
            self.live.log('Nothing to make. Everything the game needs is made; use Send.')
            self.live.set(state='nothing to make')
            return
        self.make_all(items, 'making game lines')

    def plan_counts(self) -> dict:
        """What is left to make, for the page. Counting walks the whole game (seconds), so the answer is kept for a
        minute or until something that changes it happens (a settings change, a finished job, a verdict, a pick)."""
        key = (self.rev, tuple(self.settings['voices']))
        if self.plan_cache and self.plan_cache[0] == key and time.time() - self.plan_cache[1] < 60:
            return self.plan_cache[2]
        items = self.plan_make(live=Quiet())  # only counting: must not touch a running job's progress
        by: dict[str, int] = {}
        for i in items:
            v = i.name.split('/')[0]
            by[v] = by.get(v, 0) + 1
        res = dict(make=len(items), by=by, heard=sum(1 for i in items if i.n), cast_left=len(self.cast_items(None, True)))
        self.plan_cache = (key, time.time(), res)
        return res

    # ------------------------------------------------------------------ Cast: a voice for every person
    def actors(self) -> dict:
        return E.load_json(self.out / 'cast' / 'actors.json', {})

    def edit_actors(self, fn):
        return self.edit(self.out / 'cast' / 'actors.json', fn, {})

    def cast_rows(self) -> dict[str, dict]:
        """Per-person facts that only change when the cast sheet does (worked out once)."""
        with self.dlock:
            if self.rows is None:
                imgs = {f.stem for f in (REPO / 'packages/client/public/cast/img').glob('*.webp')}
                rows = {}
                for c in self.cast_data().get('characters', []):
                    if c.get('group') == 'shared' or c['id'] in NOT_CAST:
                        continue
                    own = [l for l in c.get('lines', []) if l.get('t')]
                    top = sorted(own, key=lambda l: -int(l.get('n') or 0))[:6]
                    rows[c['id']] = dict(
                        id=c['id'], name=c.get('name'), group=c.get('group'), bio=c.get('bio', ''), quote=c.get('quote', ''),
                        call=c.get('call') or c.get('where', ''), sex=c.get('sex', 'either'), slot=c.get('slot'),
                        lines=len(own), heard=sum(int(l.get('n') or 0) for l in own), desc=self.describe(c),
                        img=c['id'] in imgs, _keys=[l['k'] for l in own], _top=[(l['t'], l['k']) for l in top], _slot=game_slot(c))
                self.rows = rows
            return self.rows

    def people(self) -> list[dict]:
        acts, game, have, tries = self.actors(), self.game_cast(), self.cast_files(), self.tries()
        slots = game.get('slots', {})
        res = []
        for pid, r in self.cast_rows().items():
            a = acts.get(pid, {})
            # Made for the other sex, unless it can be heard to fit anyway. Pitch alone never condemns a voice: an
            # excited man can sit high and a gravelly woman low.
            hz = self.pitches.get(pid, (0, 0))[1]
            fits = hz and off_sex(hz, {'m': 'f', 'f': 'm'}.get(r['sex'], 'm')) and not off_sex(hz, r['sex'])
            wrong = bool(a.get('voice')) and r['sex'] in ('m', 'f') and a.get('sex') != r['sex'] and not fits
            res.append(dict({k: v for k, v in r.items() if k[0] != '_'},
                        made=sum(f'cast/{pid}/{k}' in have for k in r['_keys']),
                        reactions=[x for x in REACTIONS if f'cast/{pid}/reaction/{x}' in have],
                        voice=a.get('voice'), desc=a.get('desc') or r['desc'], vsex=a.get('sex'), wrong=wrong, chosen=bool(a.get('chosen')),
                        tries=tries.get(pid, []), trying=pid in self.trying,
                        when=max([a.get('picked') or '', (a.get('history') or [{}])[-1].get('when') or '', *(t.get('when') or '' for t in tries.get(pid, []))]),
                        installed=slots.get(r['_slot']) == pid, _robot=not a.get('voice') and REAL in note_words(a.get('note') or ''), verdict=a.get('verdict'), note=a.get('note') or '',
                        samples=[dict(t=t, f=f'cast/{pid}/{k}.m4a') for t, k in r['_top'] if f'cast/{pid}/{k}' in have][:4]))
        return res

    def game_clips(self) -> dict[str, str]:
        """What the game on this computer plays now, by clip name: 'own' (a person's own voice), 'vox' (a shared VoxCPM
        voice) or 'old' (the first computer voice). A name that is not here is silent: a murmur and a caption."""
        if not self.clips_now or time.time() - self.clips_now[0] > 120:
            base, got = REPO / 'packages/client/public/voice', {}
            for kind, tag in (('ai', 'old'), ('vox', 'vox'), ('mine', 'own'), ('cast', 'own')):  # the last one found wins, as in the game
                for folder, _, files in os.walk(base / kind):
                    at = Path(folder).relative_to(base if kind == 'cast' else base / kind).as_posix()
                    for f in files:
                        if f.endswith(('.m4a', '.mp3', '.ogg', '.wav')):
                            got[f'{at}/{f.rsplit(".", 1)[0]}'] = tag
            self.clips_now = (time.time(), got)
        return self.clips_now[1]

    def lines(self) -> dict:
        """Every line in the game, for the Lines and Breakdown tabs: each person's own, and the shared ones.
        k: clip name, w: person or group, t: words, n: how often it was heard in bot play, m: when it was made here
        (0: not yet), v: the role voice, g: what the game plays now (see game_clips), b: made in the earlier shared batch."""
        flagged = E.read_json(self.out / 'flagged.json', {})
        res, who, seen = [], {}, set()

        def made(folder: Path) -> dict[str, float]:
            got = {}
            for m in folder.rglob('*.m4a'):
                with contextlib.suppress(OSError):  # dropped while we look
                    got[m.relative_to(self.out).with_suffix('').as_posix()] = m.stat().st_mtime
            return got

        have = {}
        for d in ('cast', *E.VOICES):
            have.update(made(self.out / d))
        batch = self.batch
        if batch is None:  # the 7,000 or so lines made in the shared voices before this app
            batch = self.batch = set(E.earlier_takes([E.VOX / 'GameBatch']))
        sheet = self.cast_data().get('characters', [])  # also fills text_cache
        listed, now_, heard = self.text_cache, self.game_clips(), self.heard_counts()

        def add(k, w, t, n, role):
            f, m = flagged.get(k), have.get(k, 0)
            seen.add(k)
            res.append(dict(k=k, w=w, t=t, n=n, m=round(m, 1), v=role.split('/')[0], g=now_.get(k) or now_.get(role, ''),
                            b=int(role in listed and (role in batch or role.split('/', 1)[-1] in batch)),
                            f=f['file'] if f else f'{k}.m4a' if m else '', p=f['problems'] if f else []))

        mine = self.cast_rows()
        for c in sheet:
            pid = c['id']
            who[pid] = dict(name=c.get('name') or pid, group=c.get('group'), call=c.get('call') or c.get('where', ''))
            for l in c.get('lines', []):
                if not l.get('t') or '{' in l['t']:
                    continue
                if pid in mine:
                    add(f'cast/{pid}/{l["k"]}', pid, l['t'], int(l.get('n') or 0), l['k'])
                elif l['k'] in seen or l.get('shared'):  # already counted for its owner
                    continue
                else:
                    add(l['k'], pid, l['t'], int(l.get('n') or 0), l['k'])
            for x in REACTIONS if pid in mine else ():
                k = f'cast/{pid}/reaction/{x}'
                if k in have or k in flagged:
                    add(k, pid, f'({x})', 0, k)
        said = {l['k'] for c in sheet for l in c.get('lines', [])}
        for k, t in listed.items():  # written since the cast sheet was made: nobody's name on it yet
            if k not in said and t.strip() and '{' not in t:
                add(k, '@' + k.split('/')[0], t, 0, k)
        for k in sorted({*have, *flagged} - seen):  # shared clips made here of lines a person says
            if not k.startswith('cast/'):
                add(k, '@' + k.split('/')[0], listed.get(k) or flagged.get(k, {}).get('text') or k, heard.get(k, 0), k)
        return dict(lines=res, who=who, left=self.left)

    def redo_line(self, name: str) -> str:
        """One line again, as a new take. A person's is made right away and the old one stays until it lands; a shared
        one is made with the next Make shared lines."""
        if name.startswith('cast/'):
            pid = name.split('/')[1]
            if not any(i.name == name for i in self.cast_items([pid], True, force=name)):
                return 'That line has no voice to be made in.'
            self.edit(self.out / 'attempts.json', lambda d: d.__setitem__(name, d.get(name, 0) + 1), {})
            asked = self.stops

            def run():
                if asked != self.stops:
                    return
                it = next((i for i in self.cast_items([pid], True, force=name) if i.name == name), None)
                if not it:
                    return
                self.live.set(current=dict(name=name, text=it.text, attempt=it.attempt))
                a = self.voice().make(it.text, it.ref, it.seed, style=it.style, **self.recipe())
                base = self.out / name
                with self.clip_lock:
                    if self.stale(it):
                        return
                    E.write_wav(base.with_suffix('.wav'), a)
                    E.to_m4a(base.with_suffix('.wav'), base.with_suffix('.m4a'))
                    base.with_suffix('.sig').write_text(it.sig)
                    self.edit(self.out / 'flagged.json', lambda d: d.pop(name, None), {})
                self.touch()
                self.live.log(f'New take of {name}: {it.text}')
            self.quick.put(run)
            return ''
        if name.split('/')[0] not in E.VOICES or '..' in name:
            return 'No such line.'
        with self.jlock:
            if name in E.read_json(self.out / 'flagged.json', {}):
                E.review(self.out, dict(name=name), False)
            else:
                self.edit(self.out / 'attempts.json', lambda d: d.__setitem__(name, d.get(name, 0) + 1), {})
                for ext in ('.m4a', '.sig', '.wav'):
                    (self.out / (name + ext)).unlink(missing_ok=True)
        self.touch()
        self.live.log(f'{name} is made again with the next Make shared lines.')
        return ''

    def describe(self, c: dict) -> str:
        """A person's starting voice direction: written by hand in voices.json (sex, age, texture, manner; VoxCPM2
        does best with a short line). Someone new, not in the file yet, gets a plain one. Eric edits it in the People tab."""
        if c['id'] in DIRECTIONS:
            return DIRECTIONS[c['id']]
        if c.get('hint'):  # new, and not in the game yet
            return c['hint']
        rnd = random.Random(c['id'])
        who = {'m': 'man', 'f': 'woman'}.get(c.get('sex', 'either')) or rnd.choice(['man', 'woman'])
        return f'A {who} in {"his" if who == "man" else "her"} forties with a {rnd.choice(["warm", "dry", "nasal", "bright"])}, natural voice'

    def tries(self) -> dict[str, list[dict]]:
        """Per person: the voices to choose from, newest first. On disk, so they are still there tomorrow."""
        return E.load_json(self.out / 'cast' / 'tries.json', {})

    def edit_tries(self, fn):
        return self.edit(self.out / 'cast' / 'tries.json', fn, {})

    def ask_tries(self, pid: str, desc: str = '', like: str = '') -> None:
        """Queue three new voices for a person. They slip in between a running job's clips."""
        if desc and not self.actors().get(pid, {}).get('voice'):  # no voice yet: this is their direction from now on
            self.edit_actors(lambda d: d.setdefault(pid, {}).update(desc=desc))
        self.trying[pid] = self.trying.get(pid, 0) + 1

        asked, off = self.stops, self.called_off.get(pid, 0)

        def run():
            try:
                if asked == self.stops and off == self.called_off.get(pid, 0):
                    self.audition(pid, desc, like)
            finally:
                self.tried(pid)
        self.quick.put(run)

    def tried(self, pid: str) -> None:
        n = self.trying.get(pid, 0) - 1
        if n > 0:
            self.trying[pid] = n
        else:
            self.trying.pop(pid, None)

    def audition(self, pid: str, desc: str = '', like: str = '') -> None:
        """Three voices for one person, each saying the same words, for Eric to choose by ear. The model gives a new
        voice every time (its makers say to try 1 to 3 times), and each try is directed a little differently.
        like: a person whose loved voice to start from; then only the mood and speed can change, not who it sounds like."""
        c = self.char(pid)
        if not c.get('name'):
            return
        acts = self.actors()
        desc = desc or acts.get(pid, {}).get('desc') or self.describe(c)
        for _, extra in TAKES:  # a picked try carries its own wording: three more start from the plain direction again
            desc = desc.replace(f'. {extra}', '') if extra else desc
        ref = acts.get(like, {}).get('voice') if like else None
        ref = str(self.out / ref) if ref and (self.out / ref).exists() else None
        if like and not ref:
            self.live.log(f'{like} has no voice to start from. Making new voices instead.', 'warn')
        model, line, sex = self.voice(), audition_line(c), c.get('sex')
        d = self.out / 'cast' / pid / 'auditions'
        d.mkdir(parents=True, exist_ok=True)
        for i, (label, extra) in enumerate(TAKES):
            style = f'{desc.rstrip(". ")}. {extra}' if extra else desc
            for again in range(3):
                if self.stop_ev.is_set():
                    raise Stop()
                seed = random.randrange(2**31)
                self.live.set(state=f'trying voices for {c["name"]}', current=dict(name=pid, text=line, attempt=again))
                a = model.make(line, ref, seed, style=delivery(style) if ref else style, **self.recipe())
                if self.fake or is_kid(desc) or not off_sex(pitch(a), sex):  # a man for a woman is never offered if it can be helped
                    break
            f = f'cast/{pid}/auditions/{seed}.wav'
            E.write_wav(self.out / f, a)
            new = dict(file=f, label=label, desc=style, seed=seed, like=like if ref else '', when=time.strftime('%Y-%m-%d %H:%M'))
            self.edit_tries(lambda t, n=new, k=i: t.update({pid: (t.get(pid, [])[:k] + [n] + t.get(pid, [])[k:])[:9]}))
            self.live.log(f'{c["name"]}: try {i + 1} of {len(TAKES)} ready ({label.lower()}).')
        self.live.set(state=f'{c["name"]}: pick a voice in the People tab', current=None)

    def sample_picked(self) -> None:
        """The voices Eric just picked: 3 lines and a scream each, so he can review them like the others."""
        ids = list(self.picked)
        self.picked -= set(ids)
        if not ids:  # redone again before this began (no ids would mean everyone)
            return
        self.run_cast(ids, True, None, sample=3)

    def put(self, src: Path, dst: Path) -> None:
        """Copy so a half-copied file is never seen (a voice clip is read by the next line made)."""
        dst.parent.mkdir(parents=True, exist_ok=True)
        tmp = dst.with_name(dst.stem + '.part' + dst.suffix)
        shutil.copyfile(src, tmp)
        tmp.replace(dst)

    def move_all(self, pairs: list[tuple[Path, Path]]) -> None:
        """Move files, all or none. Windows refuses to move a file that is being read or written, so each gets a few tries."""
        done = []

        def move(a: Path, b: Path) -> None:
            b.parent.mkdir(parents=True, exist_ok=True)
            for wait in (0.05, 0.2, 0.5, 1, None):
                try:
                    a.replace(b)
                    return
                except FileNotFoundError:  # a half-written file that got its real name meanwhile
                    return
                except PermissionError:
                    if wait is None:
                        raise
                    time.sleep(wait)
        try:
            for a, b in pairs:
                move(a, b)
                done.append((a, b))
        except OSError:
            for a, b in reversed(done):
                with contextlib.suppress(OSError):
                    move(b, a)
            raise

    def drop_clips(self, pid: str) -> dict:
        """A person's voice and everything made in it goes to the trash folder, so Undo can bring it back. The tries stay.
        Call with clip_lock held. Returns what went where."""
        root, trash = self.out / 'cast' / pid, self.out / 'trash'
        bin_ = trash / f'{time.time_ns()}-{slug(pid)}'
        self.move_all([(f, bin_ / f.relative_to(root)) for f in (list(root.rglob('*')) if root.exists() else [])
                       if f.is_file() and 'auditions' not in f.relative_to(root).parts and not f.name.endswith('.new.wav')])
        prefix = f'cast/{pid}/'  # gone, so not "needs a listen" any more either
        flags = self.edit(self.out / 'flagged.json', lambda d: {k: d.pop(k) for k in [k for k in d if k.startswith(prefix)]}, {})
        for old in sorted(trash.iterdir())[:-60] if trash.exists() else []:  # the newest 60 are kept
            shutil.rmtree(old, ignore_errors=True)
        return dict(bin=bin_, flags=flags)

    def bring_clips(self, pid: str, gone: dict | None) -> None:
        """The other way round. Call with clip_lock held."""
        if not gone:
            return
        self.move_all([(f, self.out / 'cast' / pid / f.relative_to(gone['bin'])) for f in list(gone['bin'].rglob('*')) if f.is_file()])
        if gone['flags']:
            self.edit(self.out / 'flagged.json', lambda d: d.update(gone['flags']), {})

    # ------------------------------------------------------------------ Undo for Love, Redo and picking a voice
    def remember(self, pid: str, what: str) -> dict:
        import copy
        return dict(id=pid, what=what, actor=copy.deepcopy(self.actors().get(pid)), tries=self.tries().get(pid, []), gone=None)

    def did(self, u: dict) -> None:
        self.undos.append(u)
        del self.undos[:-30]

    def undo(self) -> dict:
        """Take back the last Love, Redo or pick: the voice, its clips, the verdict, the note and the tries as they were."""
        if not self.undos:
            return dict(ok=False, error='Nothing to undo.')
        u = self.undos[-1]  # taken off the list once it worked, so a failed Undo can be tried again
        pid, was = u['id'], u['actor']

        def back(acts):
            if was is None:
                acts.pop(pid, None)
            else:
                acts[pid] = was

        if u['what'] == 'love' or u.get('same'):  # nothing was dropped; lines made since stay
            self.edit_actors(back)
        else:
            self.called_off[pid] = self.called_off.get(pid, 0) + 1
            root = self.out / 'cast' / pid
            with self.clip_lock:
                self.vgen[pid] = self.vgen.get(pid, 0) + 1
                now_ = self.drop_clips(pid)
                try:
                    self.bring_clips(pid, u['gone'])
                    self.edit_actors(back)
                except Exception:
                    self.bring_clips(pid, now_)
                    raise
            old = {t['file'] for t in u['tries']}
            self.edit_tries(lambda t: t.update({pid: [x for x in t.get(pid, []) if x['file'] not in old] + u['tries']}))
            self.picked.discard(pid)
            if was and was.get('voice') and not was.get('verdict') and (was.get('history') or [{}])[-1].get('verdict') == 'pick':
                self.picked.add(pid)  # its samples may not all have been made yet
        self.undos.remove(u)
        self.hear_voices()
        self.touch()
        self.review(save=True)
        self.live.log(f'Undone: {u["what"]} for {pid}.')
        return dict(ok=True, error='', id=pid, what=u['what'])

    def pick_voice(self, pid: str, file: str, desc: str, sex: str, by_hand: bool = False) -> str:
        src = (self.out / file).resolve()
        if not src.is_relative_to(self.out.resolve()) or not src.exists():
            return 'That take is gone.'
        dst = self.out / 'cast' / pid / 'voice.wav'
        seed = int(re.sub(r'\D', '', Path(file).stem) or 0) if 'auditions' in file else None
        tr = next((t for t in self.tries().get(pid, []) if t['file'] == file), None)
        u = self.remember(pid, 'pick')
        if tr:  # chosen by ear from the tries: what made that one goes on record
            desc, sex = tr['desc'], self.char(pid).get('sex') or sex

        def upd(acts):
            keep = {k: v for k, v in acts.get(pid, {}).items() if k in ('redo', 'history', 'note')}
            acts[pid] = dict(keep, voice=str(dst.relative_to(self.out)).replace('\\', '/'), desc=desc,
                             sex=sex if sex in ('m', 'f') else 'm', picked=time.strftime('%Y-%m-%d %H:%M'), seed=seed)
            if tr:
                acts[pid].setdefault('history', []).append(dict(
                    when=time.strftime('%Y-%m-%d %H:%M'), verdict='pick', desc=desc, seed=seed,
                    note=tr['label'] + (f', starting from {tr["like"]}' if tr.get('like') else '')))

        with self.clip_lock:
            old = dst.read_bytes() if dst.exists() else b''
            if old and old == src.read_bytes():  # the same voice again: its lines stay, and stay on Undo
                u['same'] = True
                self.edit_actors(upd)
            else:  # a new voice: the old takes no longer match, clips in the queue are dropped
                self.vgen[pid] = self.vgen.get(pid, 0) + 1
                u['gone'] = self.drop_clips(pid)
                try:
                    self.put(src, dst)
                    self.edit_actors(upd)
                except Exception:
                    self.bring_clips(pid, u['gone'])
                    raise
        if (tr or by_hand) and not (u.get('same') and (u['actor'] or {}).get('desc') == desc):  # a double click is one pick
            self.did(u)
        self.hear_voices()
        self.touch()
        self.live.log(f'Voice picked for {pid}. Its lines will be made in this voice.')
        if tr:
            self.picked.add(pid)
            self.review(save=True)
        return ''

    def use_file(self, pid: str, path: str, sex: str) -> str:
        p = Path(path.strip().strip('"'))
        if not p.is_file():
            return f'No file at {p}'
        ff = shutil.which('ffmpeg')
        if not ff:
            return 'ffmpeg is missing. Install it: winget install --id Gyan.FFmpeg -e'
        dst = self.out / 'cast' / pid / 'auditions' / ('file-' + slug(p.stem) + '.wav')
        dst.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run([ff, '-loglevel', 'error', '-y', '-i', str(p), '-ac', '1', '-ar', str(SR), '-t', '20', str(dst)],
                       check=True, creationflags=E.NO_WINDOW)
        return self.pick_voice(pid, str(dst.relative_to(self.out)), f'from {p.name}', sex, by_hand=True)

    def cast_items(self, ids: list[str] | None, reactions: bool, sample: int = 0, force: str = '') -> list[Item]:
        """Clips still to make for people with a voice. sample=N: only their N most-heard lines and a scream.
        force: a clip to list even though it is made (a new take of it was asked for)."""
        gens = dict(self.vgen)  # before the actors are read: a Redo bumps this after it edits them
        acts = self.actors()
        have = self.cast_files()
        items = []
        done_elsewhere = set(E.read_json(REPO / 'rent-skip.json', []))
        attempts = E.read_json(self.out / 'attempts.json', {})  # a redone line gets a new take, not the same one again
        for c in self.cast_data().get('characters', []):
            pid = c['id']
            if (ids and pid not in ids) or not acts.get(pid, {}).get('voice') or pid in NOT_CAST:
                continue
            ref = self.out / acts[pid]['voice']
            if not ref.exists():
                continue
            rh, gen = self.refhash(ref), gens.get(pid, 0)
            own = sorted(c.get('lines', []), key=lambda l: -int(l.get('n') or 0))
            for l in own[:sample] if sample else own:
                if not l.get('t') or '{' in l['t']:
                    continue
                name = f'cast/{pid}/{l["k"]}'
                how = l.get('how') or ''
                sig = E.styled(sha(f'{E.SETTINGS}|{rh}|{l["t"]}'.encode()), how)
                if name != force and (name in done_elsewhere or (name in have and E.same(read_text(self.out / (name + '.sig')), sig))):
                    continue
                items.append(Item(name, l['t'], str(ref), pid + '/' + l['k'], sig, attempts.get(name, 0), n=int(l.get('n') or 0), style=how, gen=gen))
            if reactions:
                for r in (['scream'] if sample else REACTIONS):
                    name = f'cast/{pid}/reaction/{r}'
                    if name != force and (name in done_elsewhere or name in have):
                        continue
                    p = PRESETS[r]
                    style = p['style'].replace('him', 'them')
                    items.append(Item(name, p['text'], str(ref), pid + '/' + r, sha(f'{rh}|{r}'.encode()), attempts.get(name, 0), style=style,
                                      n=10**6, gen=gen))
        if not sample:  # a sample goes person by person, so each one is ready to review as soon as possible
            items.sort(key=lambda i: -i.n)
        return items

    def run_cast(self, ids, reactions: bool, limit: int | None, sample: int = 0) -> None:
        items = self.cast_items(ids, reactions, sample)
        if limit:
            items = items[:limit]
        if not items:
            self.live.log('Nothing to make: everyone picked has all their lines. Pick voices first in Cast.')
            self.live.set(state='nothing to make')
            return
        self.live.log(f'Making {len(items)} clips for {len({i.name.split("/")[1] for i in items})} people, most-heard first.')
        self.make_all(items, 'making people\'s own voices')

    def batch_items(self, live=None) -> list[Item]:
        """What is still to record of the new calls, call by call: each person in the voice they have. The officer, the
        radio units and what any suspect or bystander can say have no person of their own: those are made in the role's voice."""
        lines = E.next_batch().get('lines', [])
        at = {(l['who'], l['k']): i for i, l in reversed(list(enumerate(lines)))}
        ids = [p['id'] for p in self.people() if p['voice'] and not p['wrong'] and any(l['who'] == p['id'] for l in lines)]
        items = [(at[k], i) for i in (self.cast_items(ids, False) if ids else []) if (k := tuple(i.name.split('/', 2)[1:])) in at]
        own = self.cast_rows()
        role = {l['k']: at[l['who'], l['k']] for l in reversed(lines) if l['who'] not in own}
        if role:
            items += [(role[i.name], i) for i in self.plan_make(sorted({k.split('/')[0] for k in role}), live) if i.name in role]
        return [i for _, i in sorted(items, key=lambda x: x[0])]

    def batch_now(self) -> dict | None:
        """The new calls as the page shows them: how many lines, how many are left, and who has no fitting voice yet."""
        b = E.next_batch()
        if not b.get('lines'):
            return None
        have, folk = self.cast_files(), {p['id']: p for p in self.people()}
        flagged, game = E.read_json(self.out / 'flagged.json', {}), self.game_clips()
        if self.batch is None:
            self.batch = set(E.earlier_takes([E.VOX / 'GameBatch']))
        mine = lambda k: ((self.out / f'{k}.m4a').exists() or k in flagged or game.get(k) in ('vox', 'own')  # as E.plan counts it
                          or k in self.batch or k.split('/')[1] in self.batch)
        own = self.cast_rows()
        todo = lambda l: not mine(l['k']) if l['who'] not in own else f'cast/{l["who"]}/{l["k"]}' not in have
        left = [l for l in b['lines'] if todo(l)]
        need = [p for i in dict.fromkeys(l['who'] for l in left) if (p := folk.get(i)) and (not p['voice'] or p['wrong'])]
        ids = {p['id'] for p in need}
        return dict(calls=b['calls'], total=len(b['lines']), left=len(left), ready=sum(l['who'] not in ids for l in left),
                    need=[dict(id=p['id'], name=p['name'], tries=bool(p['tries'] or p['trying'])) for p in need])

    # ------------------------------------------------------------------ by itself overnight
    def keep_going(self, on: bool) -> None:
        """Carry on without anybody there: when a job ends, look for new lists every few minutes and record them."""
        if on != bool(self.night):
            self.live.log('Carrying on by itself: new lists are recorded as they come in, and people without a voice get one chosen for them.'
                          if on else 'No longer carrying on by itself.')
        self.night, self.looked = time.time() + NIGHT_HOURS * 3600 if on else 0.0, 0.0
        self.asked = {}
        self.live.set(night=on)

    def awake(self, on: bool) -> None:
        """Keep the PC from going to sleep, or let it again. No setting of his is touched: it ends with the app."""
        if os.name == 'nt':
            with contextlib.suppress(Exception):
                import ctypes
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000001 if on else 0x80000000)

    def new_lists(self) -> None:
        """Take the lists from the game branch again if it moved. Everything worked out from them goes with the old ones."""
        now_ = E.news()
        if not now_ or now_ == self.list_seen:
            return
        with self.dlock:
            E.reread()
            self.cast_cache = self.rows = self.heard = None
            self.left = 0
            self.cast_data()
        self.list_seen, self.game_cache = now_, None
        self.touch()

    def ask_once(self, what: str) -> None:
        self.asked[what] = self.asked.get(what, 0) + 1

    def carry_on(self) -> None:
        self.looked, stops = time.time(), self.stops
        if time.time() > self.night:
            self.live.log(f'Nothing new for {NIGHT_HOURS} hours.')
            self.keep_going(False)
            self.awake(False)
            return
        self.awake(True)
        self.new_lists()
        b = self.batch_now()
        if not b:
            return
        todo = [f'{i.name} {i.sig}' for i in self.batch_items(Quiet())] + [f'voice {p["id"]}' for p in b['need']]
        if any(self.asked.get(t, 0) < 2 for t in todo):  # a clip that failed is tried once more, not all night
            if self.night:  # Stop may have been pressed meanwhile
                self.night = time.time() + NIGHT_HOURS * 3600
                if self.stops != stops:
                    self.night = 0.0
                    return
                self.start('recording the new calls', self.run_batch)

    def choose_voices(self) -> None:
        """Nobody is there to pick: whoever in the new calls has no voice, or one of the wrong sex, gets the best of three.
        The other two stay in the tries, so Eric can still take another one."""
        checker = E.Checker(self.live, self.ear)
        for p in self.batch_now()['need']:
            self.checkpoint()
            if not self.night:
                return
            if self.asked.get(f'voice {p["id"]}', 0) > 1:
                continue
            self.ask_once(f'voice {p["id"]}')
            try:
                self.choose_voice(p['id'], checker)
            except Stop:
                raise
            except Exception as e:  # one person must not keep the others from being recorded
                self.live.log(f'No voice chosen for {p["name"]}: {type(e).__name__}: {str(e)[:200]}', 'error')

    def choose_voice(self, pid: str, checker) -> None:
        import soundfile as sf
        gen, was = self.vgen.get(pid, 0), self.actors().get(pid, {})
        q = next(x for x in self.people() if x['id'] == pid)
        if q['trying'] or q['voice'] and not q['wrong']:  # being made, or he picked meanwhile
            return
        fresh = lambda: [t for t in self.tries().get(pid, []) if (self.out / t['file']).exists()]
        if not fresh():
            self.audition(pid, self.right_sex_words(q) if q['wrong'] else '')
        line, best = audition_line(self.char(pid)), None
        for t in fresh():
            a = sf.read(str(self.out / t['file']), dtype='float32')[0]
            faults, hz = len(checker.check(a, line)), 0 if self.fake or is_kid(t['desc']) else pitch(a)
            off = off_sex(hz, q['sex'])
            bad = (faults > 1, off, (hz if q['sex'] == 'm' else -hz) if off else 0, faults)
            if best is None or bad < best[0]:  # as written comes first, so it wins a tie
                best = (bad, t)
        # Garbled words are refused. Pitch only ranks: two thirds of the men in the game, the officer too, sit above
        # off_sex's line, so refusing on it left men with no voice and their lines unrecorded.
        if not best or best[0][0]:
            self.live.log(f'{q["name"]}: none of the tries is good enough to choose without you. Pick one in the People tab.', 'warn')
            return
        now_ = self.actors().get(pid, {})
        if self.vgen.get(pid, 0) != gen or [now_.get(k) for k in ('picked', 'seed', 'redo')] != [was.get(k) for k in ('picked', 'seed', 'redo')]:
            return  # Eric picked, or asked for a redo, while these were made: his word goes
        if err := self.pick_voice(pid, best[1]['file'], best[1]['desc'], q['sex']):
            self.live.log(f'{q["name"]}: {err}', 'warn')
            return
        self.edit_actors(lambda d: d[pid].update(chosen=True))
        doubt = f' It is {"high for a man" if q["sex"] == "m" else "low for a woman"}, so give it a listen.' if best[0][1] else ''
        self.live.log(f'CHOSEN FOR YOU: {q["name"]} ({best[1]["label"].lower()}). Change it in the People tab any time.{doubt}')

    def run_batch(self) -> None:
        """Record the new calls. Whoever has no voice yet, or one of the wrong sex, gets three to pick from; their lines wait."""
        self.new_lists()
        self.hear_voices()
        if not self.batch_now():
            return
        if self.night:
            self.choose_voices()
        for p in self.batch_now()['need']:
            if not p['tries'] and not self.night:
                q = next(x for x in self.people() if x['id'] == p['id'])
                self.live.log(f'{p["name"]} needs a voice: three to pick from are on the way in the People tab. Then press Record new calls again.')
                self.ask_tries(p['id'], self.right_sex_words(q) if q['wrong'] else '')
        items = self.batch_items()
        if not items:
            self.live.log('New calls: nothing to record until a voice is picked.')
            return
        if self.night:  # what failed before goes last, so it never stands in front of the rest
            items.sort(key=lambda i: self.asked.get(f'{i.name} {i.sig}', 0))
            items = [i for i in items if self.asked.get(f'{i.name} {i.sig}', 0) < 2]
            if not items:
                return
        self.live.log(f'Recording {len(items)} lines of the new calls, call by call.')
        self.make_all(items, 'recording the new calls')

    def hear_voices(self) -> None:
        """Measure each voice clip's pitch (once per clip), to catch a man's body with a woman's voice."""
        if self.fake:  # a beep has no sex
            return
        import soundfile as sf
        for pid, a in self.actors().items():
            f = self.out / (a.get('voice') or f'cast/{pid}/voice.wav')
            with contextlib.suppress(Exception):
                stt = f.stat()
                key = (stt.st_mtime_ns, stt.st_size)
                if self.pitches.get(pid, (0, 0))[0] != key:
                    self.pitches[pid] = (key, pitch(sf.read(str(f), dtype='float32')[0]))

    def right_sex_words(self, p: dict) -> str:
        """The direction for a person whose voice is the wrong sex: their own written one, with his note on top."""
        return redo_prompt(self.describe(self.char(p['id'])), p['note'])

    def fix_wrong(self) -> int:
        """Three voices to pick from for everyone whose voice is a man's on a woman's body or the other way round. The
        voice they have stays until he picks, so a loved one is never lost."""
        self.hear_voices()  # a voice that fits after all is left alone
        todo = [p for p in self.people() if p['wrong'] and not p['tries'] and not p['trying']]
        for p in todo:
            self.ask_tries(p['id'], self.right_sex_words(p))
        return len(todo)

    def fix_sexes(self) -> None:
        """The same, inside Sample everyone."""
        self.hear_voices()
        for p in self.people():
            if not p['wrong']:
                continue
            self.checkpoint()  # this can make tries asked for meanwhile, and he may have picked: look again
            a = self.actors().get(p['id'], {})
            if self.tries().get(p['id']) or p['id'] in self.trying or not a.get('voice') or a.get('sex') == p['sex']:
                continue
            self.live.log(f'{p["name"]} ({p["id"]}) is a {dict(m="man", f="woman")[p["sex"]]} in the game but does not sound like one: 3 voices to pick from.')
            self.trying[p['id']] = 1
            try:
                self.audition(p['id'], self.right_sex_words(p))
            finally:
                self.tried(p['id'])

    def fix_prompts(self) -> None:
        """Before Dec 21 a prompt was a guessed age and texture, the person's whole bio, and Eric's note pasted in
        front as typed. Nobody waiting for a new voice keeps one: theirs is written again from their own direction
        and what every note of his means."""
        for pid, a in self.actors().items():
            c = self.char(pid)
            if a.get('voice') or not c.get('name') or f'{c["name"]}:' not in (a.get('desc') or ''):  # not the old kind
                continue
            notes = [h.get('note') or '' for h in a.get('history', []) if h.get('verdict') == 'redo' and 'the voice was not' not in (h.get('note') or '')]
            desc = self.describe(c)
            for n in dict.fromkeys([*notes, a.get('note') or '']):
                desc = redo_prompt(desc, n)
            self.edit_actors(lambda d, i=pid, t=desc: d[i].update(desc=t))
            self.live.log(f'{c["name"]}: {"your note " + repr(a["note"]) + " became" if a.get("note") else "new voice direction"}: {desc}')

    def auto_cast(self, ids: list[str] | None) -> None:
        """Give everyone without a voice one: design a voice from their bio and keep the first good take."""
        # A redo gets three voices to choose from, not another single guess. Tries still waiting for him are left alone.
        acts = self.actors()
        todo = [p for p in self.people() if not p['voice'] and not p['tries'] and not p['trying'] and (not ids or p['id'] in ids)]
        redo = [p for p in todo if acts.get(p['id'], {}).get('redo')]
        todo = [p for p in todo if p not in redo]
        if redo:
            self.live.log(f'Making 3 voices to choose from for {len(redo)} people waiting for a redo.')
        for k, p in enumerate(redo):
            self.checkpoint()
            if self.actors().get(p['id'], {}).get('voice') or p['id'] in self.trying or self.tries().get(p['id']):
                continue
            self.live.set(total=len(redo), done=k)
            self.trying[p['id']] = 1
            try:
                self.audition(p['id'])
            finally:
                self.tried(p['id'])
        if not todo:
            return
        self.live.log(f'Auto-cast: designing a voice for {len(todo)} people (about 10-20 s each). '
                      'Listen afterwards and redo any you dislike.')
        model = self.voice()
        checker = E.Checker(self.live, None)
        for k, p in enumerate(todo):
            self.checkpoint()
            acts = self.actors()  # fresh each time: a Redo note may have arrived while the last one was made
            if acts.get(p['id'], {}).get('voice') or p['id'] in self.trying or self.tries().get(p['id']):  # Eric is choosing this one himself
                continue
            kid = is_kid(acts.get(p['id'], {}).get('desc') or p['desc'])
            line = audition_line(self.char(p['id']))
            self.live.set(state='auto-cast', current=dict(name=p['id'], text=line, attempt=0), total=len(todo), done=k)
            best = None
            for tries in range(3):
                seed = zlib.crc32((p['id'] + str(tries) + 'r' * acts.get(p['id'], {}).get('redo', 0)).encode())
                a = model.make(line, None, seed, style=acts.get(p['id'], {}).get('desc') or p['desc'], **self.recipe())
                bad = len(checker.check(a, line)) + (0 if self.fake or kid else 2 * off_sex(pitch(a), p['sex']))  # a wrong-sex voice is the worst fault
                if best is None or bad < best[0]:
                    best = (bad, seed, a)
                if not bad:
                    break
            bad, seed, a = best
            if self.actors().get(p['id'], {}).get('voice') or p['id'] in self.trying:
                continue
            if not self.fake and not kid and off_sex(pitch(a), p['sex']):
                self.live.log(f'{p["name"]}: three tries and it may still sound like the other sex. Give it a listen.', 'warn')
            d = self.out / 'cast' / p['id'] / 'auditions'
            d.mkdir(parents=True, exist_ok=True)
            E.write_wav(d / f'{seed}.wav', a)
            desc = acts.get(p['id'], {}).get('desc') or p['desc']
            vs = p['sex'] if p['sex'] in ('m', 'f') else ('f' if ' woman ' in desc else 'm')  # the game's body decides
            self.pick_voice(p['id'], f'cast/{p["id"]}/auditions/{seed}.wav', desc, vs)
            self.live.log(f'{k + 1}/{len(todo)} {p["name"]} ({p["id"]}): voice designed.')
        self.live.set(state='auto-cast done', current=None, done=len(todo))

    def sample_everyone(self, n: int) -> None:
        """Casting session: a voice for everyone without one, then N of their most-heard lines and a scream."""
        self.fix_sexes()
        self.fix_prompts()
        self.auto_cast(None)
        self.hear_voices()
        ids = [p['id'] for p in self.people() if p['voice'] and not p.get('verdict') and not p['wrong']]
        if not ids:  # no ids would mean everyone
            return
        self.live.log(f'Sample: {n} lines and a scream for {len(ids)} people. Review them in the People tab.')
        self.run_cast(ids, True, None, sample=n)

    def verdict(self, pid: str, v: str, note: str = '', why: str = '') -> None:
        """Eric's Love / Redo, with his words. Every pick is kept in the person's history and written to
        review.json, which Send puts in the repo so Claude can read what he meant and write a better voice prompt."""
        note = (note or '').strip()

        def upd(acts):
            a = acts.setdefault(pid, {})
            a.setdefault('history', []).append(dict(when=time.strftime('%Y-%m-%d %H:%M'), verdict=v or 'clear',
                                                    note=why or note, desc=a.get('desc'), seed=a.get('seed')))
            a['note'] = note
            if v == 'redo':  # a new voice next time: forget this one and its takes
                if note:  # his words go straight into the voice description for the next try
                    a['desc'] = redo_prompt(a.get('desc') or self.describe(self.char(pid)), note)
                a.update(redo=a.get('redo', 0) + 1, voice=None, verdict=None)
            else:
                a['verdict'] = v or None

        u = self.remember(pid, v or 'clear')
        with self.clip_lock:  # clips for this person that are being saved right now land first, then go with the rest
            if v == 'redo':  # files first: if one is in use, nothing has changed yet
                self.vgen[pid] = self.vgen.get(pid, 0) + 1  # clips still waiting in a running job are dropped
                u['gone'] = self.drop_clips(pid)
            self.edit_actors(upd)
        if v in ('love', 'redo'):
            self.did(u)
        if v == 'redo':
            self.edit_tries(lambda t: t.pop(pid, None))  # he has moved on from those
            self.picked.discard(pid)
            self.live.log(f'{pid}: voice dropped.' + (f' Your note "{note}" goes into the next tries.' if note else ''))
        self.touch()
        self.review(save=True)

    def review(self, save: bool = False) -> dict:
        """Everything Eric said about each voice, for Claude: the prompt used, his verdict and notes, past tries."""
        acts = self.actors()
        rows = []
        for pid, a in sorted(acts.items()):
            if not a.get('history'):
                continue
            c = self.char(pid)
            rows.append(dict(id=pid, name=c.get('name', pid), group=c.get('group'), bio=c.get('bio'),
                             verdict=a.get('verdict') or ('redo pending' if not a.get('voice') else None),
                             note=a.get('note'), prompt=a.get('desc'), sex=a.get('sex'), redos=a.get('redo', 0),
                             history=a['history']))
        doc = dict(updated=time.strftime('%Y-%m-%d %H:%M'), model='VoxCPM2 voice design (style words before the line)',
                   loved=sum(r['verdict'] == 'love' for r in rows), people=rows)
        if save:
            with self.jlock:
                E.write_json(self.out / 'cast' / 'review.json', doc)
        return doc

    def install_cast(self) -> tuple[int, int, list[str]]:
        """Copy every person's finished takes into the game and bind their slot. A line a person has no take
        of yet keeps playing in the shared voice; Eric's own screams play where a person has no scream yet."""
        acts = self.actors()
        flagged = E.read_json(self.out / 'flagged.json', {})
        lengths = E.read_json(self.out / 'lengths.json', {})
        target = REPO / 'content/voices/cast.json'
        cast = E.read_json(target, {'slots': {}, 'seconds': {}})
        cast.setdefault('sexes', {})
        public = REPO / 'packages/client/public/voice/cast'
        people = files = 0
        skipped = []
        wrong = {p['id'] for p in self.people() if p['wrong']}
        try:
            used = self.in_the_game()[0]
        except (RuntimeError, OSError):  # no fresh list: drop nothing
            used = None
        first = lambda rel: re.sub(r'-t\d+$', '', rel)  # "no-62366f-t2" is another take of "no-62366f" (takes.py)
        alive = lambda rel: used is None or rel.startswith('reaction/') or first(rel) in used
        for key in [k for k in cast['seconds'] if not alive(k.split('/', 1)[1])]:  # lines rewritten since the last Send
            del cast['seconds'][key]
            (public / (key + '.m4a')).unlink(missing_ok=True)
        for c in self.cast_data().get('characters', []):
            pid, slot = c['id'], game_slot(c)
            if pid in wrong:  # a man's voice never goes on a woman's body, or the other way round
                skipped.append(pid)
                continue
            if not acts.get(pid, {}).get('voice') or pid in NOT_CAST or not slot:
                continue
            root = self.out / 'cast' / pid
            got = 0
            for m4a in root.rglob('*.m4a'):
                rel = m4a.relative_to(root).with_suffix('').as_posix()  # "<role>/<key>" or "reaction/<cue>"
                if 'auditions' in rel or f'cast/{pid}/{rel}' in flagged or not alive(rel):
                    continue
                key = f'{pid}/{rel}'
                dst = public / (key + '.m4a')
                dst.parent.mkdir(parents=True, exist_ok=True)
                if not dst.exists() or dst.stat().st_size != m4a.stat().st_size or dst.read_bytes() != m4a.read_bytes():
                    self.put(m4a, dst)
                    files += 1
                cast['seconds'][key] = self.length(m4a, lengths)
                got += 1
            if got:
                cast['slots'][slot] = pid
                cast['sexes'][pid] = c['sex'] if c.get('sex') in ('m', 'f') else acts[pid].get('sex', 'm')
                people += 1
            else:
                skipped.append(pid)
        cast['slots'] = dict(sorted(cast['slots'].items()))
        cast['seconds'] = dict(sorted(cast['seconds'].items()))
        cast['sexes'] = dict(sorted(cast['sexes'].items()))
        tmp = target.with_name('cast.json.part')  # the game reads this file: never leave it half written
        tmp.write_text(json.dumps(cast, indent=2) + '\n', encoding='utf8')
        tmp.replace(target)
        self.game_cache = self.clips_now = None
        return people, files, skipped

    # ------------------------------------------------------------------ Lab
    def lab_make(self, ref: str | None, text: str, style: str, takes: int, steps: int, cfg: float, kind: str) -> None:
        model = self.voice()
        d = self.out / 'lab'
        for i in range(takes):
            if self.stop_ev.is_set():
                raise Stop()
            seed = random.randrange(2**31)
            self.live.set(current=dict(name='lab', text=text, attempt=i), state=f'Lab: take {i + 1} of {takes}')
            t = time.perf_counter()
            a = model.make(text, self.ref_path(ref), seed, style=style, steps=steps, cfg=cfg)
            gen = time.perf_counter() - t
            f = d / f'{slug(kind or text)}-{seed}.wav'
            E.write_wav(f, a)
            self.lab.insert(0, dict(id=f.stem, kind=kind or 'line', file=f'lab/{f.name}', text=text, style=style,
                                    seed=seed, steps=steps, cfg=cfg, ref=ref or 'designed', secs=round(len(a) / SR, 1),
                                    gen=round(gen, 1)))
            del self.lab[200:]
            self.save_lab()
            self.live.log(f'Lab take {i + 1}/{takes}: {round(len(a) / SR, 1)} s of audio in {gen:.1f} s.')
        if not self.task:
            self.live.set(state='ready', current=None)

    def save_lab(self) -> None:
        with self.jlock:
            E.write_json(self.out / 'lab' / 'takes.json', self.lab)

    def ref_path(self, ref: str | None):
        if not ref or ref == 'designed':
            return None
        if ref in E.VOICES:
            return ref
        if ref.startswith('person:'):
            a = self.actors().get(ref[7:])
            return str(self.out / a['voice']) if a else None
        p = self.out / 'voices' / f'{ref}.wav'
        return str(p) if p.exists() else None

    def voice_choices(self) -> list[dict]:
        ch = [dict(id=v, label=f'Game voice: {v}') for v in E.VOICES]
        for p in sorted((self.out / 'voices').glob('*.wav')):
            ch.append(dict(id=p.stem, label=f'Saved voice: {p.stem}'))
        names = {c['id']: c.get('name') for c in self.cast_data().get('characters', [])}
        for pid in sorted(self.actors()):
            ch.append(dict(id='person:' + pid, label=f'Person: {names.get(pid, pid)}'))
        ch.append(dict(id='designed', label='No voice clip: design one from the style words'))
        return ch

    def keep(self, file: str, as_name: str, person: str, cue: str) -> str:
        src = (self.out / file).resolve()
        if not src.is_relative_to(self.out.resolve()) or not src.exists():
            return 'That take is gone.'
        if person and cue in REACTIONS:  # a person's own yelp / gasp / scream for the game
            dst = self.out / 'cast' / person / 'reaction' / f'{cue}.wav'
            self.put(src, dst)
            E.to_m4a(dst, dst.with_suffix('.m4a'))
            self.live.log(f'Kept as {person}\'s {cue}. "Send" puts it in the game.')
        elif as_name:  # a new reusable voice
            self.put(src, self.out / 'voices' / f'{slug(as_name)}.wav')
            self.live.log(f'Saved voice "{slug(as_name)}": it is in every voice list now.')
        else:
            self.put(src, self.out / 'keepers' / src.name)
            self.live.log(f'Kept {self.out / "keepers" / src.name}')
        for t in self.lab:
            if t['file'] == file:
                t['kept'] = f'their {cue}' if person else slug(as_name) if as_name else 'kept'
                self.save_lab()
        self.touch()
        return ''

    # ------------------------------------------------------------------ Speed test
    def speed_test(self, modes: list[str], per_voice: int) -> None:
        per_voice = max(1, per_voice)
        lines = E.game_lines(self.settings['voices'], self.live)
        pick = []
        for v in self.settings['voices']:
            mine = sorted((l for l in lines if l['voice'] == v), key=lambda l: len(l['text']))
            if mine:
                step = max(1, len(mine) // per_voice)
                pick += mine[::step][:per_voice]
        order = {'Standard': ('bf16', False), 'Turbo': ('fp16', False), 'Turbo + graphs': ('fp16', True),
                 'Standard + graphs': ('bf16', True)}
        modes = sorted((m for m in modes if m in order), key=lambda m: (order[m][0] == 'fp16', order[m][1]))
        if not pick or not modes:
            self.live.log('Speed test: nothing to test (no lines, or no mode ticked).', 'warn')
            return
        res = {}
        gold = self.out / 'speedtest'
        shutil.rmtree(gold, ignore_errors=True)
        for m in modes:
            model = self.voice(*order[m])
            model.power = 100  # it measures the card, so it runs at full power
            warm = pick[0]
            self.live.log(f'Speed test: {m}. One warm-up line first (not timed).')
            model.make(warm['text'], warm['voice'], 1)
            gen = audio = 0.0
            for i, l in enumerate(pick):
                self.checkpoint()
                self.live.set(state=f'speed test: {m}', current=dict(name=f'{l["voice"]}/{l["key"]}', text=l['text'],
                                                                       attempt=m), total=len(pick), done=i)
                seed = (zlib.crc32(l['key'].encode())) % 2**32
                t = time.perf_counter()
                a = model.make(l['text'], l['voice'], seed)
                dt = time.perf_counter() - t
                gen += dt
                audio += len(a) / SR
                E.write_wav(gold / slug(m) / l['voice'] / f'{l["key"]}.wav', a)
                self.live.log(f'  {m}: {dt:.1f} s for {len(a) / SR:.1f} s of speech  ({l["text"][:50]})')
            res[m] = dict(secs_per_line=round(gen / len(pick), 2), realtime=round(audio / gen, 2) if gen else 0,
                          mode=self.model.mode if self.model else m, gpu_mem=self.model.gpu_note() if self.model else '')
        base = res.get('Standard', next(iter(res.values()), {})).get('secs_per_line') or 1
        for m in res:
            res[m]['speedup'] = round(base / res[m]['secs_per_line'], 2) if res[m]['secs_per_line'] else 0
        pairs = []
        for l in pick:
            p = f'{l["voice"]}/{l["key"]}.wav'
            for m in res:
                if m != 'Standard' and (gold / 'standard' / p).exists() and (gold / slug(m) / p).exists():
                    pairs.append(dict(text=l['text'], a=f'speedtest/standard/{p}', b=f'speedtest/{slug(m)}/{p}', mode=m))
        E.write_json(gold / 'result.json', dict(lines=len(pick), results=res, pairs=pairs, when=time.strftime('%Y-%m-%d %H:%M')))
        for m, r in res.items():
            self.live.log(f'{m}: {r["secs_per_line"]} s a line, {r["realtime"]}x real time, {r["speedup"]}x vs Standard.')
        self.live.log('Now do the blind listen in the Speed tab before switching modes.')
        self.live.set(state='speed test done', current=None)

    # ------------------------------------------------------------------ Sound test
    def sound_test(self) -> None:
        """Which settings sound most human? The same people, words and seed made four ways, then Eric listens blind."""
        ppl = [p for p in self.people() if p['_robot']] or [p for p in self.people() if p['verdict'] == 'love']
        step = max(1, len(ppl) // 3)
        ppl = ppl[::step][:3]
        if not ppl:
            self.live.log('Sound test: nobody to test yet. Make a few voices first.', 'warn')
            return
        self.fix_prompts()
        acts, root, stamp = self.actors(), self.out / 'soundtest', time.strftime('%Y%m%d-%H%M%S')
        gold, tests = root / stamp, {p['id']: [] for p in ppl}  # its own folder: the last test stays until this one is done
        ways = sorted(SOUND, key=lambda w: w['precision'] == 'fp16')  # Standard first: going back to it needs a reload
        for k, w in enumerate(ways):
            model = self.voice(w['precision'], False)
            for i, p in enumerate(ppl):
                self.checkpoint(lab=False)
                c = self.char(p['id'])
                line = next((l['t'] for l in c.get('lines', []) if l.get('t') and '{' not in l['t'] and 8 <= len(l['t'].split()) <= 20), audition_line(c))
                self.live.set(state='sound test', current=dict(name=p['id'], text=line, attempt=k), total=len(ways) * len(ppl), done=k * len(ppl) + i)
                seed = zlib.crc32(('sound' + p['id']).encode())
                kw = dict(steps=w['steps'], cfg=w['cfg'])
                voice = gold / p['id'] / f'{k}-voice.wav'
                E.write_wav(voice, model.make(audition_line(c), None, seed, style=acts.get(p['id'], {}).get('desc') or p['desc'], **kw))
                clip = gold / p['id'] / f'{k}.wav'  # a line in that voice, the way the game's lines are made
                E.write_wav(clip, model.make(line, str(voice), seed, **kw))
                tests[p['id']].append(dict(way=w['id'], file=f'soundtest/{stamp}/{p["id"]}/{k}.wav'))
        E.write_json(root / 'result.json', dict(when=stamp, tests=[
            dict(id=p['id'], name=p['name'], clips=tests[p['id']]) for p in ppl]))
        for old in root.iterdir():
            if old.is_dir() and old != gold:
                shutil.rmtree(old, ignore_errors=True)
        self.live.log('Sound test ready: listen in the Speed tab and pick the most human one for each person.')
        self.live.set(state='sound test ready', current=None)

    def use_way(self, way: str) -> str:
        w = next((x for x in SOUND if x['id'] == way), None)
        if not w:
            return 'No such setting.'
        self.settings.update(precision=w['precision'], cfg=w['cfg'], steps=w['steps'], graphs=False)
        with self.jlock:
            E.write_json(self.out / 'studio-settings.json', self.settings)
        self.live.log(f'Sound test: every new voice and line now uses {w["label"]}.')
        return ''

    # ------------------------------------------------------------------ Rented graphics card
    def pack(self) -> Path:
        """A zip with everything a rented machine needs to make the voices that are not made yet."""
        import zipfile
        live = self.live
        live.set(state='packing for a rented graphics card')
        skip = []
        args = self.args()
        have = E.earlier_takes(args.have)
        for l in E.game_lines(self.settings['voices'], live):
            j = E.Job(l)
            if E.in_game(l) or j.name in have or j.key in have or E.finished(self.out, j, E.stamp(j)):
                skip.append(j.name)
        skip += self.cast_files()
        dest = self.out / 'rent' / f'paid-leave-voices-{time.strftime("%Y%m%d-%H%M")}.zip'
        dest.parent.mkdir(parents=True, exist_ok=True)
        refs = E.VOX / 'GameBatch' / 'references'
        with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as z:
            for f in ('voice-engine/engine.py', 'voice-engine/dashboard.html', 'voice-engine/listener.py',
                      'voice-studio/studio.py',
                      'voice-studio/studio.html', 'voice-studio/voices.json', 'voice-studio/rent-setup.sh'):
                z.write(HERE.parent / f, 'tools/' + f)
            z.writestr('content/voices/lines.json', json.dumps(E.latest_lines(live)))
            z.writestr('packages/client/public/cast/cast.json', json.dumps(self.cast_data()))
            z.writestr('rent-skip.json', json.dumps(skip))
            for im in (REPO / 'packages/client/public/cast/img').glob('*.webp'):
                z.write(im, 'packages/client/public/cast/img/' + im.name)
            for r in sorted(refs.glob('*.wav')) if refs.exists() else []:
                z.write(r, f'vox/GameBatch/references/{r.name}')
            for f in ('studio-settings.json', 'attempts.json', 'cast/actors.json'):
                if (self.out / f).exists():
                    z.write(self.out / f, 'out/' + f)
            for v in (self.out / 'cast').glob('*/voice.wav'):
                z.write(v, 'out/' + v.relative_to(self.out).as_posix())
            for v in (self.out / 'voices').glob('*.wav'):
                z.write(v, 'out/' + v.relative_to(self.out).as_posix())
        mb = dest.stat().st_size / 2**20
        live.log(f'Packed {dest.name} ({mb:.0f} MB): {len(skip)} clips already made are skipped there.')
        live.set(state='packed: upload the zip to the rented machine', rent_zip=str(dest))
        if os.name == 'nt':
            subprocess.Popen(['explorer', '/select,', str(dest)])
        return dest

    def results_zip(self) -> Path:
        """Everything made here, small: m4a clips, proofs, the listen list, and each clip's length."""
        import zipfile
        import soundfile as sf
        dest = self.out / 'results.zip'
        lengths = {}
        with zipfile.ZipFile(dest, 'w', zipfile.ZIP_STORED) as z:
            for m in self.out.rglob('*.m4a'):
                rel = m.relative_to(self.out).with_suffix('').as_posix()
                if rel.startswith(('rent/', 'speedtest/', 'golden/', 'trash/')):
                    continue
                z.write(m, rel + '.m4a')
                if m.with_suffix('.sig').exists():
                    z.write(m.with_suffix('.sig'), rel + '.sig')
                w = m.with_suffix('.wav')
                if w.exists():
                    with contextlib.suppress(Exception):
                        lengths[rel] = round(sf.info(str(w)).duration, 4)
            flagged = E.read_json(self.out / 'flagged.json', {})
            for name in flagged:
                if (self.out / (name + '.wav')).exists():
                    z.write(self.out / (name + '.wav'), name + '.wav')
            for f in ('flagged.json', 'attempts.json', 'kept.json'):
                if (self.out / f).exists():
                    z.write(self.out / f, 'rented-' + f)
            z.writestr('lengths.json', json.dumps(lengths))
        return dest

    def bring_back(self, zpath: Path) -> None:
        """Merge a results zip from a rented machine into this PC's voice folder."""
        import zipfile
        live = self.live
        n = 0
        with zipfile.ZipFile(zpath) as z:
            for info in z.infolist():
                name = info.filename
                if (name.startswith(('rented-', '/', '\\')) or name == 'lengths.json' or '..' in name or ':' in name
                        or info.is_dir()):
                    continue
                dst = self.out / name
                dst.parent.mkdir(parents=True, exist_ok=True)
                tmp = dst.with_name(dst.name + '.part')
                with z.open(info) as src, open(tmp, 'wb') as f:
                    shutil.copyfileobj(src, f)
                tmp.replace(dst)
                n += name.endswith('.m4a')
            for f, member in (('lengths.json', 'lengths.json'), ('flagged.json', 'rented-flagged.json'),
                              ('attempts.json', 'rented-attempts.json'), ('kept.json', 'rented-kept.json')):
                if member in z.namelist():
                    got = json.loads(z.read(member))
                    self.edit(self.out / f, lambda d: d.update(got), {})
        zpath.unlink(missing_ok=True)
        self.touch()
        live.log(f'Brought back {n} clips from the rented machine. Next: check the flagged ones under Shared lines, then Send.')
        live.set(state=f'brought back {n} clips')

    def length(self, m4a: Path, lengths: dict) -> float:
        wav = m4a.with_suffix('.wav')
        if wav.exists():
            import soundfile as sf
            return round(sf.info(str(wav)).duration, 4)
        got = lengths.get(m4a.relative_to(self.out).with_suffix('').as_posix())
        if got:
            return got
        r = subprocess.run([shutil.which('ffprobe') or 'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'csv=p=0', str(m4a)], capture_output=True, text=True, creationflags=E.NO_WINDOW)
        try:
            return round(float(r.stdout.strip()), 4)
        except ValueError:
            return 1.0

    # ------------------------------------------------------------------ Old lines: recordings of words the game no longer has
    def in_the_game(self) -> tuple[set[str], dict[str, set[str]]]:
        """Every line in the newest game as '<role>/<key>', and each person's lines to record. Asks GitHub every time, and
        refuses to guess: with an old list, a brand new recording would look unused."""
        def newest(path: str):
            if os.getenv('PD_LOCAL_LINES'):
                return E.load_json(REPO / path, None)
            r = E.git('show', f'origin/{E.GAME}:{path}')
            if r.returncode:
                raise RuntimeError('Could not read the newest line list, so nothing was looked at. Try again in a minute.')
            return json.loads(r.stdout)
        if not os.getenv('PD_LOCAL_LINES') and (not shutil.which('git') or E.git('fetch', '--quiet', 'origin', E.GAME).returncode):
            raise RuntimeError('Could not reach GitHub for the newest line list, so nothing was looked at. Check the internet and try again.')
        lines, people = newest('content/voices/lines.json'), (newest('packages/client/public/cast/cast.json') or {}).get('characters')
        used = {f'{l["voice"]}/{l["key"]}' for l in lines or []}
        if len(used) < 1000 or not people:
            raise RuntimeError('The line list looks broken (far too short), so nothing was looked at. Tell Claude.')
        soon = E.next_batch().get('lines', []) + E.next_batch(fresh=True).get('lines', [])  # written, not in the game yet: their clips are not old
        used |= {l['k'] for l in soon}
        # A line only the cast sheet knows counts as used too, unless the sheet has just the start of its words ("Hes in there…").
        rows = {c['id']: {l['k'] for l in c.get('lines', []) if l['k'] in used or not (l.get('t') or '').endswith('…')} for c in people}
        spoken = {l['k'] for c in people for l in c.get('lines', []) if l.get('t') and '{' not in l['t']}  # {names} are never recorded
        used, spoken = used.union(*rows.values()), spoken | {l['k'] for l in soon}
        for l in soon:
            rows.setdefault(l['who'], set()).add(l['k'])
        return used, {p: k & spoken for p, k in rows.items()}

    def find_old(self) -> dict:
        """What could go: recordings of lines that are no longer in the game. Never a voice, a try, a scream, a note, a Lab or
        kept take, or a voice sample to copy from. A person keeps the old ones until every one of their new lines is made, so nobody goes quiet."""
        used, rows = self.in_the_game()
        flagged = E.read_json(self.out / 'flagged.json', {})
        roles = set(E.VOICES)
        clips: dict[str, list[Path]] = {}

        bare = {k.split('/', 1)[1] for k in used}

        def look(root: Path, prefix: str) -> tuple[list[str], set[str]]:
            """The old clips in <root>/<role>/, and the current ones there."""
            old, now_ = [], set()
            for role in roles:
                for f in (root / role).glob('*'):
                    if f.suffix not in ('.m4a', '.wav', '.sig') or f.name.endswith(('.new.wav', '.part.wav', '.part.m4a')):
                        continue
                    if f'{role}/{f.stem}' in used:
                        if f.suffix == '.m4a':
                            now_.add(f'{role}/{f.stem}')
                        continue
                    if prefix == 'batch/' and f.stem in bare:  # the engine reuses these for the same words in another role
                        continue
                    name = f'{prefix}{role}/{f.stem}'
                    if name not in clips:
                        old.append(name)
                    clips.setdefault(name, []).append(f)
            return old, now_

        groups = dict(people=[], shared=look(self.out, '')[0], batch=[n for d in (E.VOX / 'GameBatch', E.VOX / 'GameBatch/wav') for n in look(d, 'batch/')[0]])
        waiting, gone = {}, []
        who = {c['id']: c.get('name') or c['id'] for c in self.cast_data().get('characters', [])}
        for d in sorted(p for p in (self.out / 'cast').iterdir() if p.is_dir() and p.name != 'backups'):
            pid = d.name
            old, now_ = look(d, f'cast/{pid}/')
            if pid not in rows:
                gone.append(who.get(pid, pid))
            elif old and rows[pid] - now_:
                waiting[pid] = len(old)
                for n in old:
                    del clips[n]
                continue
            groups['people'] += old

        def size(names):
            t = 0
            for n in names:
                for f in clips[n]:
                    with contextlib.suppress(OSError):
                        t += f.stat().st_size
            return t
        self.old = clips
        rel = lambda n: next((f.relative_to(self.out).as_posix() for f in clips[n] if f.suffix != '.sig' and f.is_relative_to(self.out)), '')
        words = lambda n: flagged.get(n, {}).get('text') or re.sub(r'-[0-9a-f]{6}$', '', n.rsplit('/', 1)[1]).replace('-', ' ')
        return dict(ok=True, groups={g: dict(n=len(v), bytes=size(v)) for g, v in groups.items()},
                    lines=[dict(t=words(n), f=rel(n), w=who.get(n.split('/')[1], n.split('/')[1]) if g == 'people' else '@' + n.split('/')[-2], g=g)
                           for g, v in groups.items() for n in v],
                    waiting=dict(people=len(waiting), n=sum(waiting.values())), gone=gone)

    def delete_old(self) -> None:
        """Delete the old lines that were shown on the page and are still old. For good: this is what frees the space."""
        shown = set(self.old)
        self.find_old()  # the newest list again: a line that came back into the game meanwhile stays
        old, self.old = self.old, {}
        go, freed, stuck = [k for k in old if k in shown], 0, 0
        self.live.set(state='deleting old lines', total=len(go), done=0)
        done = 0
        try:
            for i, name in enumerate(go):
                self.checkpoint()
                if i % 200 == 0:  # the lists first: after a power cut they must not name clips that are gone
                    for book in ('flagged.json', 'attempts.json', 'kept.json', 'lengths.json'):
                        if (self.out / book).exists():
                            self.edit(self.out / book, lambda d: [d.pop(k, None) for k in go[i:i + 200]], {})
                left = 0
                with self.clip_lock:
                    for f in old[name]:
                        try:
                            b = f.stat().st_size
                            f.unlink()
                            freed += b
                        except FileNotFoundError:
                            pass
                        except OSError:  # Windows: something is playing it
                            left = 1
                stuck += left
                if not left:
                    done += 1
                if i % 50 == 0:
                    self.live.set(done=i)
        finally:  # also after Stop
            n = done
            self.batch = None
            self.touch()
            self.live.log(f'Deleted {n} old lines and freed {freed / 2**20:.0f} MB.' + (f' {stuck} were in use and stay; look again later.' if stuck else ''))
            self.live.set(state=f'deleted {n} old lines, {freed / 2**20:.0f} MB freed', done=len(go), current=None)

    # ------------------------------------------------------------------ Send
    def send(self, cast_too: bool, prune: bool = True) -> None:
        """Role clips (engine "send") plus, on the new voices branch, every person's own voice, and the
        Kokoro version of every line VoxCPM now voices removed (VoxCPM already wins; this drops the dead copy)."""
        live = self.live
        args = self.args(E.VOICES)  # everything that is recorded goes in, also in voices not ticked for the next job
        args.save = True

        def before():
            if cast_too:
                people, files, skipped = self.install_cast()
                live.log(f"People's own voices: {people} people bound to their voice, {files} new clips copied in.")
                if skipped:
                    live.log(f'{len(skipped)} people were left out (no lines made yet, or the voice does not fit a man or a woman); they keep the shared voice.')
            rv = self.review(save=True)
            if rv['people']:
                E.write_json(REPO / 'content/voices/cast-review.json', rv)
                live.log(f"Your notes on {len(rv['people'])} voices go along too, so Claude can read them.")
            if prune:
                gone = prune_kokoro()
                live.log(f'Removed {gone} Kokoro clips that a VoxCPM clip replaces. Lines VoxCPM has not made yet keep '
                         'Kokoro as a stand-in.')
        args.before = before
        E.send(args, live)
        self.game_cache = self.clips_now = None
        self.touch()
        live.set(state='sent (see the log)')


def game_slot(c: dict) -> str | None:
    """The game's slot for a person. The nine traffic-stop drivers share one body, so each type's voice is
    bound by personality: "traffic-stop/driver#stoner" (suspectSlot in packages/shared/src/voiceCast.ts)."""
    slot = c.get('slot')
    return f'{slot}#{c["id"][2:]}' if slot == 'traffic-stop/driver' and c['id'].startswith('p-') else slot


REAL = 'sounding like a real person talking, natural and uneven, with breaths'
VIVID = [(r'authori', 'commanding and authoritative'), (r'\bblack\b|african', 'with an African American accent'),
         (r'hipp(y|ie)', 'mellow, laid-back and drawn out, like an old hippie'), (r'stranger', 'distant and guarded, like a stranger'),
         (r'\bkid|child', 'very young and high, like a kid'), (r'scar(y|ier)|menac', 'low, cold and menacing'),
         (r'\bgirl', 'light, bright and girlish'), (r'wimp', 'thin, timid and shaky'), (r'nerd', 'nasal, quick and nerdy'),
         (r'crazy uncle', 'loud, excitable and unhinged, like a crazy uncle'), (r'\byoung', 'noticeably younger')]
OPPOSITE = dict(rasp='smooth and clear, no rasp', raspy='smooth and clear, no rasp', old='younger', young='older', deep='lighter and higher',
                high='lower and deeper', low='higher', fast='slower', slow='quicker', loud='softer', quiet='louder', nasal='open, not nasal',
                flat='livelier', boring='livelier', fake='natural and sincere', smooth='rougher', angry='calmer', happy='more serious')


def note_words(note: str) -> str:
    """Eric's note as words a voice model can act on. It cannot follow "too robot" or "idk": it would only hear
    "robot". So a complaint becomes the voice he wants, and "needs to sound more X" becomes "very X"."""
    out = []
    for part in re.split(r'[,;.]|\band\b|\bbut\b', note.lower()):
        part = re.sub(r'\s+', ' ', re.sub(r'[()"]', '', part)).strip()
        if re.search(r'\brobot|\bai\b|mechanical|monotone', part):
            out.append(REAL)
            continue
        if not part or re.fullmatch(r"(idk|i don'?t know|dont like( it)?|bad|no|nope|redo|again|wrong|meh)", part):
            continue
        if re.search(r"\b(less|not?|never|stop|(?!want\b)(do|does|did|is|are|was|should|ca|could|wo|would|must)n'?t)\b", part):
            out.append(part)  # what he does not want: in his words
            continue
        if like := re.match(r'(?:he |she |it |they )?sounds? like (.+)', part):  # how it is now, not how it should be
            out.append(f'less like {like[1]}')
            continue
        part = re.sub(r"^(he|she|it|they)?\s*(should|ne+ds?( to)?|ha(s|ve) to|must|make (him|her|it|them))\s*(be|sounds?)?\s*(like)?\s*", '', part)
        too = re.match(r'(?:sounds? )?(?:way |a bit |a little )?too?o? (?:much )?(.+)', part)
        if too:
            w = too[1].strip()
            out.append(next((v for k, v in OPPOSITE.items() if re.search(rf'\b{k}\b', w)), f'less {w}'))
        elif vivid := next((v for k, v in VIVID if re.search(k, part)), None):
            out.append(vivid)
        elif part:
            out.append(re.sub(r'^more ', 'very ', part))
    return ', '.join(dict.fromkeys(out))


def redo_prompt(desc: str, note: str) -> str:
    """The next try's voice direction: the person's own, then what Eric asked for."""
    words = note_words(note)
    return desc if not words or re.search(rf'(?<!\w){re.escape(words)}(?!\w)', desc, re.I) else f'{desc.rstrip(". ")}. {words[:1].upper()}{words[1:]}'


# The three tries: the same direction, performed three ways.
TAKES = [('As written', ''), ('More relaxed', 'Relaxed and conversational, with small pauses and breaths'),
         ('Bigger', 'Bigger and more expressive, full of character')]

# The buttons under a voice direction. One pick per row; each replaces what the direction said about the same thing,
# because a model told "a teenage boy" and "in his sixties" at once follows neither.
DIALS = {
    'Age': {'Kid': 'kid', 'Teen': 'teen', '20s': 'twenties', '30s': 'thirties', '40s': 'forties', '50s': 'fifties', '60s': 'sixties', '80s': 'eighties'},
    'Pitch': {'Very low': 'very low, deep', 'Low': 'low', 'High': 'high', 'Very high': 'very high, thin'},
    'Texture': {'Smooth': 'smooth', 'Raspy': 'raspy', 'Gravelly': 'gravelly', 'Breathy': 'breathy', 'Nasal': 'nasal', 'Shaky': 'shaky'},
    'Speed': {'Slow': 'talking slowly', 'Fast': 'talking fast'},
    'Attitude': {'Scary': 'menacing', 'Angry': 'angry', 'Nervous': 'nervous', 'Smug': 'smug', 'Bossy': 'bossy, authoritative', 'Tired': 'tired, fed-up',
                 'Cheerful': 'cheerful', 'Nerdy': 'nerdy', 'Laid-back': 'laid-back', 'Unhinged': 'unhinged, excitable'},
    'Feel': {'More human': 'real'},
}
PITCHY = r'\b(low|lower|deep|deeper|high|higher|high-pitched|low-pitched|booming|squeaky|piping|shrill|bass|thin|light)\b'
ROUGH = r'\b(smooth|raspy|gravelly|gravel|breathy|nasal|shaky|rough|scratchy|hoarse|husky|wobbly|reedy|velvety|clear|smoky|gruff|grainy|cracked|creaky)\b'
PACED = r'\b(slow|slowly|fast|quick|quickly|unhurried|hurried|rushed|rushing|dragging|brisk|briskly|clipped|rapid|drawn)\b'
MOODY = (r'\b(tired|sarcastic|threatening|menacing|worried|friendly|cheerful|laughing|angry|sulky|smug|bored|calm|nervous|anxious|warm|cold|sweet|gentle|'
         r'offended|irritated|happy|sad|weary|jolly|polite|kind|mild|panicked|scared|excited|sleepy|amused|easygoing|smiling|sneering|bitter|dreamy|soothing)\b')
HEAD = re.compile(r'^(?P<art>An?|The) (?P<adj>.*?)\b(?P<who>man|woman|boy|girl|kid)\b(?P<age> (?:in (?:his|her) (?:early |mid |late |mid-)?[\w-]+|of (?:about )?[\w-]+))?', re.I)
SOUND_OF = re.compile(r'\bwith an? (?P<adj>.+?) (?P<noun>voice|drawl|accent|growl|rasp)\b', re.I)


def an(text: str) -> str:
    return ('An ' if re.match(r'[aeiou]', text, re.I) else 'A ') + text


def is_kid(desc: str) -> bool:
    return bool(re.search(r'\b(kid|boy|girl|teenage|child)\b', desc, re.I))  # high on purpose: pitch says nothing about sex


def direct(desc: str, sex: str, picks: dict) -> str:
    """The voice direction with Eric's buttons worked into it. The person's sex is the game's, never a button."""
    want = {row: DIALS[row][v] for row, v in picks.items() if v in DIALS.get(row, {})}
    f = sex == 'f'
    if want.get('Age') == 'kid':  # a deep voice on a nine-year-old would be nobody
        want.setdefault('Pitch', 'high, childlike')
    desc = desc.strip().rstrip('.')
    m = HEAD.match(desc)
    if not m:  # words of his own: put a plain start in front
        desc = f'A {"woman" if f else "man"} with a natural voice' + (f', {desc}' if desc else '')
        m = HEAD.match(desc)
    adj, who, age, rest = m['adj'].strip(), m['who'], m['age'] or '', desc[m.end():]
    if a := want.get('Age'):
        adj = re.sub(r'\b(very |really )?(young|old|elderly|older|younger|teenage|middle-aged|aging|ageing|little|small)\b,?', '', adj)
        young = {'kid': ('young', 'girl' if f else 'boy', ' of about nine'), 'teen': ('teenage', 'girl' if f else 'boy', '')}
        word, who, age = young.get(a) or ('', 'woman' if f else 'man', f' in {"her" if f else "his"} {a}')
        adj = f'{adj} {word}'
    if t := want.get('Attitude'):  # the mood goes; who they are ("African American") stays
        keep = [w for w in adj.replace(',', ' ').split() if w[:1].isupper() or w in ('young', 'old', 'elderly', 'teenage')]
        adj = ' '.join([t, *sorted(keep, key=lambda w: w[:1].isupper())])
        if v := SOUND_OF.search(rest):  # a cheerful man with a tired voice would be neither
            old = [x for x in v['adj'].split(', ') if not re.search(MOODY, x, re.I)] or ['natural']
            rest = f'{rest[:v.start()]}with {"an" if re.match("[aeiou]", old[0]) else "a"} {", ".join(old)} {v["noun"]}{rest[v.end():]}'
    adj = re.sub(r'\s+', ' ', adj).strip(' ,')
    for row, words in (('Texture', ROUGH), ('Pitch', PITCHY)):
        if not (w := want.get(row)):
            continue
        v = SOUND_OF.search(rest)
        if not v:
            rest = f' with {an(w).lower()} voice{rest}'
            continue
        old = [x for x in re.split(r', | and ', v['adj']) if not re.search(words, x, re.I)]
        said = ', '.join([w, *old])
        rest = f'{rest[:v.start()]}with {"an" if re.match("[aeiou]", said) else "a"} {said} {v["noun"]}{rest[v.end():]}'
    if w := want.get('Speed'):
        v = SOUND_OF.search(rest)
        cut = v.end() if v else 0
        tail = [x for x in re.split(r',\s*', rest[cut:]) if x.strip() and not re.search(PACED, x, re.I)]
        head = rest[:cut]
        if v:  # "a slow, hazy drawl": the speed can sit among the voice's own words too
            old = [x for x in v['adj'].split(', ') if not re.search(PACED, x, re.I)] or ['natural']
            head = f'{rest[:v.start()]}with {"an" if re.match("[aeiou]", old[0]) else "a"} {", ".join(old)} {v["noun"]}'
        rest = head + ''.join((x if x.startswith((' ', '.')) else f', {x}') for x in tail) + f', {w}'
    out = an(f'{adj} {who}'.strip()) + age + rest
    if want.get('Feel') and REAL.lower() not in out.lower():
        out += f'. {REAL[0].upper()}{REAL[1:]}'
    return re.sub(r'\s+', ' ', out)


def delivery(desc: str) -> str:
    """Only the mood, speed and manner of a direction: over a borrowed voice the model can change how it talks, not who it is."""
    m = HEAD.match(desc)
    if not m:
        return desc
    rest = desc[m.end():]
    v = SOUND_OF.search(rest)
    mood = ' '.join(w for w in m['adj'].split(',')[0].split() if not w[:1].isupper() and w not in ('young', 'old', 'elderly', 'teenage'))
    how = ', '.join(x for x in (v['adj'].split(', ') if v else []) if re.search(f'{MOODY}|{PACED}', x, re.I))
    after = (rest[v.end():] if v else rest).strip(' ,.')
    return ', '.join(x for x in (mood, how, after) if x) or 'natural and conversational'


def prune_kokoro() -> int:
    """Delete ai/<voice>/<key>.* wherever vox/<voice>/<key>.* exists."""
    voice = REPO / 'packages/client/public/voice'
    gone = 0
    for v in (voice / 'vox').glob('*/*'):
        if v.suffix not in ('.m4a', '.mp3', '.wav'):
            continue
        for twin in (voice / 'ai' / v.parent.name).glob(v.stem + '.*'):
            twin.unlink()
            gone += 1
    return gone


def pitch(a) -> float:
    """The middle pitch of someone talking, in Hz (0: could not tell). Men sit near 85-155, women near 165-255."""
    import numpy as np
    n = len(a) // 6 * 6
    x = np.asarray(a[:n], dtype=np.float32).reshape(-1, 6).mean(1)  # 48 kHz -> 8 kHz
    size, got = 400, []
    loud = 0.1 * float(np.max(np.abs(x))) if len(x) else 0
    for i in range(0, len(x) - size, 200):
        f = x[i:i + size] - x[i:i + size].mean()
        if float(np.sqrt(np.mean(f ** 2))) < max(loud, 1e-4):
            continue
        r = np.fft.irfft(np.abs(np.fft.rfft(f, 1024)) ** 2)[:size] / np.arange(size, 0, -1)
        lags = r[20:115] / (r[0] or 1)  # 400 Hz down to 70 Hz
        top = float(lags.max())
        if top > 0.6:  # the first strong peak, so a voice is not read an octave low
            peaks = [j for j in range(1, len(lags) - 1) if lags[j] >= max(0.88 * top, lags[j - 1], lags[j + 1])]
            k = peaks[0] if peaks else int(lags.argmax())
            got.append(8000 / (20 + k))
    return float(np.median(got)) if len(got) >= 8 else 0.0


def off_sex(hz: float, sex: str) -> bool:
    """Clearly the other sex by ear. The wide gap in the middle is left to Eric: raspy women and squeaky men exist."""
    return bool(hz) and (hz > 195 if sex == 'm' else hz < 145 if sex == 'f' else False)


def audition_line(c: dict) -> str:
    """About 6 to 9 seconds of the person talking: a cloned voice needs 5 s or more to hold steady."""
    said = [c.get('quote') or ''] + [l['t'] for l in sorted(c.get('lines', []), key=lambda l: -int(l.get('n') or 0))
                                    if l.get('t') and '{' not in l['t'] and '[' not in l['t']]
    out = ''
    for t in said:
        if t and t not in out:
            out = (out + ' ' + t).strip()
        if len(out.split()) >= 18:
            break
    return out or 'Officer, I swear I can explain all of this. It is not what it looks like.'


def read_text(p: Path) -> str:
    try:
        return p.read_text()
    except OSError:
        return ''


# ---------------------------------------------------------------------- the app's web page and buttons
def serve(st: Studio, host: str = '127.0.0.1', token: str = '') -> ThreadingHTTPServer:
    page = HERE / 'studio.html'
    out = st.out

    class H(BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def allowed(self, q: dict) -> bool:
            """On a rented machine the page is on the internet: only the link with the secret works."""
            if not token:
                return True
            return q.get('t') == token or f't={token}' in (self.headers.get('Cookie') or '')

        def reply(self, code, body, kind='application/json', extra=None):
            if not isinstance(body, bytes):
                body = json.dumps(body).encode()
            self.send_response(code)
            self.send_header('Content-Type', kind)
            self.send_header('Cache-Control', 'no-store')
            self.send_header('Content-Length', str(len(body)))
            if token:
                self.send_header('Set-Cookie', f't={token}; Path=/; SameSite=Strict')
            for k, v in (extra or {}).items():
                self.send_header(k, v)
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self):
            try:
                self.answer()
            except RuntimeError as e:  # a damaged file: say so on the page
                self.reply(200, dict(error=str(e)))

        def answer(self):
            u = urlparse(self.path)
            q = {k: v[0] for k, v in parse_qs(u.query).items()}
            if not self.allowed(q):
                return self.reply(403, b'Open the link the rented machine printed (it has ?t=...).', 'text/plain')
            path = u.path
            st.ping = time.time()
            if path in ('/', '/index.html'):
                return self.reply(200, page.read_bytes(), 'text/html; charset=utf-8')
            if path == '/api/status':
                s = st.live.snapshot()
                s.update(ear=dict(state=st.ear.state if st.settings['words'] else 'off', why=st.ear.why), ready=st.heard_all, undo=len(st.undos), task=st.task, settings=st.settings, fake=st.fake, out=str(out), queued=st.quick.qsize(), trying=len(st.trying),
                         rented=bool(token), os=os.name)
                return self.reply(200, s)
            if path == '/api/lab':
                return self.reply(200, dict(takes=list(st.lab), presets=PRESETS, voices=st.voice_choices()))
            if path == '/api/people':
                st.prompts_ready.wait(60)  # never show a prompt that is about to be written again
                return self.reply(200, dict(people=st.people(), batch=st.batch_now(), reactions=REACTIONS, dials={k: list(v) for k, v in DIALS.items()}))
            if path == '/api/lines':
                return self.reply(200, st.lines())
            if path == '/api/old':
                try:
                    return self.reply(200, st.find_old())
                except (RuntimeError, OSError) as e:
                    return self.reply(200, dict(ok=False, error=str(e)))
            if path == '/api/review':
                return self.reply(200, st.review())
            if path == '/api/flagged':
                return self.reply(200, E.read_json(out / 'flagged.json', {}))
            if path == '/api/speed':
                return self.reply(200, E.read_json(out / 'speedtest' / 'result.json', {}))
            if path == '/api/soundtest':
                return self.reply(200, E.read_json(out / 'soundtest' / 'result.json', {}))
            if path == '/api/plan':
                return self.reply(200, st.plan_counts())
            if path.startswith('/img/'):
                f = REPO / 'packages/client/public/cast/img' / Path(unquote(path[5:])).name
                if f.suffix == '.webp' and f.exists():
                    return self.reply(200, f.read_bytes(), 'image/webp', {'Cache-Control': 'max-age=3600'})
            if path.startswith('/clip/'):
                f = (out / unquote(path[6:])).resolve()
                if f.is_relative_to(out.resolve()) and f.suffix in ('.wav', '.m4a') and f.exists():
                    return self.reply(200, f.read_bytes(), 'audio/wav' if f.suffix == '.wav' else 'audio/mp4')
            if path == '/api/results.zip':
                z = st.results_zip()
                return self.reply(200, z.read_bytes(), 'application/zip',
                                  {'Content-Disposition': 'attachment; filename="paid-leave-voices-results.zip"'})
            if path == '/api/ping':
                return self.reply(200, {'ok': True})
            self.reply(404, {})

        def do_POST(self):
            if not self.allowed({}):
                return self.reply(403, {})
            try:
                res = self.act(urlparse(self.path).path.strip('/').removeprefix('api/'), int(self.headers.get('Content-Length') or 0))
                self.reply(200 if res is not None else 404, res or {})
            except Exception as e:  # a bad request must answer with its reason, not drop the connection
                st.live.log(f'Request {self.path} failed: {e!r}', 'error')
                self.reply(200, dict(ok=False, error=f'{type(e).__name__}: {e}'))

        def act(self, name: str, n: int):
            """Run one button. Returns the reply (ok, and an error text for the page to show); None if there is no such button."""
            if name == 'bring-back':  # the results zip, uploaded from the page
                if st.task:  # not while a job runs: say so before taking a big upload
                    while n > 0:
                        n -= len(self.rfile.read(min(n, 1 << 20)) or b'\0' * n)
                    return dict(ok=False, error=f'Busy with "{st.task}". Stop it first.')
                dest = out / 'rent' / 'brought-back.zip'
                dest.parent.mkdir(parents=True, exist_ok=True)
                with open(dest, 'wb') as f:
                    left = n
                    while left > 0:
                        chunk = self.rfile.read(min(left, 1 << 20))
                        if not chunk:
                            break
                        f.write(chunk)
                        left -= len(chunk)
                err = st.start('bringing back clips', lambda: st.bring_back(dest))
                return dict(ok=not err, error=err)
            b = json.loads(self.rfile.read(n) or b'{}') if n else {}
            st.ping = time.time()
            err = ''
            if name == 'settings':
                s = st.settings
                if b.get('precision') in ('bf16', 'fp16'):
                    if b['precision'] != s['precision']:  # chosen by hand: the plain mode, as it says on the page
                        s.pop('steps', None)
                        s.pop('cfg', None)
                    s['precision'] = b['precision']
                if b.get('order') in ('heard', 'game'):
                    s['order'] = b['order']
                if b.get('power') in POWER:
                    s['power'] = b['power']
                    st.use_power()
                for k in ('graphs', 'words'):
                    if k in b:
                        s[k] = bool(b[k])
                if 'words' in b and (s['words'] != st.ear.wanted or b.get('again')) and (not st.fake or os.getenv('PD_WORDCHECK')):
                    st.ear.turn(s['words'])
                if isinstance(b.get('voices'), list) and b['voices']:
                    s['voices'] = [str(v) for v in b['voices']]
                with st.jlock:
                    E.write_json(out / 'studio-settings.json', s)
                st.touch()
                st.live.log(f'Settings: {"Turbo (fp16)" if s["precision"] == "fp16" else "Standard"}'
                            f'{" + graphs" if s["graphs"] else ""}, {s["power"]}% of the graphics card, order {s["order"]}, '
                            f'word check {"on" if s["words"] else "off"}. Takes effect on the next clip.')
            elif name == 'make':
                lim = int(b.get('limit') or 0) or None
                err = st.start('making game lines', lambda: st.run_make(lim))
            elif name == 'cast-make':
                lim = int(b.get('limit') or 0) or None
                ids = b.get('ids') or ([p['id'] for p in st.people() if p['verdict'] == 'love' and not p['wrong']] if b.get('loved') else None)
                err = st.start('making people\'s own voices', lambda: st.run_cast(ids, bool(b.get('reactions', True)), lim))
            elif name == 'batch-make':
                if 'keep' in b:
                    st.keep_going(bool(b['keep']))
                err = st.start('recording the new calls', st.run_batch)
            elif name == 'keep-going':
                st.keep_going(bool(b.get('on')))
            elif name == 'sample':
                err = st.start('sample everyone', lambda: st.sample_everyone(int(b.get('n', 3))))
            elif name == 'verdict':
                st.verdict(b['id'], b.get('v', ''), b.get('note', ''))
                if b.get('v') == 'redo':  # three new voices right away, while he reviews the next person
                    st.ask_tries(b['id'])
            elif name == 'undo':
                return st.undo()
            elif name == 'fix-wrong':
                err = '' if st.fix_wrong() else 'Nobody left to fix.'
            elif name == 'line-redo':
                err = st.redo_line(str(b.get('name', '')))
            elif name == 'auto-cast':
                err = st.start('auto-cast', lambda: st.auto_cast(b.get('ids') or None))
            elif name == 'audition':
                st.ask_tries(b['id'], b.get('desc', '').strip(), b.get('like', ''))
            elif name == 'direct':
                return dict(ok=True, desc=direct(b.get('desc', ''), b.get('sex', 'm'), b.get('picks') or {}))
            elif name == 'pick-voice':
                err = st.pick_voice(b['id'], b['file'], b.get('desc', ''), b.get('sex', 'm'), by_hand=True)
            elif name == 'voice-file':
                err = st.use_file(b['id'], b.get('path', ''), b.get('sex', 'm'))
            elif name == 'lab':
                st.quick.put(lambda: st.lab_make(b.get('ref'), b.get('text', ''), b.get('style', ''), max(1, min(12, int(b.get('takes', 4)))),
                                                 max(4, min(30, int(b.get('steps', E.STEPS)))), float(b.get('cfg', E.CFG)), b.get('kind', '')))
            elif name == 'keep':
                err = st.keep(b.get('file', ''), b.get('as_name', ''), b.get('person', ''), b.get('cue', ''))
            elif name == 'speed':
                err = st.start('speed test', lambda: st.speed_test(b.get('modes') or ['Standard', 'Turbo'], int(b.get('per_voice', 3))))
            elif name == 'soundtest':
                err = st.start('sound test', st.sound_test)
            elif name == 'use-way':
                err = f'Busy with "{st.task}". Wait for it, or stop it first.' if st.task else st.use_way(b.get('way', ''))
                if not err:
                    (out / 'soundtest').mkdir(exist_ok=True)
                    E.write_json(out / 'soundtest' / 'picks.json', b)
            elif name == 'blind':
                E.write_json(out / 'speedtest' / 'blind.json', b)
                st.live.log(f'Blind listen saved: {b.get("summary", "")}')
            elif name == 'pack':
                err = st.start('packing for a rented graphics card', st.pack)
            elif name == 'send':
                err = st.start('sending to the game', lambda: st.send(bool(b.get('cast', True)), bool(b.get('prune', True))))
            elif name == 'delete-old':
                err = st.start('deleting old lines', st.delete_old) if st.old else 'Look for old lines first.'
            elif name == 'pause':
                if st.task:  # a Pause with nothing running would leave the page saying "paused"
                    st.pause_ev.set()
            elif name == 'resume':
                st.pause_ev.clear()
            elif name == 'stop':
                if st.task or st.trying:
                    st.live.log('The Stop button was pressed' + (' while the voice model was loading.' if str(st.live.s.get('state')).startswith('loading the voice') else '.'))
                st.stops += 1
                if st.night:  # Stop means stop, not a break of three minutes
                    st.keep_going(False)
                st.stop_ev.set()  # also ends a Lab run; the worker clears it again when nothing is running
                st.pause_ev.clear()
            elif name in ('flag-keep', 'flag-redo'):
                with st.jlock:
                    E.review(out, b, name == 'flag-keep')
                st.touch()
            elif name == 'open':
                target = out / (b.get('sub') or '')
                if os.name == 'nt' and target.exists():
                    os.startfile(target)  # type: ignore[attr-defined]
            elif name == 'quit':
                st.stop_ev.set()
                threading.Timer(0.5, lambda: os._exit(0)).start()
            else:
                return None
            return dict(ok=not err, error=err)

    srv = ThreadingHTTPServer((host, PORT), H)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def open_window(url: str) -> None:
    """Edge in app mode looks like its own program: no tabs, no address bar."""
    if os.name == 'nt':
        for exe in (shutil.which('msedge'),
                    os.path.expandvars(r'%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe'),
                    os.path.expandvars(r'%ProgramFiles%\Microsoft\Edge\Application\msedge.exe')):
            if exe and Path(exe).exists():
                subprocess.Popen([exe, f'--app={url}', '--start-maximized'], creationflags=E.NO_WINDOW)
                return
    webbrowser.open(url)


def already_running() -> bool:
    import socket
    with socket.socket() as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', PORT)) == 0


def main(argv=None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--out', type=Path, default=Path(os.getenv('PD_VOICE_OUT', r'D:\PaidLeaveVoices\Engine')))
    ap.add_argument('--fake', action='store_true', help='a beep instead of the voice model (no graphics card)')
    ap.add_argument('--no-window', action='store_true')
    ap.add_argument('--rented', action='store_true',
                    help='on a rented machine: open to the internet behind a secret link, no window')
    a = ap.parse_args(argv)
    host, token = '127.0.0.1', ''
    if a.rented:
        import secrets
        host, token, a.no_window = '0.0.0.0', secrets.token_urlsafe(12), True
    url = f'http://127.0.0.1:{PORT}'
    if not a.rented and already_running():
        if not a.no_window:
            open_window(url)
        return 0
    a.out.mkdir(parents=True, exist_ok=True)
    if sys.stdout is None or 'pythonw' in Path(sys.executable).name.lower():  # no console: keep a console log
        f = open(a.out / 'studio-console.log', 'a', encoding='utf8', buffering=1)
        sys.stdout = sys.stderr = f
    lock = a.out / 'engine.lock'
    if lock.exists() and E.pid_alive(lock.read_text().strip()):
        print('The old voice engine (Voice-Engine.cmd) is running. Close it first.')
        return 1
    lock.write_text(str(os.getpid()))
    st = Studio(a.out, a.fake)
    for name in ('actors', 'tries'):  # his picks, notes and voices to pick from, kept once a day
        saved = a.out / 'cast' / f'{name}.json'
        with contextlib.suppress(OSError):
            keep = a.out / 'cast' / 'backups' / f'{name}-{time.strftime("%Y-%m-%d")}.json'
            if saved.exists() and not keep.exists():
                keep.parent.mkdir(exist_ok=True)
                shutil.copyfile(saved, keep)

    def get_ready():
        with contextlib.suppress(Exception):
            st.fix_prompts()
        with contextlib.suppress(Exception):  # picked last time, but closed before the samples were made
            acts = st.actors()
            st.picked |= {p['id'] for p in st.people() if p['voice'] and not p['verdict'] and not p['wrong'] and not p['samples']
                          and (acts[p['id']].get('history') or [{}])[-1].get('verdict') == 'pick'}
        st.prompts_ready.set()
        with contextlib.suppress(Exception):
            st.hear_voices()
        st.heard_all = True
    threading.Thread(target=get_ready, daemon=True).start()
    if not a.fake or os.getenv('PD_WORDCHECK'):
        st.ear.turn(bool(st.settings['words']))
    st.live.log(f'Paid Leave Voice Studio{" (stand-in beep)" if a.fake else ""}. Clips and log: {a.out}')
    try:
        serve(st, host, token)
    except OSError:
        st.live.log(f'Port {PORT} is busy.', 'error')
        return 1
    threading.Thread(target=st.worker, daemon=True).start()
    if token:
        pod = os.getenv('RUNPOD_POD_ID')
        link = f'https://{pod}-{PORT}.proxy.runpod.net/?t={token}' if pod else f'http://<this machine>:{PORT}/?t={token}'
        msg = f'OPEN THIS LINK in your browser: {link}'
        st.live.log(msg)
        print('\n' + '=' * 70 + '\n' + msg + '\n' + '=' * 70 + '\n', flush=True)
        (a.out / 'LINK.txt').write_text(link)
    if not a.no_window:
        open_window(url)
    try:  # close by itself when the window has been gone a while and nothing is running
        while True:
            time.sleep(5)
            idle = st.ear.state != 'installing' and not st.night and not st.task and st.quick.empty() and not st.trying and not st.picked
            if idle and time.time() - st.ping > 90 and not a.no_window:
                st.live.log('Window closed and nothing running: the studio is shutting down.')
                break
    except KeyboardInterrupt:
        pass
    finally:
        with contextlib.suppress(OSError):
            lock.unlink()
        st.live.dump()
    return 0


if __name__ == '__main__':
    sys.exit(main())
