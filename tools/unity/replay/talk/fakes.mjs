// A browser for the old microphone code, that writes down what is asked of it and answers when the script says so.
// parts/TalkFakes.cs is the same for the C#. Get the old files with `await import(...)` after this one.
import { registerHooks } from 'node:module';

const real = { setImmediate: globalThis.setImmediate };
export const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
const module = (code) => ({ url: 'data:text/javascript,' + encodeURIComponent(code), shortCircuit: true });
registerHooks({
  resolve(what, from, next) {
    // The library that loads the model, and the part of the game's sound that the bug clip is made of.
    if (what === LIB) return module('export const pipeline = (...a) => globalThis.fakePipeline(...a)');
    if (what.endsWith('audio/sfx'))
      return module('export const addMicToClip = (...a) => globalThis.fakeClip(...a)');
    return next(what, from);
  },
});

export let log = [];
export const say = (...a) => log.push(a.join(' '));
export const taken = () => {
  const l = log;
  log = [];
  return l;
};
/** Lets everything that was promised come true. */
export async function settle() {
  for (let i = 0; i < 3; i++) await new Promise((r) => real.setImmediate(r));
}

// ---- The clock ----
let now = 1000;
let next = 1;
let alarms = [];
globalThis.performance.now = () => now;
Date.now = () => 1_700_000_000_000 + now;
globalThis.setTimeout = (what, ms) => {
  alarms.push({ due: now + ms, id: next, what });
  return next++;
};
globalThis.clearTimeout = (id) => {
  alarms = alarms.filter((a) => a.id !== id);
};
export function resetClock() {
  now = 1000;
  alarms = [];
}
export async function pass(ms) {
  now += ms;
  const until = next;
  for (;;) {
    let first = null;
    for (const a of alarms) if (a.due <= now && a.id < until && (!first || a.due < first.due)) first = a;
    if (!first) return;
    alarms.splice(alarms.indexOf(first), 1);
    first.what();
    await settle();
  }
}

// ---- The microphone ----
/** A piece of sound: easy sums, so both sides make the very same one. */
export const piece = (amp, n, k) =>
  Float32Array.from({ length: n }, (_, i) => amp * ((((i + k * n) * 37) % 101) / 50 - 1));
export const mic = { rate: 48000, worklet: true, here: true, asked: [], streams: [], clip: [] };
class Part {
  gain = { value: 1 };
  connect(to) {
    return to;
  }
}
class Tap extends Part {
  port = { onmessage: null };
  onaudioprocess = null;
  constructor(ctx) {
    super();
    ctx.taps.push(this);
  }
  hear(pcm) {
    this.port.onmessage?.({ data: pcm });
    this.onaudioprocess?.({ inputBuffer: { getChannelData: () => pcm } });
  }
}
globalThis.AudioWorkletNode = Tap;
globalThis.AudioContext = class {
  sampleRate = mic.rate;
  destination = new Part();
  taps = [];
  closed = false;
  audioWorklet = mic.worklet ? { addModule: async () => {} } : undefined;
  createMediaStreamSource(s) {
    s.contexts.push(this);
    return new Part();
  }
  createGain = () => new Part();
  createScriptProcessor = () => new Tap(this);
  resume = async () => {};
  async close() {
    this.closed = true;
  }
};
Object.defineProperty(globalThis, 'navigator', {
  configurable: true,
  get: () => ({
    mediaDevices: mic.here
      ? {
          getUserMedia: () =>
            new Promise((yes, no) => {
              say('ask for the microphone');
              mic.asked.push({ yes, no });
            }),
        }
      : undefined,
  }),
});
globalThis.fakeClip = (stream, live) => {
  say('microphone', stream.id, 'into the clip');
  mic.clip.push(live);
};
/** The player answers the oldest question: 'yes', or the name of what is wrong. */
export function answer(what) {
  const q = mic.asked.shift();
  if (!q) return;
  if (what !== 'yes') return q.no(Object.assign(new Error(what), { name: what }));
  const s = { id: mic.streams.length, live: true, contexts: [] };
  s.getTracks = () => [
    {
      stop() {
        if (s.live) say('microphone', s.id, 'off');
        s.live = false;
      },
    },
  ];
  mic.streams.push(s);
  q.yes(s);
}
export function sound(amp, n, times) {
  for (let k = 0; k < times; k++)
    for (const s of [...mic.streams])
      if (s.live) for (const c of s.contexts) if (!c.closed) for (const t of c.taps) t.hear(piece(amp, n, k));
}
export function resetMic(rate = 48000, worklet = true, here = true) {
  Object.assign(mic, { rate, worklet, here, asked: [], streams: [], clip: [] });
}
export const clipSays = () => mic.clip.map((f) => f());
const round = (v) => Math.round(v * 1e6) / 1e6;
export const about = (clip) =>
  clip
    ? `${clip.samples.length} at ${clip.rate}, ${round(clip.seconds)} s, ${round(clip.samples.reduce((a, b) => a + Math.abs(b), 0) / 100)}`
    : 'no clip';

// ---- Speech into text ----
export const speech = { all: [], broken: false };
export class Recognition {
  id = speech.all.push(this) - 1;
  onresult = null;
  onend = null;
  onerror = null;
  start() {
    say(
      `recognizer ${this.id} starts: ${this.lang} ${this.continuous} ${this.interimResults} ${this.maxAlternatives}`,
    );
    if (speech.broken) throw Error('busy');
  }
  stop() {
    say(`recognizer ${this.id} stops`);
    if (speech.broken) throw Error('busy');
  }
  abort() {
    say(`recognizer ${this.id} aborts`);
  }
  result(from, results) {
    this.onresult?.({
      resultIndex: from,
      results: results.map(([isFinal, ...t]) =>
        Object.assign(
          t.map((transcript) => ({ transcript })),
          { isFinal },
        ),
      ),
    });
  }
}

// ---- The listener's worker ----
export class FakeWorker {
  static all = [];
  onmessage = null;
  onerror = null;
  constructor() {
    FakeWorker.all.push(this);
    say('worker made');
  }
  postMessage(m) {
    if (m.type === 'load') return say('worker loads');
    this.last = m.id;
    say(`worker hears ${m.id}: ${m.samples.length}`);
  }
}
