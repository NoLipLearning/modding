/* global OfflineAudioContext, fetch, URL */
// The sound of the Unity version against a real browser: plays today's play.ts in the engine Unity uses, mixes its sound
// as Unity does (Assets/Scripts/Sound), gives a real browser's Web Audio the very same orders with the same recordings,
// and compares the two. Needs .NET 8 (DOTNET=path to dotnet), Node and ffmpeg.
//   node tools/unity/play/sound.mjs                     the fixed traffic stop, a minute of it
//   node tools/unity/play/sound.mjs <seconds> <call>    any call with somebody hitting every key
//   UNITY=1 node tools/unity/play/sound.mjs <seconds>   every call, one after the other, in Unity's mixer only
// OUT=folder keeps both sounds: unity.wav and browser.wav.
import { Buffer } from 'node:buffer';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLists } from '../../../packages/unity/build/sound.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const { chromium } = createRequire(`${root}/x.js`)('playwright');
const pub = `${root}/packages/client/public`;
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = process.env.OUT ? resolve(process.env.OUT) : mkdtempSync(join(tmpdir(), 'sound-'));
const RATE = 48000;
const run = (file, args) => execFileSync(file, args, { encoding: 'utf8', maxBuffer: 1 << 28 });

/** Every recording by the name it has in Unity: which file of the browser game, from where, how long. */
function sources(to) {
  const json = (f) => JSON.parse(readFileSync(`${root}/${f}`, 'utf8'));
  const all = {};
  const trims = json('packages/client/public/voice/trim.json').clips;
  for (const [id, file] of Object.entries(json('packages/client/public/voice/index.json').clips))
    all[`${id}.ogg`] = [`voice/${file}`, ...(trims[id] ?? [0, 0]).slice(0, 2)];
  const cut = json('packages/client/public/voice/castTrim.json');
  for (const key of Object.keys(json('content/voices/cast.json').seconds))
    all[`cast/${key}.ogg`] = [`voice/cast/${key}.m4a`, ...(cut[key] ?? [0, 0])];
  for (const files of Object.values(json('packages/client/public/sfx/index.json').sounds))
    for (const f of files) all[`sfx/${f.replace(/\.\w+$/, '.ogg')}`] = [`sfx/${f}`, 0, 0];
  mkdirSync(to, { recursive: true });
  writeFileSync(`${to}/from.json`, JSON.stringify(all));
}

/** In the page: the same orders for a real browser. */
async function replay({ RATE, frames }) {
  const c = new OfflineAudioContext(2, frames, RATE);
  const o = new Float64Array(await (await fetch('/orders.bin')).arrayBuffer());
  const sounds = new Map();
  const read = async (id) => {
    const d = new Float32Array(await (await fetch(`/pcm/${id}`)).arrayBuffer());
    const n = (d.length - 2) / d[1];
    const b = c.createBuffer(d[1], n, d[0]);
    for (let k = 0; k < d[1]; k++) b.copyToChannel(d.subarray(2 + k * n, 2 + (k + 1) * n), k);
    return b;
  };
  const knobs = {
    ears: 'positionX positionY positionZ forwardX forwardY forwardZ upX upY upZ',
    gain: 'gain',
    source: 'playbackRate detune',
    tone: 'frequency detune',
    filter: 'frequency detune Q gain',
    panner: 'positionX positionY positionZ',
    squeeze: 'threshold knee ratio attack release',
  };
  const make = [null, null, 'Gain', 'BufferSource', 'Oscillator', 'BiquadFilter', 'Panner', 'WaveShaper', 'DynamicsCompressor', 'Convolver']; // prettier-ignore
  const kinds = [
    'speakers',
    'ears',
    'gain',
    'source',
    'tone',
    'filter',
    'panner',
    'shaper',
    'squeeze',
    'room',
  ];
  const nodes = new Map([
    [0, { n: c.destination, p: [] }],
    [1, { n: c.listener, p: knobs.ears.split(' ') }],
  ]);
  const wrong = {};
  const does = {
    1: [3, (id, kind) => {
      if (kind > 1) nodes.set(id, { n: c[`create${make[kind]}`](), p: (knobs[kinds[kind]] ?? '').split(' '), kind });
    }],
    2: [3, (id, to) => nodes.get(id).n.connect(nodes.get(to).n)],
    3: [4, (id, to, w) => nodes.get(id).n.connect(nodes.get(to).n[nodes.get(to).p[w]])],
    4: [2, (id) => nodes.get(id).n.disconnect()],
    5: [3, (id, to) => nodes.get(id).n.disconnect(nodes.get(to).n)],
    6: [3, (id, b) => (nodes.get(id).n.buffer = sounds.get(b) ?? null)],
    7: [5, (id, t, from, s) => {
      const { n, kind } = nodes.get(id);
      if (kind === 4) n.start(t);
      else if (s < 0) n.start(t, from);
      else n.start(t, from, s);
    }],
    8: [3, (id, t) => nodes.get(id).n.stop(t)],
    9: [5, (id, on, a, b) => Object.assign(nodes.get(id).n, { loop: !!on, loopStart: a, loopEnd: b })],
    10: [3, (id, k) => {
      const { n, kind } = nodes.get(id);
      n.type = (kind === 4 ? ['sine', 'square', 'sawtooth', 'triangle'] : ['lowpass', 'highpass', 'bandpass'])[k];
    }],
    12: [2, (id) => nodes.delete(id)],
    13: [2, () => {}],
    19: [5, (id, w, v) => (nodes.get(id).n[nodes.get(id).p[w]].value = v)],
    20: [5, (id, w, v, t) => nodes.get(id).n[nodes.get(id).p[w]].setValueAtTime(v, t)],
    21: [5, (id, w, v, t) => nodes.get(id).n[nodes.get(id).p[w]].linearRampToValueAtTime(v, t)],
    22: [5, (id, w, v, t) => nodes.get(id).n[nodes.get(id).p[w]].exponentialRampToValueAtTime(v, t)],
    23: [6, (id, w, v, t, tau) => nodes.get(id).n[nodes.get(id).p[w]].setTargetAtTime(v, t, tau)],
    25: [4, (id, w, t) => nodes.get(id).n[nodes.get(id).p[w]].cancelScheduledValues(t)],
    30: [4, (id, w, v) => {
      const n = nodes.get(id).n;
      if (w === 0) n.panningModel = v ? 'HRTF' : 'equalpower';
      else if (w === 1) n.distanceModel = ['inverse', 'linear', 'exponential'][v];
      else n[['refDistance', 'rolloffFactor', 'maxDistance'][w - 2]] = v;
    }],
  }; // prettier-ignore
  const batch = (from, to) => {
    for (let i = from; i < to;) {
      const what = o[i];
      if (what === 11) {
        const n = o[i + 2];
        nodes.get(o[i + 1]).n.curve = Float32Array.from(o.subarray(i + 3, i + 3 + n));
        i += 3 + n;
        continue;
      }
      if (what === 24) {
        const n = o[i + 6];
        const { n: node, p } = nodes.get(o[i + 1]);
        node[p[o[i + 2]]].setValueCurveAtTime(Float32Array.from(o.subarray(i + 7, i + 7 + n)), o[i + 4], o[i + 5]); // prettier-ignore
        i += 7 + n;
        continue;
      }
      const [n, go] = does[what];
      try {
        go(...o.subarray(i + 1, i + n));
      } catch (e) {
        wrong[`${what}: ${e.message}`] = (wrong[`${what}: ${e.message}`] ?? 0) + 1;
      }
      i += n;
    }
  };
  const at = new Map();
  const wanted = new Set();
  const long = { 11: (i) => 3 + o[i + 2], 24: (i) => 7 + o[i + 6] };
  for (let i = 0; i < o.length;) {
    const [frame, n] = [o[i], o[i + 1]];
    at.set(frame, [...(at.get(frame) ?? []), [i + 2, i + 2 + n]]);
    for (let k = i + 2; k < i + 2 + n; k += long[o[k]]?.(k) ?? does[o[k]][0])
      if (o[k] === 6) wanted.add(o[k + 2]);
    i += 2 + n;
  }
  await Promise.all([...wanted].map(async (id) => sounds.set(id, await read(id))));
  for (const [frame, all] of at) {
    if (frame >= frames) continue;
    const go = () => all.forEach(([a, b]) => batch(a, b));
    if (frame === 0) go();
    else
      void c.suspend(frame / RATE).then(() => {
        go();
        void c.resume();
      });
  }
  const got = await c.startRendering();
  const both = new Float32Array(frames * 2);
  for (let i = 0; i < 2; i++) got.getChannelData(i).forEach((v, k) => (both[k * 2 + i] = v));
  await fetch('/browser.f32', { method: 'POST', body: both });
  return wrong;
}

const wav = (f, d) => {
  const h = Buffer.alloc(44);
  h.write('RIFF');
  h.writeUInt32LE(36 + d.length * 2, 4);
  h.write('WAVEfmt ', 8);
  [16, 0x20001, RATE, RATE * 4, 0x100004].forEach((v, i) => h.writeUInt32LE(v, 16 + i * 4));
  h.write('data', 36);
  h.writeUInt32LE(d.length * 2, 40);
  writeFileSync(f, Buffer.concat([h, Buffer.from(Int16Array.from(d, (v) => Math.max(-1, Math.min(1, v)) * 32767).buffer)])); // prettier-ignore
};
const floats = (b) => new Float32Array(b.buffer, b.byteOffset, b.length / 4);

if (!process.env.AGAIN) {
  run('node', [`${root}/packages/unity/build/rules.mjs`]);
  run(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo']);
  const ogg = process.env.OGG ? resolve(process.env.OGG) : `${out}/ogg`;
  sources(ogg);
  writeLists(ogg, () => true);
  const [seconds, call] = process.argv.slice(2);
  const how = seconds ? ['keys', seconds, `${out}/keys.json`, ...(call ? [call] : [])] : ['script', '2'];
  console.log(run(dotnet, [`${out}/bin/play.dll`, `${root}/packages/unity/generated`, `${pub}/models`, ...how, 'sound', ogg, pub, `${root}/packages/unity/build/hrtf.wav`, process.env.UNITY ? '' : out])); // prettier-ignore
}
if (process.env.UNITY) process.exit();
const unity = floats(readFileSync(`${out}/unity.f32`));
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('console', (m) => console.log('browser:', m.text()));
await page.route('**/*', async (route) => {
  const path = new URL(route.request().url()).pathname;
  if (route.request().method() === 'POST') {
    writeFileSync(out + path, route.request().postDataBuffer());
    return route.fulfill({ body: 'ok' });
  }
  return route.fulfill(
    path === '/' ? { contentType: 'text/html', body: '<p>' } : { body: readFileSync(out + path) },
  );
});
await page.goto('http://localhost/');
const wrong = await page.evaluate(replay, { RATE, frames: unity.length / 2 });
await browser.close();
for (const [e, n] of Object.entries(wrong)) console.log(`browser refused ${n}x ${e}`);
const theirs = floats(readFileSync(`${out}/browser.f32`));
wav(`${out}/unity.wav`, unity);
wav(`${out}/browser.wav`, theirs);

// Loudness, for every fifth of a second in eight bands: a sound that is missing, too loud or too dull shows here. What
// is 40 decibels below the rest of its moment nobody hears.
const SIZE = 8192;
const BANDS = [20, 100, 200, 400, 800, 1600, 3200, 6400, 24000];
function bands(d, at) {
  const re = new Float64Array(SIZE);
  const im = new Float64Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    const j = parseInt(i.toString(2).padStart(13, '0').split('').reverse().join(''), 2);
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / SIZE);
    [re[j], im[j]] = [(d[at + i * 2] ?? 0) * w, (d[at + i * 2 + 1] ?? 0) * w];
  }
  for (let n = 2; n <= SIZE; n *= 2)
    for (let k = 0; k < n / 2; k++) {
      const [c, s] = [Math.cos((-2 * Math.PI * k) / n), Math.sin((-2 * Math.PI * k) / n)];
      for (let i = k; i < SIZE; i += n) {
        const j = i + n / 2;
        const [x, y] = [re[j] * c - im[j] * s, re[j] * s + im[j] * c];
        [re[j], im[j], re[i], im[i]] = [re[i] - x, im[i] - y, re[i] + x, im[i] + y];
      }
    }
  // Both ears went in at once, one as the imaginary half; their energy is the sum over both sides of zero.
  return BANDS.slice(1).map((hi, b) => {
    let e = 0;
    for (let k = Math.ceil((BANDS[b] * SIZE) / RATE); k < Math.min((hi * SIZE) / RATE, SIZE / 2); k++)
      e += (re[k] ** 2 + im[k] ** 2 + re[(SIZE - k) % SIZE] ** 2 + im[(SIZE - k) % SIZE] ** 2) / SIZE;
    return e;
  });
}
const off = [];
let left = 0;
let all = 0;
for (let i = 0; i < unity.length; i++) {
  left += (unity[i] - theirs[i]) ** 2;
  all += theirs[i] ** 2;
}
for (let at = 0; at + SIZE * 2 <= unity.length; at += RATE * 0.4) {
  const [a, b] = [bands(unity, at), bands(theirs, at)];
  const most = Math.max(...a, ...b);
  if (most < 1e-4) continue;
  a.forEach((v, k) => {
    if (Math.max(v, b[k]) < most * 1e-4) return;
    off.push({ at: at / RATE / 2, band: k, db: 10 * Math.log10((v + most * 1e-5) / (b[k] + most * 1e-5)) });
  });
}
off.sort((a, b) => Math.abs(b.db) - Math.abs(a.db));
const mean = off.reduce((n, o) => n + Math.abs(o.db), 0) / off.length;
const most = Math.abs(off[Math.floor(off.length / 100)].db);
console.log(
  `sound: ${mean.toFixed(2)} decibels from the browser on average, 99 of 100 within ${most.toFixed(1)}; the furthest off: ${off
    .slice(0, 4)
    .map((o) => `${o.db.toFixed(1)} at ${o.at.toFixed(1)} s, ${BANDS[o.band]} to ${BANDS[o.band + 1]} Hz`)
    .join(
      '; ',
    )}. Taken from each other, sample by sample, ${(-10 * Math.log10(left / all)).toFixed(0)} decibels less is left. ${out}`,
);
process.exitCode = mean > 0.5 || most > 3 || Object.keys(wrong).length ? 1 : 0;
