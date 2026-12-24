/* eslint-disable no-undef, @typescript-eslint/no-this-alias -- most of this file runs in the page */
/**
 * Records what really reaches the speakers, on a computer with no speakers and a slow browser.
 *
 *   npx vite --port 5184 --strictPort      (in packages/client, in another terminal)
 *   node tools/audio-scan/tape.mjs --port 5184 --out DIR [scenario ...]       (none named: all of them)
 *
 * The real game runs in headless Chrome with a clock of our own: time moves one frame, the game's own sound
 * graph (built in an OfflineAudioContext) renders exactly that much, every download is waited for, and so on.
 * Slow drawing or loading cannot make a clip late, and the recording comes out the same as at a player's desk.
 *
 * Written per scenario: <name>.f32 (7 channels interleaved: what the speakers get L R, everything before the
 * limiter L R, people's voices alone L R, the shoulder radio alone) and <name>.json (the sound ledger, the
 * source starts, the game's events, notes). `mix.py` reads them.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { SCENARIOS } from './scenarios.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => (args.includes(n) ? args.splice(args.indexOf(n), 2)[1] : d);
const port = opt('--port', '5173');
const out = opt('--out', 'audio-scan-out');
/** Samples a second, as on a player's machine: at half of it the left-right panner takes 5 dB more off a voice. */
const USUAL = 48000;
mkdirSync(out, { recursive: true });

/** Runs in the page before the game: our clock, and the sound graph with taps on it. */
function install({ RATE, MAX }) {
  const real = { setTimeout: window.setTimeout.bind(window), fetch: window.fetch.bind(window) };
  let vt = 0;
  let n = 1;
  const timers = new Map();
  let rafs = [];
  const T0 = 1766577600000;
  const wall = Date.now.bind(Date);
  Date.real = wall;
  performance.now = () => vt;
  Date.now = () => T0 + vt;
  window.setTimeout = (fn, ms = 0, ...a) => (timers.set(++n, { at: vt + Math.max(0, +ms || 0), fn, a }), n);
  window.setInterval = (fn, ms = 0, ...a) => (
    timers.set(++n, { at: vt + ms, fn, a, every: Math.max(4, ms) }),
    n
  );
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestAnimationFrame = (fn) => (rafs.push({ id: ++n, fn }), n);
  window.cancelAnimationFrame = (id) => void (rafs = rafs.filter((r) => r.id !== id));
  // The game's dice, the same every run.
  let seed = 12345;
  Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  // Nothing needs to be drawn.
  for (const P of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype])
    for (const f of [
      'drawElements',
      'drawArrays',
      'drawElementsInstanced',
      'drawArraysInstanced',
      'texImage2D',
      'texSubImage2D',
      'generateMipmap',
      'readPixels',
      'finish',
    ])
      if (P[f]) P[f] = () => undefined;

  let busy = 0;
  const from = new WeakMap();
  window.fetch = async (...a) => {
    busy++;
    try {
      const r = await real.fetch(...a);
      const url = String(a[0]?.url ?? a[0]);
      const ab = r.arrayBuffer.bind(r);
      r.arrayBuffer = async () => {
        busy++;
        try {
          const b = await ab();
          from.set(
            b,
            url
              .split('/public/')
              .pop()
              .replace(/^https?:\/\/[^/]+\//, ''),
          );
          return b;
        } finally {
          busy--;
        }
      };
      return r;
    } finally {
      busy--;
    }
  };

  const tape = (window.__tape = { starts: [], errors: [], waits: [], ctx: null });
  window.addEventListener('error', (e) => tape.errors.push(String(e.message)));
  let serial = 0;
  let built = Infinity;
  const born = new WeakMap();
  const to = new WeakMap();
  let voiceTap, radioTap, preTap, masterNode, duckNode;
  let shapers = 0;
  let crunch = null;
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (d, ...r) {
    if (d instanceof AudioNode && this.context === tape.ctx && born.has(this)) {
      if (!to.has(this)) to.set(this, d);
      if (d instanceof WaveShaperNode && d === tape.first) masterNode = this;
      if (d === masterNode && !duckNode && this instanceof GainNode) duckNode = this;
      if (d === duckNode && preTap) connect.call(this, preTap);
    }
    return connect.call(this, d, ...r);
  };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...a) {
    const url = this.buffer?.__url ?? '';
    if (this.context === tape.ctx) {
      tape.starts.push({
        t: this.context.currentTime,
        when: a[0] ?? 0,
        url,
        sec: this.buffer?.duration,
        loop: this.loop,
        rate: this.playbackRate.value,
      });
      if (/^voice\//.test(url)) {
        // Up to the last node of its own before the shared mixer.
        let cur = this;
        while (to.get(cur) && born.get(to.get(cur)) > built) cur = to.get(cur);
        const bus = to.get(cur);
        tape.starts.at(-1).radio = to.get(bus) instanceof BiquadFilterNode;
        if (!tape.starts.at(-1).radio) connect.call(cur, voiceTap);
      }
    }
    return start.apply(this, a);
  };

  const oscStart = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function (...a) {
    if (this.context === tape.ctx)
      tape.starts.push({
        t: this.context.currentTime,
        when: a[0] ?? 0,
        url: 'tone',
        hz: this.frequency.value,
      });
    return oscStart.apply(this, a);
  };

  const Real = window.OfflineAudioContext;
  const make = function () {
    if (tape.ctx) return tape.ctx;
    const c = new Real({ numberOfChannels: 7, length: RATE * MAX, sampleRate: RATE });
    tape.ctx = c;
    const realDest = c.destination;
    realDest.channelInterpretation = 'discrete';
    for (const k of [
      'createGain',
      'createBufferSource',
      'createBiquadFilter',
      'createPanner',
      'createWaveShaper',
      'createDynamicsCompressor',
      'createConvolver',
      'createOscillator',
      'createStereoPanner',
    ]) {
      const f = c[k].bind(c);
      c[k] = (...a) => {
        const node = f(...a);
        born.set(node, ++serial);
        if (k === 'createWaveShaper') {
          if (++shapers === 1) tape.first = node;
          else if (shapers === 2) crunch = node;
        }
        return node;
      };
    }
    const stereo = () => {
      const g = new GainNode(c, { channelCount: 2, channelCountMode: 'explicit' });
      return g;
    };
    const merge = new ChannelMergerNode(c, { numberOfInputs: 7 });
    connect.call(merge, realDest);
    const put = (g, i, two = true) => {
      const s = new ChannelSplitterNode(c, { numberOfOutputs: 2 });
      connect.call(g, s);
      connect.call(s, merge, 0, i);
      if (two) connect.call(s, merge, 1, i + 1);
    };
    const speakers = stereo();
    preTap = stereo();
    voiceTap = stereo();
    radioTap = stereo();
    put(speakers, 0);
    put(preTap, 2);
    put(voiceTap, 4);
    put(radioTap, 6, false);
    Object.defineProperty(c, 'destination', { get: () => speakers });
    Object.defineProperty(c, 'baseLatency', { get: () => 0 });
    Object.defineProperty(c, 'outputLatency', { get: () => 0 });
    Object.defineProperty(c, 'state', { get: () => 'running' });
    tape.go = c.startRendering.bind(c);
    tape.more = c.resume.bind(c);
    c.resume = () => Promise.resolve();
    c.close = () => Promise.resolve();
    const dec = c.decodeAudioData.bind(c);
    c.decodeAudioData = async (b) => {
      const url = from.get(b) ?? '?';
      busy++;
      try {
        const buf = await dec(b);
        buf.__url = url;
        return buf;
      } finally {
        busy--;
      }
    };
    // Everything made in this turn of the event loop is the mixer itself.
    queueMicrotask(() => {
      built = serial;
      if (crunch) connect.call(crunch, radioTap);
    });
    return c;
  };
  window.AudioContext = make;

  const tick = (ms) => {
    vt += ms;
    for (const [id, t] of [...timers].sort((a, b) => a[1].at - b[1].at)) {
      if (t.at > vt || !timers.has(id)) continue;
      if (t.every) t.at = vt + t.every;
      else timers.delete(id);
      try {
        t.fn(...t.a);
      } catch (e) {
        tape.errors.push(String(e));
      }
    }
    const now = rafs;
    rafs = [];
    for (const r of now)
      try {
        r.fn(vt);
      } catch (e) {
        tape.errors.push(String(e?.stack ?? e));
      }
  };
  const breathe = () => new Promise((r) => real.setTimeout(r, 0));
  const settle = async () => {
    for (let quiet = 0, i = 0; quiet < 2 && i < 4000; i++) {
      await breathe();
      quiet = busy ? 0 : quiet + 1;
    }
  };
  // Until the tape runs, time passes by itself so the page can load.
  let auto = true;
  const roll = () => {
    if (!auto) return;
    tick(16);
    real.setTimeout(roll, 8);
  };
  real.setTimeout(roll, 0);

  const FRAME = 1 / 30;
  let at = 0;
  const cost = (tape.cost = { game: 0, sound: 0 });
  let began = false;
  tape.stop = async () => {
    auto = false;
    await settle();
  };
  tape.settle = settle;
  tape.now = () => at;
  /** Moves the game and the tape on together; `each` runs before every frame. */
  tape.run = async (seconds, each) => {
    auto = false;
    for (let left = Math.round(seconds / FRAME); left > 0; left--) {
      await each?.(at);
      const r1 = Date.real();
      tick(FRAME * 1000);
      const r2 = Date.real();
      cost.game += r2 - r1;
      if (busy) {
        const r0 = Date.real();
        await settle();
        tape.waits.push(Date.real() - r0);
      } else await Promise.resolve();
      const next = at + FRAME;
      const p = tape.ctx.suspend(next);
      if (!began) {
        began = true;
        tape.t0 = vt / 1000;
        tape.done = tape.go();
      } else void tape.more();
      await p;
      cost.sound += Date.real() - r2;
      at = next;
      if (left % 30 === 0) await breathe();
    }
  };
  tape.finish = async () => {
    void tape.more();
    const buf = await tape.done;
    const len = Math.min(buf.length, Math.floor(at * RATE));
    const all = new Float32Array(len * 7);
    for (let c = 0; c < 7; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) all[i * 7 + c] = d[i];
    }
    tape.bytes = new Uint8Array(all.buffer);
    return tape.bytes.length;
  };
  tape.part = (a, b) => {
    let s = '';
    const u = tape.bytes.subarray(a, b);
    for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
    return btoa(s);
  };
}

const want = args.length ? args : Object.keys(SCENARIOS);
const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--autoplay-policy=no-user-gesture-required',
  ],
});
for (const name of want) {
  const s = SCENARIOS[name];
  if (!s) throw new Error(`no scenario "${name}": ${Object.keys(SCENARIOS).join(', ')}`);
  const began = Date.now();
  const RATE = s.rate ?? USUAL;
  const page = await browser.newPage({ viewport: { width: 320, height: 180 } });
  page.setDefaultTimeout(0);
  page.on('pageerror', (e) => console.log('  page:', e.message));
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.addInitScript(install, { RATE, MAX: s.max ?? 150 });
  await page.goto(`http://localhost:${port}/?test=1`);
  await page.waitForFunction(() => window.__ci !== undefined, null, { polling: 200 });
  const notes = await page.evaluate(async (src) => {
    const audio = await import('/src/audio/sfx.ts');
    audio.initAudio();
    await window.__tape.stop();
    window.__ci.sound.clear();
    const lib = {
      sfx: audio,
      sim: await import('/@id/@ci/sim'),
      speech: await import('/src/audio/speech.ts'),
    };
     
    const play = (0, eval)(`(${src})`);
    const notes = await play({ ci: window.__ci, tape: window.__tape, lib });
    return {
      notes,
      ledger: window.__ci.sound.ledger(),
      starts: window.__tape.starts,
      waits: window.__tape.waits,
      cost: window.__tape.cost,
      errors: window.__tape.errors.slice(0, 20),
      t0: window.__tape.t0,
      seconds: window.__tape.now(),
      events: (window.__ci.world()?.events ?? []).map((e) => ({
        t: e.t,
        type: e.type,
        ...(e.dur ? { dur: e.dur, text: e.text } : {}),
      })),
    };
  }, s.play.toString());
  const size = await page.evaluate(() => window.__tape.finish());
  const parts = [];
  for (let a = 0; a < size; a += 6e6)
    parts.push(
      Buffer.from(
        await page.evaluate(([x, y]) => window.__tape.part(x, y), [a, Math.min(size, a + 6e6)]),
        'base64',
      ),
    );
  writeFileSync(`${out}/${name}.f32`, Buffer.concat(parts));
  writeFileSync(`${out}/${name}.json`, JSON.stringify({ rate: RATE, ...notes }));
  console.log(
    `${name}: ${notes.seconds.toFixed(0)} s of sound, ${notes.ledger.length} ledger lines, ${notes.errors.length} errors, game ${(notes.cost.game / 1000).toFixed(0)} s, sound ${(notes.cost.sound / 1000).toFixed(0)} s, took ${((Date.now() - began) / 1000).toFixed(0)} s`,
  );
  if (notes.errors.length) console.log(notes.errors.slice(0, 3));
  await page.close();
}
await browser.close();
