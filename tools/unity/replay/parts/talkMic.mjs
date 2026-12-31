// Mic mode as a whole (mic.ts with the real capture.ts and offline.ts under it): long scripts of keys, sound, answers and
// interruptions. Each thing that happens is a case's step; after each, what was asked of the browser and what the screen shows.
import { pinned, put } from '../kit.mjs';
import {
  FakeWorker,
  Recognition,
  about,
  answer,
  clipSays,
  mic as microphone,
  pass,
  resetClock,
  resetMic,
  say,
  settle,
  sound,
  speech,
  taken,
} from '../talk/fakes.mjs';
import { ACTIONS, ALIASES, ALL, EXAMPLES, dice, slip } from '../talk/words.mjs';
// Only now, or the stand-ins come too late.
const { createMic } = await import('../../../../packages/client/src/mic/mic.ts');
pinned(
  'client/src/mic/mic.ts',
  'client/src/mic/capture.ts',
  'client/src/mic/offline.ts',
  'client/src/mic/intent.ts',
  'client/src/voiceCommands.ts',
);

const met = {};
const seen = (k) => (met[k] = (met[k] ?? 0) + 1);

async function game(name, seed, how) {
  const r = dice(seed);
  resetClock();
  resetMic(how.rate, how.worklet, how.here);
  taken();
  speech.all = [];
  speech.broken = false;
  FakeWorker.all = [];
  globalThis.Worker = how.worker ? FakeWorker : undefined;
  globalThis.SpeechRecognition = how.speech ? Recognition : undefined;
  const on = {};
  globalThis.window = { addEventListener: (type, f) => (on[type] = f) };
  const is = {
    enabled: true,
    blocked: false,
    session: 1,
    key: 'KeyN',
    listener: how.listener,
    allowed: null,
    item: null,
    store: true,
    sync: null,
  };
  globalThis.localStorage = {
    getItem(k) {
      if (!is.store) throw Error('private');
      say('get', k);
      return is.item;
    },
    setItem(k, v) {
      say('set', k, v);
      is.item = v;
    },
  };
  const local = [];
  const m = createMic({
    context: (s) => (s === 'go on' ? 'ask:check:listen' : null),
    session: () => is.session,
    enabled: () => is.enabled,
    key: () => is.key,
    allowed: (a) => !is.allowed || is.allowed.includes(a),
    label: (a) => 'say ' + a,
    act: (a, clip, heard) => {
      say('act', a, '|', about(clip), '|', heard);
    },
    blocked: () => is.blocked,
    ...(how.listener ? { listener: () => is.listener } : {}),
  });
  const recognize = (clip, signal) => {
    say('local gets', about(clip));
    signal.addEventListener('abort', () => say('local aborted'));
    if (is.sync === 'throw') throw Error('broken');
    if (is.sync !== null) return is.sync;
    return new Promise((yes, no) => local.push({ yes, no }));
  };
  const lastWorker = () => FakeWorker.all.at(-1);
  const does = {
    pass: (ms) => pass(ms),
    update: (dt) => m.update(dt),
    down: (code, repeat, typing) =>
      on.keydown({
        code,
        repeat,
        target: typing
          ? { tagName: r.of(['INPUT', 'TEXTAREA', 'SELECT']) }
          : r.of([null, { tagName: 'BODY' }]),
      }),
    up: (code) => on.keyup({ code }),
    blur: () => on.blur(),
    scroll: (d) => void say('scroll', m.scroll(d)),
    set: (k, v) => void (is[k] = v),
    broken: (v) => void (speech.broken = v),
    answer,
    sound,
    result: (i, from, results) => speech.all[i].result(from, results),
    end: (i) => speech.all[i].onend?.(),
    error: (i, error) => speech.all[i].onerror?.({ error }),
    worker: (data) => lastWorker()?.onmessage?.({ data }),
    workerDies: () => lastWorker()?.onerror?.(),
    local: (yes) => m.setLocalRecognizer(yes ? recognize : undefined),
    localSays: (text) => {
      const p = local.shift();
      if (text === null) p?.no(Error('no'));
      else p?.yes(text);
    },
    external: (yes) => m.setExternalInput(yes),
    accept: (text, clip) =>
      m.acceptTranscript(text, clip ? { samples: new Float32Array(9600), rate: 16000, seconds: 0.6 } : null),
    hear: (text, clip) =>
      m._hear(text, clip ? { samples: new Float32Array(9600), rate: 16000, seconds: 0.6 } : null),
    open: () => void m.open().then((ok) => say('open', ok)),
    close: () => m.close(),
  };
  const steps = [];
  const out = [];
  async function go(what, ...a) {
    steps.push([what, ...a]);
    await does[what](...a);
    await settle();
    const h = m.hud();
    for (const k of ['what', 'quiet', 'thinking', 'reported', 'holding']) if (h[k]) seen(k);
    if (h.menu) seen('menu');
    if (h.chip) seen('chip');
    if (h.problem) seen(h.problem);
    if (h.loading !== undefined) seen('loading');
    seen('route ' + m.route);
    const log = taken();
    for (const l of log)
      seen(
        '- ' +
          l
            .replace(/^(recognizer) \d+/, '$1')
            .replace(/^microphone \d+/, 'mic')
            .split(/[ :]/)
            .slice(0, 2)
            .join(' '),
      );
    out.push({
      log,
      h,
      route: m.route,
      capture: m.captureState,
      level: m.level,
      menuOpen: m.menuOpen,
      supported: m.supported,
      clip: clipSays(),
    });
  }

  const block = how.worklet ? 128 : 2048;
  // Half a letter does not come through the file with the cases.
  const words = () => some().toWellFormed();
  const some = () => {
    const x = r();
    if (x < 0.06) return 'go on';
    if (x < 0.12) return r.of(['', ' ', '\ufeff', '\u0085', '\n\t']);
    if (x < 0.2) return ` ${r.of(EXAMPLES)}\u00a0\ufeff`;
    if (x < 0.55) return slip(r.of(EXAMPLES), r);
    if (x < 0.6) return r.of(ALIASES);
    if (x < 0.75)
      return r.of([
        'hands uh please',
        'uh the cars purple',
        'under a rest',
        'turn off engine',
        'calm sir down now',
        'the car engine wheel',
        'license car hands',
      ]);
    return slip(r.of(ALL), r);
  };
  const frames = async (n) => {
    for (let i = 0; i < n; i++) {
      await go('pass', r.of([8, 16, 17, 33]));
      await go('update', r.of([1 / 60, 1 / 30, 0.1]));
    }
  };
  /** Something in between. */
  const odd = async () => {
    const x = r.int(26);
    if (x === 0) await go('blur');
    else if (x === 1) await go('down', 'Backspace', false, r() < 0.3);
    else if (x === 2) await go('scroll', r.of([1, -1, 0, 120]));
    else if (x === 3) {
      await go('set', 'blocked', true);
      if (r() < 0.5) await go('update', 0.016);
      await go('set', 'blocked', false);
    } else if (x === 4) await go('set', 'session', is.session + 1);
    else if (x === 5) {
      await go('set', 'enabled', false);
      if (r() < 0.6) await go('update', 0.016);
      await go('set', 'enabled', true);
    } else if (x === 6) await go('set', 'allowed', r() < 0.4 ? null : ACTIONS.filter(() => r() < 0.6));
    else if (x === 7 && how.listener) await go('set', 'listener', r.of(['offline', 'browser']));
    else if (x === 8) await go('down', is.key, true, false);
    else if (x === 9) await go('down', is.key, false, r() < 0.5);
    else if (x === 10) await go('accept', words(), r() < 0.5);
    else if (x === 11) await go('hear', words(), r() < 0.5);
    else if (x === 12 && r() < 0.4) await go('close');
    else if (x === 13) await go('open');
    else if (x === 14) await go('broken', r() < 0.4);
    else if (x === 15 && speech.all.length) await go('end', r.int(speech.all.length));
    else if (x === 16 && speech.all.length) await go('error', speech.all.length - 1, 'no-speech');
    else if (x === 17 && r() < 0.3) await go('local', r() < 0.6);
    else if (x === 18 && r() < 0.3) await go('external', r() < 0.4);
    else if (x === 19) await go('localSays', r.of([null, words()]));
    else if (x === 20) await go('set', 'key', r.of(['KeyN', 'KeyV', 'KeyN']));
    else if (x === 21) await go('set', 'store', r() < 0.7);
    else if (x === 22)
      await go(
        'set',
        'item',
        r.of([
          null,
          '[]',
          'null',
          '{',
          '"x"',
          '{"push":1}',
          '[1,{"a":[1.5e-7,"\\u2028é"]},null]',
          JSON.stringify(Array.from({ length: 53 }, (_, i) => i)),
        ]),
      );
    else if (x === 23)
      await go(
        'worker',
        r.of([
          { type: 'progress' },
          { type: 'progress', pct: 140 },
          { type: 'heard', id: 999, text: 'x' },
          { type: 'ready' },
          { type: 'heard' },
        ]),
      );
    else if (x === 24 && r() < 0.15)
      await go(...r.of([['workerDies'], ['worker', { type: 'failed', id: 1, why: 'x' }]]));
    else if (x === 25)
      await go('set', 'sync', r.of([null, null, null, 'throw', 'go on', 'show me your hands', '']));
  };
  const maybe = async (p) => {
    if (r() < p) await odd();
  };

  await go('update', 0.016);
  if (r() < 0.8) {
    await go('worker', { type: 'progress', pct: r.int(120) });
    await go('worker', { type: 'progress', pct: 12.5 });
  }
  if (how.local) await go('local', true);
  const readyAt = r.int(3);
  for (let turn = 0; turn < how.turns; turn++) {
    if (turn === readyAt) await go('worker', { type: 'ready' });
    await maybe(0.5);
    await go('down', is.key, false, false);
    await maybe(0.1);
    if (microphone.asked.length)
      await go(
        'answer',
        r() < how.yes ? 'yes' : r.of(['NotFoundError', 'NotAllowedError', 'OverconstrainedError']),
      );
    await maybe(0.1);
    // A tap, a word, a sentence, or a whole speech.
    const long = r.of([40, 219, 220, 400, 900, 900, 1500, 9500]);
    const amp = r.of([0, 0.002, 0.017, 0.03, 0.2, 0.4, 0.4, 0.4]);
    await go('sound', amp, block, Math.max(1, Math.round(((long / 1000) * how.rate) / block)));
    if (speech.all.length && r() < 0.8) {
      const i = speech.all.length - 1;
      const w = words();
      if (r() < 0.5) await go('result', i, 0, [[false, w.slice(0, 5)]]);
      await go(
        'result',
        i,
        0,
        r.of([
          [[true, w]],
          [[true, words(), w, words()]],
          [[true]],
          [
            [true, w],
            [true, words()],
          ],
          [],
        ]),
      );
    }
    await go('pass', long);
    await go('update', 0.016);
    await maybe(0.15);
    await go('up', r() < 0.95 ? is.key : 'KeyQ');
    await maybe(0.15);
    const late = r();
    await go('pass', late < 0.7 ? r.int(400) : late < 0.85 ? 1000 : 2600);
    if (r() < 0.7 && speech.all.length) await go('end', speech.all.length - 1);
    const w = lastWorker();
    if (w?.last && r() < 0.95) await go('worker', { type: 'heard', id: w.last, text: words() });
    if (local.length && r() < 0.9) await go('localSays', r() < 0.1 ? null : words());
    await go('pass', 1000);
    await frames(1 + r.int(3));
    // The menu: another one, a tap for yes, or let it go by.
    if (m.menuOpen) {
      if (r() < 0.6) await go('scroll', r.of([1, -1, 3]));
      if (r() < 0.6) {
        await go('down', is.key, false, false);
        await go('pass', 60);
        await maybe(0.1);
        await go('up', is.key);
      } else for (let i = 0; i < 5; i++) await go('update', 0.9);
    }
    if (r() < 0.15) await go('down', 'Backspace', false, false);
    if (r() < 0.2) await go('update', r.of([0.5, 2, 9]));
  }
  await go('close');
  put(name, { ...how, steps }, out);
  return steps.length;
}

let steps = 0;
for (let seed = 1; seed <= 220; seed++) {
  const r = dice(seed * 7919);
  const how = {
    rate: r.of([48000, 48000, 44100, 16000, 8000]),
    worklet: r() < 0.7,
    here: r() < 0.96,
    worker: r() < 0.93,
    speech: r() < 0.4,
    listener: r.of([null, 'offline', 'offline', 'browser']),
    yes: r.of([1, 1, 1, 0.9, 0.5]),
    local: r() < 0.25,
    turns: 10,
  };
  steps += await game('game ' + seed, seed, how);
}
console.log(`${steps} steps; ${JSON.stringify(met)}`);
