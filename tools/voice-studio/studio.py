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
DEFAULTS = dict(precision='bf16', graphs=False, voices=E.VOICES, order='heard', words=True)
# People who keep one shared voice: you (the officer, one voice for both co-op players), dispatch (Kokoro, Eric's
# Dec 19 pick), the radio units (many callers in one card). Traffic-stop drivers share one slot in the game today.
NOT_CAST = {'officer', 'dispatch', 'dozer', 'radio-units'}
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
    __slots__ = ('name', 'text', 'ref', 'seedkey', 'attempt', 'sig', 'n', 'style')

    def __init__(self, name, text, ref, seedkey, sig, attempt=0, n=0, style=''):
        self.name, self.text, self.ref, self.seedkey, self.sig = name, text, ref, seedkey, sig
        self.attempt, self.n, self.style = attempt, n, style

    @property
    def seed(self) -> int:  # the PD-All.py seed rule, so game lines match the first batch's voices
        return (zlib.crc32(self.seedkey.encode()) + self.attempt) % 2**32


class Stop(Exception):
    pass


class Studio:
    def __init__(self, out: Path, fake: bool):
        self.out, self.fake = out, fake
        self.live = E.Live(out)
        self.settings = {**DEFAULTS, **E.read_json(out / 'studio-settings.json', {})}
        self.model: E.Voice | None = None
        self.quick: 'queue.Queue' = queue.Queue()
        self.long: 'queue.Queue' = queue.Queue()
        self.task = ''  # the long job going now
        self.stop_ev, self.pause_ev = threading.Event(), threading.Event()
        self.lock = threading.Lock()
        self.ping = time.time()
        self.lab: list[dict] = []
        self.cast_cache: dict | None = None
        self.heard: dict[str, int] | None = None
        (out / 'lab').mkdir(parents=True, exist_ok=True)
        (out / 'cast').mkdir(exist_ok=True)
        self.live.set(state='ready', task='', mode='', settings=self.settings)

    # ------------------------------------------------------------------ the graphics card, one job at a time
    def voice(self) -> E.Voice:
        prec, graphs = self.settings['precision'], bool(self.settings['graphs'])
        if self.model is None:
            self.live.set(state='loading the voice model (about a minute, once)')
            self.model = E.Voice(self.live, self.fake, precision=prec, graphs=graphs)
        elif not self.model.set_mode(prec, graphs):
            self.live.log('Going back to Standard needs a fresh load of the model...')
            self.model = None
            with contextlib.suppress(Exception):
                import torch
                torch.cuda.empty_cache()
            self.model = E.Voice(self.live, self.fake, precision=prec, graphs=graphs)
        self.live.set(mode=self.model.mode, gpu_mem=self.model.gpu_note())
        return self.model

    def worker(self) -> None:
        while True:
            try:
                fn = self.quick.get(timeout=0.2)
                self.safely(fn, quick=True)
                continue
            except queue.Empty:
                pass
            try:
                name, fn = self.long.get_nowait()
            except queue.Empty:
                continue
            self.stop_ev.clear()
            self.pause_ev.clear()
            self.task = name
            self.live.set(task=name, paused=False)
            self.safely(fn)
            self.task = ''
            self.live.set(task='', current=None, paused=False)

    def safely(self, fn, quick=False) -> None:
        try:
            fn()
        except Stop:
            self.live.log('Stopped. Finished clips are kept; start again any time to carry on.')
            self.live.set(state='stopped')
        except SystemExit as e:
            self.live.log(str(e), 'error')
            self.live.set(state='stopped: ' + str(e)[:120])
        except Exception:
            self.live.log(traceback.format_exc(), 'error')
            self.live.set(state='something broke (see the log)')

    def checkpoint(self) -> None:
        """Between clips: run Lab requests first, then honour Pause and Stop."""
        while True:
            try:
                fn = self.quick.get_nowait()
            except queue.Empty:
                break
            self.safely(fn, quick=True)
        if self.pause_ev.is_set():
            self.live.log('Paused. Press Resume to carry on (the Lab still works while paused).')
            self.live.set(paused=True, state='paused', current=None)
            while self.pause_ev.is_set() and not self.stop_ev.is_set():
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
        if self.task or not self.long.empty():
            return f'Busy with "{self.task or "a queued job"}". Stop it first.'
        self.long.put((name, fn))
        return ''

    # ------------------------------------------------------------------ data from the game
    def cast_data(self) -> dict:
        """The cast sheet (163 people, their bios and lines, how often each line is said) from the game on GitHub."""
        if self.cast_cache is None:
            data = None
            if shutil.which('git') and not os.getenv('PD_LOCAL_LINES'):
                E.git('fetch', '--quiet', 'origin', E.GAME)
                r = E.git('show', f'origin/{E.GAME}:packages/client/public/cast/cast.json')
                if r.returncode == 0:
                    data = json.loads(r.stdout)
            if data is None:
                data = E.read_json(REPO / 'packages/client/public/cast/cast.json', {'characters': []})
            self.cast_cache = data
        return self.cast_cache

    def heard_counts(self) -> dict[str, int]:
        if self.heard is None:
            self.heard = {}
            for c in self.cast_data().get('characters', []):
                for l in c.get('lines', []):
                    self.heard[l['k']] = max(self.heard.get(l['k'], 0), int(l.get('n') or 0))
        return self.heard

    def game_cast(self) -> dict:
        """What the game has installed now: content/voices/cast.json on the game branch."""
        r = E.git('show', f'origin/{E.GAME}:content/voices/cast.json')
        if r.returncode == 0:
            return json.loads(r.stdout)
        return E.read_json(REPO / 'content/voices/cast.json', {'slots': {}, 'seconds': {}})

    # ------------------------------------------------------------------ making clips (shared by Make and Cast)
    def make_all(self, items: list[Item], label: str) -> dict:
        """Make every item: graphics card in front, saving/checking/encoding on two background threads,
        one automatic retake for a clip that fails the checker, then the 'needs a listen' list."""
        live, out = self.live, self.out
        flagged = E.read_json(out / 'flagged.json', {})
        attempts = E.read_json(out / 'attempts.json', {})
        checker = E.Checker(live, bool(self.settings['words']))
        model = self.voice()
        state = threading.Lock()
        work: 'queue.Queue' = queue.Queue(maxsize=6)
        retakes: 'queue.Queue[Item]' = queue.Queue()
        first = {i.name: i.attempt for i in items}
        inflight = [0]
        st = dict(done=0, made=0, retakes=0, flagged=0, errors=0, audio=0.0)
        total = len(items)
        start = time.time()
        live.set(state=label, total=total, done=0, made=0, retakes=0, flagged=0, errors=0, eta=None, recent=[])
        if os.name == 'nt':  # keep the PC awake while it works
            with contextlib.suppress(Exception):
                import ctypes
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)

        def writer():
            while True:
                got = work.get()
                if got is None:
                    return
                it, a, gen_s = got
                try:
                    base = out / it.name
                    t = time.perf_counter()
                    E.write_wav(base.with_suffix('.wav'), a)
                    live.time('save', time.perf_counter() - t)
                    t = time.perf_counter()
                    problems = checker.check(a, re.sub(r'\[[^\]]*\]', '', it.text))
                    live.time('check', time.perf_counter() - t)
                    if problems and it.attempt == first.get(it.name, it.attempt):
                        with state:
                            st['retakes'] += 1
                            attempts[it.name] = it.attempt + 1
                            E.write_json(out / 'attempts.json', attempts)
                        live.log(f'RETAKE {it.name}: {"; ".join(problems)}', 'warn')
                        retakes.put(Item(it.name, it.text, it.ref, it.seedkey, it.sig, it.attempt + 1, it.n, it.style))
                        continue
                    t = time.perf_counter()
                    E.to_m4a(base.with_suffix('.wav'), base.with_suffix('.m4a'))
                    live.time('m4a encode', time.perf_counter() - t)
                    base.with_suffix('.sig').write_text(it.sig)
                    with state:
                        st['done'] += 1
                        st['made'] += 1
                        st['audio'] += len(a) / SR
                        if problems:
                            st['flagged'] += 1
                            flagged[it.name] = dict(text=it.text, problems=problems, file=f'{it.name}.wav')
                            E.write_json(out / 'flagged.json', flagged)
                    if problems:
                        live.log(f'NEEDS A LISTEN {it.name}: {"; ".join(problems)}', 'warn')
                    wall = time.time() - start
                    rate = st['done'] / wall if wall else 0
                    live.set(done=st['done'], made=st['made'], retakes=st['retakes'], flagged=st['flagged'],
                             eta=round((total - st['done']) / rate) if rate else None,
                             speed=dict(lines_per_min=round(60 * rate, 1), secs_per_line=round(1 / rate, 1) if rate else None,
                                        audio_per_wall=round(st['audio'] / wall, 2) if wall else 0),
                             recent=([dict(name=it.name, text=it.text, secs=round(len(a) / SR, 1), gen=round(gen_s, 1),
                                           file=f'{it.name}.m4a', flag=bool(problems))] + live.s.get('recent', []))[:14])
                except Exception as e:
                    with state:
                        st['errors'] += 1
                    live.log(f'ERROR saving {it.name}: {e}', 'error')
                    live.set(errors=st['errors'])
                finally:
                    with state:
                        inflight[0] -= 1

        writers = [threading.Thread(target=writer, daemon=True) for _ in range(2)]
        for w in writers:
            w.start()
        pending = list(items)
        fails = 0
        try:
            while pending or not retakes.empty() or inflight[0] > 0:
                self.checkpoint()
                try:
                    it = retakes.get_nowait()
                except queue.Empty:
                    if not pending:
                        time.sleep(0.2)
                        continue
                    it = pending.pop(0)
                live.set(state=label, current=dict(name=it.name, text=it.text, attempt=it.attempt))
                who = it.name.split('/')[1] if it.name.startswith('cast/') else it.name.split('/')[0]
                live.log(f'{st["done"] + 1}/{total} {who}: {it.text}')
                t = time.perf_counter()
                try:
                    a = model.make(it.text, it.ref, it.seed, style=it.style)
                    fails = 0
                except Exception as e:
                    fails += 1
                    st['errors'] += 1
                    live.log(f'ERROR making {it.name}: {e}', 'error')
                    live.set(errors=st['errors'])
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
                work.put((it, a, gen_s))
                if st['done'] % 20 == 0:
                    live.set(gpu_mem=model.gpu_note())
        finally:
            for _ in writers:
                work.put(None)
            for w in writers:
                w.join()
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
        items = [Item(j.name, j.text, j.voice, j.key, E.stamp(j), j.attempt, heard.get(j.name, 0)) for j in todo]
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

    # ------------------------------------------------------------------ Cast: a voice for every person
    def actors(self) -> dict:
        return E.read_json(self.out / 'cast' / 'actors.json', {})

    def save_actors(self, a: dict) -> None:
        E.write_json(self.out / 'cast' / 'actors.json', a)

    def people(self) -> list[dict]:
        acts = self.actors()
        game = self.game_cast()
        res = []
        for c in self.cast_data().get('characters', []):
            if c.get('group') == 'shared' or c['id'] in NOT_CAST:
                continue
            a = acts.get(c['id'], {})
            own = [l for l in c.get('lines', []) if l.get('t')]
            made = sum(1 for l in own if (self.out / 'cast' / c['id'] / (l['k'] + '.m4a')).exists())
            reacts = [r for r in REACTIONS if (self.out / 'cast' / c['id'] / 'reaction' / (r + '.m4a')).exists()]
            res.append(dict(id=c['id'], name=c.get('name'), group=c.get('group'), bio=c.get('bio', ''), quote=c.get('quote', ''),
                            call=c.get('call') or c.get('where', ''), sex=c.get('sex', 'either'), slot=c.get('slot'),
                            lines=len(own), made=made, reactions=reacts, voice=a.get('voice'), desc=a.get('desc') or self.describe(c),
                            vsex=a.get('sex'), installed=game.get('slots', {}).get(game_slot(c)) == c['id'],
                            heard=sum(int(l.get('n') or 0) for l in own), verdict=a.get('verdict'), note=a.get('note') or '',
                            img=(REPO / 'packages/client/public/cast/img' / f'{c["id"]}.webp').exists(),
                            samples=[dict(t=l['t'], f=f'cast/{c["id"]}/{l["k"]}.m4a') for l in
                                     sorted(own, key=lambda l: -int(l.get('n') or 0))[:6]
                                     if (self.out / 'cast' / c['id'] / (l['k'] + '.m4a')).exists()][:4]))
        return res

    def describe(self, c: dict) -> str:
        """A starting description for a person's voice, from their bio. Eric edits it in the Cast tab."""
        sex = c.get('sex', 'either')
        who = {'m': 'man', 'f': 'woman'}.get(sex, random.Random(c['id']).choice(['man', 'woman']))
        age = random.Random(c['id'] + 'a').choice(['young', 'thirty-something', 'middle-aged', 'older'])
        tex = random.Random(c['id'] + 't').choice(['raspy', 'nasal', 'deep', 'bright', 'gravelly', 'breathy', 'reedy',
                                                    'warm', 'thin', 'booming'])
        bio = re.sub(r'\s+', ' ', (c.get('bio') or '').split('. The call:')[0])
        bio = ' '.join(x for x in re.split(r'(?<=[.!?])\s+', bio) if 'voice' not in x.lower())[:140]
        return f'A {age} {who} with a {tex} voice, American, natural and a little comic. {c.get("name", "")}: {bio}'

    def audition(self, pid: str, desc: str, sex: str, takes: int) -> None:
        """Design takes of a new voice from words alone (no voice clip), each saying the person's quote."""
        c = next((c for c in self.cast_data()['characters'] if c['id'] == pid), None)
        if not c:
            return
        model = self.voice()
        line = audition_line(c)
        d = self.out / 'cast' / pid / 'auditions'
        d.mkdir(parents=True, exist_ok=True)
        for i in range(takes):
            seed = random.randrange(2**31)
            self.live.set(state=f'auditioning a voice for {c.get("name")}', current=dict(name=pid, text=line, attempt=i))
            a = model.make(line, None, seed, style=desc)
            f = d / f'{seed}.wav'
            E.write_wav(f, a)
            self.live.log(f'Audition {i + 1}/{takes} for {c.get("name")} ({pid}), seed {seed}.')
            self.lab.insert(0, dict(id=f'{pid}:{seed}', kind='audition', person=pid, file=f'cast/{pid}/auditions/{seed}.wav',
                                    text=line, style=desc, seed=seed, secs=round(len(a) / SR, 1), sex=sex))
        self.live.set(state='auditions ready: pick one in the Cast tab', current=None)

    def pick_voice(self, pid: str, file: str, desc: str, sex: str) -> str:
        src = (self.out / file).resolve()
        if not src.is_relative_to(self.out.resolve()) or not src.exists():
            return 'That take is gone.'
        dst = self.out / 'cast' / pid / 'voice.wav'
        dst.parent.mkdir(parents=True, exist_ok=True)
        old = dst.read_bytes() if dst.exists() else b''
        shutil.copyfile(src, dst)
        acts = self.actors()
        keep = {k: v for k, v in acts.get(pid, {}).items() if k in ('redo', 'history', 'note')}
        acts[pid] = dict(keep, voice=str(dst.relative_to(self.out)).replace('\\', '/'), desc=desc,
                         sex=sex if sex in ('m', 'f') else 'm', picked=time.strftime('%Y-%m-%d %H:%M'),
                         seed=int(re.sub(r'\D', '', Path(file).stem) or 0) if 'auditions' in file else None)
        self.save_actors(acts)
        if old and old != dst.read_bytes():  # a new voice: the old takes no longer match
            for f in (self.out / 'cast' / pid).rglob('*.sig'):
                f.unlink()
        self.live.log(f'Voice picked for {pid}. Its lines will be made in this voice.')
        return ''

    def use_file(self, pid: str, path: str, sex: str) -> str:
        p = Path(path.strip().strip('"'))
        if not p.exists():
            return f'No file at {p}'
        dst = self.out / 'cast' / pid / 'auditions' / ('file-' + slug(p.stem) + '.wav')
        dst.parent.mkdir(parents=True, exist_ok=True)
        ff = shutil.which('ffmpeg')
        subprocess.run([ff, '-loglevel', 'error', '-y', '-i', str(p), '-ac', '1', '-ar', str(SR), '-t', '20', str(dst)],
                       check=True, creationflags=E.NO_WINDOW)
        return self.pick_voice(pid, str(dst.relative_to(self.out)), f'from {p.name}', sex)

    def cast_items(self, ids: list[str] | None, reactions: bool, sample: int = 0) -> list[Item]:
        """Clips still to make for people with a voice. sample=N: only their N most-heard lines and a scream."""
        acts = self.actors()
        items = []
        done_elsewhere = set(E.read_json(REPO / 'rent-skip.json', []))
        for c in self.cast_data().get('characters', []):
            pid = c['id']
            if (ids and pid not in ids) or not acts.get(pid, {}).get('voice') or pid in NOT_CAST:
                continue
            ref = self.out / acts[pid]['voice']
            if not ref.exists():
                continue
            rh = sha(ref.read_bytes())
            own = sorted(c.get('lines', []), key=lambda l: -int(l.get('n') or 0))
            for l in own[:sample] if sample else own:
                if not l.get('t') or '{' in l['t']:
                    continue
                name = f'cast/{pid}/{l["k"]}'
                sig = sha(f'{E.SETTINGS}|{rh}|{l["t"]}'.encode())
                if name in done_elsewhere or ((self.out / (name + '.m4a')).exists() and read_text(self.out / (name + '.sig')) == sig):
                    continue
                items.append(Item(name, l['t'], str(ref), pid + '/' + l['k'], sig, n=int(l.get('n') or 0)))
            if reactions:
                for r in (['scream'] if sample else REACTIONS):
                    name = f'cast/{pid}/reaction/{r}'
                    if name in done_elsewhere or (self.out / (name + '.m4a')).exists():
                        continue
                    p = PRESETS[r]
                    style = p['style'].replace('him', 'them')
                    items.append(Item(name, p['text'], str(ref), pid + '/' + r, sha(f'{rh}|{r}'.encode()), style=style,
                                      n=10**6))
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

    def auto_cast(self, ids: list[str] | None) -> None:
        """Give everyone without a voice one: design a voice from their bio and keep the first good take."""
        acts = self.actors()
        todo = [p for p in self.people() if not acts.get(p['id'], {}).get('voice')
                and (not ids or p['id'] in ids)]
        self.live.log(f'Auto-cast: designing a voice for {len(todo)} people (about 10-20 s each). '
                      'Listen afterwards and redo any you dislike.')
        model = self.voice()
        checker = E.Checker(self.live, False)
        for k, p in enumerate(todo):
            self.checkpoint()
            line = audition_line(next(c for c in self.cast_data()['characters'] if c['id'] == p['id']))
            self.live.set(state='auto-cast', current=dict(name=p['id'], text=line, attempt=0), total=len(todo), done=k)
            for tries in range(3):
                seed = zlib.crc32((p['id'] + str(tries) + 'r' * acts.get(p['id'], {}).get('redo', 0)).encode())
                a = model.make(line, None, seed, style=acts.get(p['id'], {}).get('desc') or p['desc'])
                if not checker.check(a, line):
                    break
            d = self.out / 'cast' / p['id'] / 'auditions'
            d.mkdir(parents=True, exist_ok=True)
            E.write_wav(d / f'{seed}.wav', a)
            desc = acts.get(p['id'], {}).get('desc') or p['desc']
            vs = p['sex'] if p['sex'] in ('m', 'f') else ('f' if ' woman ' in desc else 'm')
            self.pick_voice(p['id'], f'cast/{p["id"]}/auditions/{seed}.wav', desc, vs)
            self.live.log(f'{k + 1}/{len(todo)} {p["name"]} ({p["id"]}): voice designed.')
        self.live.set(state='auto-cast done', current=None, done=len(todo))

    def sample_everyone(self, n: int) -> None:
        """Casting session: a voice for everyone without one, then N of their most-heard lines and a scream."""
        self.auto_cast(None)
        ids = [p['id'] for p in self.people() if p['voice'] and not p.get('verdict')]
        self.live.log(f'Sample: {n} lines and a scream for {len(ids)} people. Review them in the Cast tab.')
        self.run_cast(ids, True, None, sample=n)

    def verdict(self, pid: str, v: str, note: str = '') -> None:
        """Eric's Love / Redo, with his words. Every pick is kept in the person's history and written to
        review.json, which Send puts in the repo so Claude can read what he meant and write a better voice prompt."""
        acts = self.actors()
        a = acts.setdefault(pid, {})
        note = (note or '').strip()
        a.setdefault('history', []).append(dict(when=time.strftime('%Y-%m-%d %H:%M'), verdict=v or 'clear',
                                                note=note, desc=a.get('desc'), seed=a.get('seed')))
        a['note'] = note
        if v == 'redo':  # a new voice next time: forget this one and its takes
            if note:  # his words go straight into the voice description for the next try
                a['desc'] = redo_prompt(a.get('desc') or self.describe(self.char(pid)), note)
            a.update(redo=a.get('redo', 0) + 1, voice=None, verdict=None)
            root = self.out / 'cast' / pid
            for f in list(root.rglob('*')) if root.exists() else []:
                if f.is_file() and 'auditions' not in f.parts:
                    f.unlink()
            self.live.log(f'{pid}: voice dropped. "Sample everyone" designs a new one'
                          + (f' using your note: "{note}".' if note else '.'))
        else:
            a['verdict'] = v or None
        self.save_actors(acts)
        self.review()

    def char(self, pid: str) -> dict:
        return next((c for c in self.cast_data().get('characters', []) if c['id'] == pid), {'id': pid})

    def review(self) -> dict:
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
        E.write_json(self.out / 'cast' / 'review.json', doc)
        return doc

    def install_cast(self) -> tuple[int, int, list[str]]:
        """Copy every person's finished takes into the game and bind their slot. A line a person has no take
        of yet keeps playing in the shared voice; Eric's own screams play where a person has no scream yet."""
        acts = self.actors()
        flagged = E.read_json(self.out / 'flagged.json', {})
        target = REPO / 'content/voices/cast.json'
        cast = E.read_json(target, {'slots': {}, 'seconds': {}})
        cast.setdefault('sexes', {})
        public = REPO / 'packages/client/public/voice/cast'
        people = files = 0
        skipped = []
        for c in self.cast_data().get('characters', []):
            pid, slot = c['id'], game_slot(c)
            if not acts.get(pid, {}).get('voice') or pid in NOT_CAST or not slot:
                continue
            root = self.out / 'cast' / pid
            got = 0
            for m4a in root.rglob('*.m4a'):
                rel = m4a.relative_to(root).with_suffix('').as_posix()  # "<role>/<key>" or "reaction/<cue>"
                if 'auditions' in rel or f'cast/{pid}/{rel}' in flagged:
                    continue
                key = f'{pid}/{rel}'
                dst = public / (key + '.m4a')
                dst.parent.mkdir(parents=True, exist_ok=True)
                if not dst.exists() or dst.read_bytes() != m4a.read_bytes():
                    shutil.copyfile(m4a, dst)
                    files += 1
                cast['seconds'][key] = self.length(m4a)
                got += 1
            if got:
                cast['slots'][slot] = pid
                cast['sexes'][pid] = acts[pid].get('sex', 'm')
                people += 1
            else:
                skipped.append(pid)
        cast['slots'] = dict(sorted(cast['slots'].items()))
        cast['seconds'] = dict(sorted(cast['seconds'].items()))
        cast['sexes'] = dict(sorted(cast['sexes'].items()))
        target.write_text(json.dumps(cast, indent=2) + '\n', encoding='utf8')
        return people, files, skipped

    # ------------------------------------------------------------------ Lab
    def lab_make(self, ref: str | None, text: str, style: str, takes: int, steps: int, cfg: float, kind: str) -> None:
        model = self.voice()
        d = self.out / 'lab'
        for i in range(takes):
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
            self.live.log(f'Lab take {i + 1}/{takes}: {round(len(a) / SR, 1)} s of audio in {gen:.1f} s.')
        if not self.task:
            self.live.set(state='ready', current=None)

    def ref_path(self, ref: str | None):
        if not ref or ref == 'designed':
            return None
        if ref in E.VOICES + ['dispatch']:
            return ref
        if ref.startswith('person:'):
            a = self.actors().get(ref[7:])
            return str(self.out / a['voice']) if a else None
        p = self.out / 'voices' / f'{ref}.wav'
        return str(p) if p.exists() else None

    def voice_choices(self) -> list[dict]:
        ch = [dict(id=v, label=f'Game voice: {v}') for v in E.VOICES + ['dispatch']]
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
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
            E.to_m4a(dst, dst.with_suffix('.m4a'))
            self.live.log(f'Kept as {person}\'s {cue}. "Send" puts it in the game.')
            return ''
        if as_name:  # a new reusable voice
            dst = self.out / 'voices' / f'{slug(as_name)}.wav'
            dst.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(src, dst)
            self.live.log(f'Saved voice "{slug(as_name)}": it is in every voice list now.')
            return ''
        dst = self.out / 'keepers' / src.name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, dst)
        self.live.log(f'Kept {dst}')
        return ''

    # ------------------------------------------------------------------ Speed test
    def speed_test(self, modes: list[str], per_voice: int) -> None:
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
        res = {}
        keep = dict(self.settings)
        gold = self.out / 'speedtest'
        shutil.rmtree(gold, ignore_errors=True)
        try:
            for m in modes:
                self.settings['precision'], self.settings['graphs'] = order[m]
                model = self.voice()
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
        finally:
            self.settings.update(precision=keep['precision'], graphs=keep['graphs'])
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
        skip += [i for i in self.done_cast_names()]
        dest = self.out / 'rent' / f'paid-leave-voices-{time.strftime("%Y%m%d-%H%M")}.zip'
        dest.parent.mkdir(parents=True, exist_ok=True)
        refs = E.VOX / 'GameBatch' / 'references'
        with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as z:
            for f in ('voice-engine/engine.py', 'voice-engine/dashboard.html', 'voice-studio/studio.py',
                      'voice-studio/studio.html', 'voice-studio/rent-setup.sh'):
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

    def done_cast_names(self) -> list[str]:
        return [m.relative_to(self.out).with_suffix('').as_posix() for m in (self.out / 'cast').rglob('*.m4a')]

    def results_zip(self) -> Path:
        """Everything made here, small: m4a clips, proofs, the listen list, and each clip's length."""
        import zipfile
        import soundfile as sf
        dest = self.out / 'results.zip'
        lengths = {}
        with zipfile.ZipFile(dest, 'w', zipfile.ZIP_STORED) as z:
            for m in self.out.rglob('*.m4a'):
                rel = m.relative_to(self.out).with_suffix('').as_posix()
                if rel.startswith(('rent/', 'speedtest/', 'golden/')):
                    continue
                z.write(m, rel + '.m4a')
                for ext in ('.sig',):
                    if m.with_suffix(ext).exists():
                        z.write(m.with_suffix(ext), rel + ext)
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
                if name.startswith('rented-') or name == 'lengths.json' or '..' in name or name.startswith('/'):
                    continue
                dst = self.out / name
                dst.parent.mkdir(parents=True, exist_ok=True)
                with z.open(info) as src, open(dst, 'wb') as f:
                    shutil.copyfileobj(src, f)
                n += name.endswith('.m4a')
            lengths = E.read_json(self.out / 'lengths.json', {})
            lengths.update(json.loads(z.read('lengths.json')))
            E.write_json(self.out / 'lengths.json', lengths)
            for f in ('flagged.json', 'attempts.json', 'kept.json'):
                if 'rented-' + f in z.namelist():
                    mine = E.read_json(self.out / f, {})
                    mine.update(json.loads(z.read('rented-' + f)))
                    E.write_json(self.out / f, mine)
        live.log(f'Brought back {n} clips from the rented machine. Next: check Listen, then Send.')
        live.set(state=f'brought back {n} clips')

    def length(self, m4a: Path) -> float:
        wav = m4a.with_suffix('.wav')
        if wav.exists():
            import soundfile as sf
            return round(sf.info(str(wav)).duration, 4)
        rel = m4a.relative_to(self.out).with_suffix('').as_posix()
        got = E.read_json(self.out / 'lengths.json', {}).get(rel)
        if got:
            return got
        r = subprocess.run([shutil.which('ffprobe') or 'ffprobe', '-v', 'error', '-show_entries', 'format=duration',
                            '-of', 'csv=p=0', str(m4a)], capture_output=True, text=True, creationflags=E.NO_WINDOW)
        try:
            return round(float(r.stdout.strip()), 4)
        except ValueError:
            return 1.0

    # ------------------------------------------------------------------ Send
    def send(self, cast_too: bool, prune: bool = True) -> None:
        """Role clips (engine "send") plus, on the new voices branch, every person's own voice, and the
        Kokoro version of every line VoxCPM now voices removed (VoxCPM already wins; this drops the dead copy)."""
        live = self.live
        args = self.args()
        args.save = True

        def before():
            if cast_too:
                people, files, skipped = self.install_cast()
                live.log(f"People's own voices: {people} people bound to their voice, {files} new clips copied in.")
                if skipped:
                    live.log(f'{len(skipped)} people have a voice picked but no lines made yet; they keep the shared voice.')
            rv = self.review()
            if rv['people']:
                E.write_json(REPO / 'content/voices/cast-review.json', rv)
                live.log(f"Your notes on {len(rv['people'])} voices go along too, so Claude can read them.")
            if prune:
                gone = prune_kokoro()
                live.log(f'Removed {gone} Kokoro clips that a VoxCPM clip replaces. Lines VoxCPM has not made yet keep '
                         'Kokoro as a stand-in.')
        args.before = before
        E.send(args, live)
        live.set(state='sent (see the log)')


def game_slot(c: dict) -> str | None:
    """The game's slot for a person. The nine traffic-stop drivers share one body, so each type's voice is
    bound by personality: "traffic-stop/driver#stoner" (suspectSlot in packages/shared/src/voiceCast.ts)."""
    slot = c.get('slot')
    return f'{slot}#{c["id"][2:]}' if slot == 'traffic-stop/driver' and c['id'].startswith('p-') else slot


def redo_prompt(desc: str, note: str) -> str:
    """Put Eric's correction at the front of the voice description. If it names an age or sex, it replaces the
    first sentence (the guessed age, sex and texture) so the prompt does not argue with itself."""
    first, _, rest = desc.partition('. ')
    if re.search(r'\d|\b(old|older|young|younger|kid|teen|man|woman|guy|girl|lady|male|female|age)\b', note, re.I) \
            and re.match(r'A (young|thirty-something|middle-aged|older) ', first):
        desc = rest
    note = note.strip().rstrip('.')
    return f'{note[:1].upper()}{note[1:]}. {desc}'.strip()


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
                s.update(task=st.task, settings=st.settings, fake=st.fake, out=str(out), queued=st.quick.qsize(),
                         rented=bool(token), os=os.name)
                return self.reply(200, s)
            if path == '/api/lab':
                return self.reply(200, dict(takes=st.lab, presets=PRESETS, voices=st.voice_choices()))
            if path == '/api/people':
                return self.reply(200, dict(people=st.people(), reactions=REACTIONS))
            if path == '/api/review':
                return self.reply(200, st.review())
            if path == '/api/flagged':
                return self.reply(200, E.read_json(out / 'flagged.json', {}))
            if path == '/api/speed':
                return self.reply(200, E.read_json(out / 'speedtest' / 'result.json', {}))
            if path == '/api/plan':
                items = st.plan_make(live=Quiet())  # only counting: must not touch a running job's progress
                by = {}
                for i in items:
                    v = i.name.split('/')[0]
                    by[v] = by.get(v, 0) + 1
                cast_left = len(st.cast_items(None, True))
                return self.reply(200, dict(make=len(items), by=by, heard=sum(1 for i in items if i.n), cast_left=cast_left))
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
            n = int(self.headers.get('Content-Length') or 0)
            name = urlparse(self.path).path.strip('/').removeprefix('api/')
            if name == 'bring-back':  # the results zip, uploaded from the page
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
                return self.reply(200, dict(ok=not err, error=err))
            b = json.loads(self.rfile.read(n) or b'{}') if n else {}
            st.ping = time.time()
            err = ''
            if name == 'settings':
                for k in ('precision', 'graphs', 'order', 'words', 'voices'):
                    if k in b:
                        st.settings[k] = b[k]
                E.write_json(out / 'studio-settings.json', st.settings)
                st.live.log(f'Settings: {"Turbo (fp16)" if st.settings["precision"] == "fp16" else "Standard"}'
                            f'{" + graphs" if st.settings["graphs"] else ""}, order {st.settings["order"]}, '
                            f'word check {"on" if st.settings["words"] else "off"}. Takes effect on the next clip.')
            elif name == 'make':
                lim = int(b.get('limit') or 0) or None
                err = st.start('making game lines', lambda: st.run_make(lim))
            elif name == 'cast-make':
                lim = int(b.get('limit') or 0) or None
                ids = b.get('ids') or ([p['id'] for p in st.people() if p['verdict'] == 'love'] if b.get('loved') else None)
                err = st.start('making people\'s own voices', lambda: st.run_cast(ids, bool(b.get('reactions', True)), lim))
            elif name == 'sample':
                err = st.start('sample everyone', lambda: st.sample_everyone(int(b.get('n', 3))))
            elif name == 'verdict':
                st.verdict(b['id'], b.get('v', ''), b.get('note', ''))
            elif name == 'auto-cast':
                err = st.start('auto-cast', lambda: st.auto_cast(b.get('ids') or None))
            elif name == 'audition':
                st.quick.put(lambda: st.audition(b['id'], b.get('desc', ''), b.get('sex', 'm'), int(b.get('takes', 3))))
            elif name == 'pick-voice':
                err = st.pick_voice(b['id'], b['file'], b.get('desc', ''), b.get('sex', 'm'))
            elif name == 'voice-file':
                err = st.use_file(b['id'], b.get('path', ''), b.get('sex', 'm'))
            elif name == 'lab':
                st.quick.put(lambda: st.lab_make(b.get('ref'), b.get('text', ''), b.get('style', ''), max(1, min(12, int(b.get('takes', 4)))),
                                                 max(4, min(30, int(b.get('steps', E.STEPS)))), float(b.get('cfg', E.CFG)), b.get('kind', '')))
            elif name == 'keep':
                err = st.keep(b.get('file', ''), b.get('as_name', ''), b.get('person', ''), b.get('cue', ''))
            elif name == 'speed':
                err = st.start('speed test', lambda: st.speed_test(b.get('modes') or ['Standard', 'Turbo'], int(b.get('per_voice', 3))))
            elif name == 'blind':
                E.write_json(out / 'speedtest' / 'blind.json', b)
                st.live.log(f'Blind listen saved: {b.get("summary", "")}')
            elif name == 'pack':
                err = st.start('packing for a rented graphics card', st.pack)
            elif name == 'send':
                err = st.start('sending to the game', lambda: st.send(bool(b.get('cast', True)), bool(b.get('prune', True))))
            elif name == 'pause':
                st.pause_ev.set()
            elif name == 'resume':
                st.pause_ev.clear()
            elif name == 'stop':
                st.stop_ev.set()
                st.pause_ev.clear()
            elif name in ('flag-keep', 'flag-redo'):
                E.review(out, b, name == 'flag-keep')
            elif name == 'open':
                target = out / (b.get('sub') or '')
                if os.name == 'nt' and target.exists():
                    os.startfile(target)  # type: ignore[attr-defined]
            elif name == 'quit':
                st.stop_ev.set()
                threading.Timer(0.5, lambda: os._exit(0)).start()
            else:
                return self.reply(404, {})
            self.reply(200, dict(ok=not err, error=err))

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
            idle = not st.task and st.long.empty() and st.quick.empty()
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
