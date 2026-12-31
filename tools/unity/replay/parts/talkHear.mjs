// Who turns speech into words: the listener (offline.ts), its worker (listenWorker.ts, with a made-up model) and voice control
// (voiceCommands.ts), also with the listener in the place of the browser's own speech recognition.
import { pinned, put } from '../kit.mjs';
import { FakeWorker, Recognition, pass, resetClock, say, settle, speech, taken } from '../talk/fakes.mjs';
import { ALL, EXAMPLES, dice, slip } from '../talk/words.mjs';
const { createOfflineListener } = await import('../../../../packages/client/src/mic/offline.ts');
const { createVoiceCommands, voiceSupported } =
  await import('../../../../packages/client/src/voiceCommands.ts');
pinned('client/src/mic/offline.ts', 'client/src/mic/listenWorker.ts', 'client/src/voiceCommands.ts');

const r = dice(9);
const clip = (n) => ({ samples: new Float32Array(n).fill(0.2), rate: 16000, seconds: n / 16000 });

// ---- The listener ----
for (let seed = 1; seed <= 120; seed++) {
  taken();
  FakeWorker.all = [];
  const make = seed % 15 === 0 ? 'none' : seed % 15 === 1 ? 'throws' : 'works';
  globalThis.Worker = make === 'none' ? undefined : make === 'works' ? FakeWorker : class { constructor() { throw Error('no'); } }; // prettier-ignore
  const l = createOfflineListener();
  const steps = [];
  const out = [];
  let asked = 0;
  for (let i = 0; i < 30; i++) {
    const id = 1 + r.int(asked + 2);
    const s = r.of([
      ['warm'], ['hear', r.int(5000)], ['hear', 16000], ['hear', 8000], ['news', { type: 'ready' }],
      ['news', r.of([{ type: 'progress', pct: r() * 130 }, { type: 'progress' }, { type: 'progress', pct: r.int(60) }])],
      ['news', { type: 'heard', id, text: r.of(ALL).toWellFormed() }], ['news', { type: 'heard', id, text: 'yes' }], ['news', { type: 'heard', id }], ['news', { type: 'odd' }],
      ...(r() < 0.15 ? [['news', { type: 'failed', id, why: 'x' }], ['dies']] : []),
    ]); // prettier-ignore
    steps.push(s);
    if (s[0] === 'warm') l.warm();
    else if (s[0] === 'hear') {
      const n = ++asked;
      void l.hear(clip(s[1])).then((t) => say(`answer ${n}: ${t}`));
    } else if (s[0] === 'news') FakeWorker.all[0]?.onmessage?.({ data: s[1] });
    else FakeWorker.all[0]?.onerror?.();
    await settle();
    out.push({ log: taken(), state: l.state, progress: l.progress });
  }
  put('listener ' + seed, { make, steps }, out);
}

// ---- Its worker ----
// A model for each time it is asked for: how far its files are, whether it comes, and what it hears (by the first sample).
let models = [];
globalThis.fakePipeline = async (task, model, how) => {
  if (
    task !== 'automatic-speech-recognition' ||
    model !== 'onnx-community/moonshine-tiny-ONNX' ||
    how.dtype !== 'q8'
  )
    throw Error('another model');
  const m = models.shift();
  for (const p of m.progress) how.progress_callback(p);
  how.progress_callback({ status: 'done', file: 'x' });
  if (m.fails !== null) throw Error(m.fails);
  return async (pcm) => {
    const said = m.says[pcm[0]];
    if (said.fails !== undefined) throw Error(said.fails);
    return said.list ? [{ text: said.text }] : { text: said.text };
  };
};
for (let seed = 1; seed <= 60; seed++) {
  const news = [];
  globalThis.self = { postMessage: (m) => news.push(m) };
  await import('../../../../packages/client/src/mic/listenWorker.ts?' + seed);
  const plan = Array.from({ length: 30 }, () => ({
    progress: Array.from({ length: r.int(8) }, () => ({
      status: r() < 0.9 ? 'progress' : 'initiate',
      file: r.of(['a', 'b', 'c', 'd', 'e']),
      progress: r() * 100,
    })),
    fails: r() < 0.3 ? r.of(['no internet', 'x'.repeat(300), '']) : null,
    says: Array.from({ length: 5 }, () =>
      r() < 0.12
        ? { fails: 'broken' }
        : {
            text: r.of([
              ' Stop! ',
              '\ufeffHands up.\u0085',
              '',
              'Turn off the engine.',
              r.of(ALL).toWellFormed(),
            ]),
            list: r() < 0.3,
          },
    ),
  }));
  models = [...plan];
  const batches = [];
  const out = [];
  for (let b = 0, id = 1; b < 8; b++) {
    // What is sent together waits for the same model. "Get ready" goes first, as the listener does it.
    const batch = [
      ...Array.from({ length: r.int(3) }, () => ({ id: -1 })),
      ...Array.from({ length: 1 + r.int(3) }, () => ({ id: id++, first: r.int(5) })),
    ];
    batches.push(batch);
    for (const m of batch)
      void globalThis.self.onmessage({
        data: m.id < 0 ? { type: 'load' } : { type: 'hear', id: m.id, samples: Float32Array.of(m.first, 0) },
      });
    while (news.filter((n) => n.type !== 'progress').length < batch.length) await settle();
    out.push(news.splice(0));
  }
  put('worker ' + seed, { plan, batches }, out);
}

// ---- Voice control ----
const start = (Ctor) => {
  resetClock();
  taken();
  speech.all = [];
  speech.broken = false;
  globalThis.SpeechRecognition = Ctor;
  return createVoiceCommands((h) => say(`heard at ${h.at}: ${h.text} = ${h.action}`));
};
for (let seed = 1; seed <= 100; seed++) {
  const has = seed % 20 !== 0;
  const v = start(has ? Recognition : undefined);
  if (voiceSupported() !== has) throw Error('supported');
  const steps = [];
  const out = [];
  for (let i = 0; i < 50; i++) {
    const all = speech.all.length;
    const who = r() < 0.8 ? all - 1 : r.int(Math.max(1, all));
    const w = () => (r() < 0.15 ? r.of(['', ' ', '\ufeff', '\u0085']) : slip(r.of(ALL), r)).toWellFormed();
    const s = r.of([
      ['want', true], ['want', true], ['want', false], ['pass', r.of([16, 249, 250, 251, 600])], ['pass', 250], ['broken', r() < 0.2],
      ...(all && who >= 0 ? [['result', who, 0, [[true, w()]]], ['result', who, r.int(3), [[true, w()], [r() < 0.5, w(), w()], [true, w()]]], ['result', who, 0, [[true]]], ['end', who], ['end', who], ['error', who, r.of(['no-speech', 'aborted', 'network'])]] : []),
      ...(all && r() < 0.03 ? [['error', who, r.of(['not-allowed', 'service-not-allowed'])]] : []),
    ]); // prettier-ignore
    steps.push(s);
    let thrown = null;
    try {
      if (s[0] === 'want') v.want(s[1]);
      else if (s[0] === 'pass') await pass(s[1]);
      else if (s[0] === 'broken') speech.broken = s[1];
      else if (s[0] === 'result') speech.all[s[1]].result(s[2], s[3]);
      else if (s[0] === 'end') speech.all[s[1]].onend();
      else speech.all[s[1]].onerror({ error: s[2] });
    } catch (e) {
      thrown = e.message;
    }
    out.push({ log: taken(), listening: v.listening, blocked: v.blocked, thrown });
  }
  put('voice ' + seed, { has, steps }, out);
}

// ---- The listener as a browser's speech recognition ----
// The old side has a browser that hears each sentence; the C# gets the sound of them, and cuts it up itself.
for (let seed = 1; seed <= 40; seed++) {
  const v = start(Recognition);
  v.want(true);
  const parts = Array.from({ length: 12 }, () => ({
    text: r() < 0.8 ? r.of(EXAMPLES) : slip(r.of(ALL), r).toWellFormed(),
    // A click is too short to be speech.
    seconds: r() < 0.15 ? 0.05 : 0.3 + r() * 2,
    quiet: 0.8 + r(),
    amp: r.of([0.05, 0.3, 0.9]),
  }));
  const said = [];
  for (const p of parts) if (p.seconds > 0.1) said.push([true, p.text]);
  said.forEach((_, i) => speech.all[0].result(i, said.slice(0, i + 1)));
  put(
    'instead ' + seed,
    { rate: r.of([48000, 44100, 16000]), parts },
    taken().filter((l) => l.startsWith('heard')),
  );
}
