/**
 * Writes lines, their sound and the mouth the web game makes of them, for lips/LipsTest.cs to compare the
 * Unity game's LipSync.cs with:
 *
 *   node --import tsx tools/unity/audio/lips.mjs OUT
 *   dotnet run -c Release --project tools/unity/audio/lips/Lips.csproj -- OUT
 *
 * OUT gets cases.json, and for each case N.pcm (the sound) and N.ref (nine tracks end to end), as plain floats.
 */
import { execFileSync } from 'node:child_process';
import { Buffer } from 'node:buffer';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { lipTrack, readLip } from '../../../packages/client/src/audio/lipSync.ts';
import { mimed } from '../../../packages/client/src/audio/lipWorker.ts';
import { lineKey } from '../../../packages/shared/src/voice.ts';

const out = process.argv[2];
if (!out) throw new Error('usage: node --import tsx tools/unity/audio/lips.mjs OUT');
mkdirSync(out, { recursive: true });
const root = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const audio = join(root, 'packages/client/src/audio');
const model = JSON.parse(readFileSync(join(audio, 'lipModel.json'), 'utf8'));
const dict = JSON.parse(readFileSync(join(audio, 'lipWords.json'), 'utf8'));
const TRACKS = ['jaw', 'open', 'wide', 'round', 'shut', 'bite', 'teeth', 'tongue', 'loud'];

let seed = 20261231;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
/** Something like a voice: a buzz through two moving resonances, in syllables, with hiss between them. */
function voice(seconds, hz) {
  const pcm = new Float32Array(Math.round(seconds * hz));
  let phase = 0,
    left = 0,
    kind = 0,
    f1 = 500,
    f2 = 1500;
  const y = [0, 0, 0, 0];
  for (let i = 0; i < pcm.length; i++) {
    if (left-- <= 0) {
      left = (0.05 + random() * 0.15) * hz;
      kind = random();
      f1 = 250 + random() * 600;
      f2 = 900 + random() * 1500;
    }
    phase += (110 + 30 * Math.sin((i / hz) * 5)) / hz;
    if (phase >= 1) phase -= 1;
    const from = kind < 0.2 ? 0 : kind < 0.4 ? (random() - 0.5) * 0.3 : (1 - 2 * phase) * 0.3;
    const pole = (x, f, k) => {
      const r = Math.exp((-Math.PI * 90) / hz);
      const v = x * (1 - r) + 2 * r * Math.cos((2 * Math.PI * f) / hz) * y[k] - r * r * y[k + 1];
      y[k + 1] = y[k];
      return (y[k] = v);
    };
    pcm[i] = Math.max(
      -1,
      Math.min(1, pole(from, f1, 0) * 1.5 + pole(from, f2, 2) + (random() - 0.5) * 0.002),
    );
  }
  return pcm;
}

const jobs = [];
const said = (name, text, seconds, hz = 48000, pcm = voice(seconds, hz)) =>
  jobs.push({ name, text, hz, pcm });
const mime = (name, text, seconds) => jobs.push({ name, text, seconds });

said('plain', 'Sir, step out of the vehicle and keep your hands where I can see them.', 4);
said('digits', 'Unit 12, 10-4. Show me at 1420 Maple, 2 in custody!', 3.5);
said('unknown words', "Zorblax quixotly thwacked the knightly phlogiston; y'all wrighty tchotchke?", 4);
said('scream', 'NOOOOOO! AAAAAGGHH, heeeelp meeee!!', 3);
said('scream too long for its clip', 'Nooooooooooooooo way, whaaaaaaaat', 0.9);
said('quotes and stars', "*sighs loudly* ‘Don’t’ y'know, ''rock 'n' roll'' *burp", 2.5);
said('odd letters', 'Café İstanbul naïve Kelvin ÀÉ señor', 2);
said('empty text', '', 1.5);
said('only marks', '...?! 42 --', 1);
said('silence', 'Is anybody there?', 2, 48000, new Float32Array(96000));
said('no sound at all', 'Hello', 0, 48000, new Float32Array(0));
said('a blink', 'Hey you over there', 0.011);
said('16000', 'Put the pizza down and nobody gets hurt.', 3, 16000);
said('24000', 'Put the pizza down and nobody gets hurt.', 3, 24000);
said('44100', 'Put the pizza down and nobody gets hurt.', 3, 44100);
said('8000', 'Put the pizza down and nobody gets hurt.', 3, 8000);
said('long', 'I was just walking my dog, officer, and then the goat came out of the bakery. '.repeat(5), 22);

// Real recordings: the file name holds a hash of the words, so look for the words among the game's own text.
const files = (dir, test) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && test.test(e.name))
    .map((e) => join(e.parentPath, e.name))
    .sort();
const texts = new Map();
for (const f of [
  ...files(join(root, 'packages/sim/src'), /\.ts$/),
  ...files(join(root, 'packages/shared/src'), /\.ts$/),
  ...files(join(root, 'content'), /\.json$/),
])
  for (const [q] of readFileSync(f, 'utf8').matchAll(/"(?:[^"\\\n]|\\.)+"|'(?:[^'\\\n]|\\.)+'/g)) {
    const t = q.slice(1, -1).replace(/\\(.)/g, '$1');
    if (/[a-z]/i.test(t)) texts.set(lineKey(t), t);
  }
const clips = files(join(root, 'packages/client/public/voice'), /\.m4a$/)
  .map((file) => ({ file, text: texts.get(file.split('/').at(-1).slice(0, -4)) }))
  .filter((c) => c.text);
const real = Math.min(10, clips.length);
if (real < 6) throw new Error(`only ${real} recordings with known words`);
for (let i = 0; i < real; i++) {
  const c = clips[Math.floor(((i + 0.5) * clips.length) / real)];
  const b = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', c.file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
    { maxBuffer: 1 << 28 },
  );
  said(`voice ${c.file.split('/voice/')[1]}`, c.text, 0, 48000, new Float32Array(new Uint8Array(b).buffer));
}

mime('mimed', 'Dispatch, be advised: the goat is armed.', 2.8);
mime('mimed scream', 'Whoaaaaa! Get baaaack, now', 1.7);
mime('mimed empty', '', 1);
mime('mimed no time', 'Hi.', 0);
mime('mimed stars', ', *sighs, loudly* fine...', 1.234);
mime(
  'mimed 300 lines',
  [...texts.values()].filter((_, i, a) => i % Math.ceil(a.length / 300) === 0).join('. '),
  900,
);
// Soup of the spellings the rules care about: words no list has.
const bits =
  'a e i o u y aa ee oo ch tch sh th ph wh ck ng igh kn wr qu ea ie ay ai ey oi oy ou ow oa au aw er ir ur ar or b c d f g h j k l m n p q r s t v w x z bb tt ss aaa ooo gh ggh e e'.split(
    ' ',
  );
mime(
  'mimed soup',
  Array.from({ length: 4000 }, () =>
    Array.from({ length: 1 + Math.floor(random() * 5) }, () => bits[Math.floor(random() * bits.length)]).join(
      random() < 0.03 ? "'" : '',
    ),
  ).join(' '),
  1500,
);

const run = (j) => (j.pcm ? lipTrack(j.pcm, j.hz, j.text, model, dict) : mimed(j.text, j.seconds));
// The engine has to be warm before its time means anything.
for (let i = 0; i < 2; i++) for (const j of jobs) if (!j.name.startsWith('mimed ')) run(j);
const cases = jobs.map((j, i) => {
  let t,
    ms = Infinity;
  for (let k = 0; k < 5; k++) {
    const from = performance.now();
    t = run(j);
    ms = Math.min(ms, performance.now() - from);
  }
  if (j.pcm)
    writeFileSync(join(out, `${i}.pcm`), Buffer.from(j.pcm.buffer, j.pcm.byteOffset, j.pcm.byteLength));
  writeFileSync(join(out, `${i}.ref`), Buffer.concat(TRACKS.map((k) => Buffer.from(t[k].buffer))));
  const reads = [-0.01, 0, 0.005, t.n / 200, t.n / 100 - 0.0101, t.n / 100 - 0.01, 1e12, random() * 2].map(
    (at) => [at, readLip(t.jaw, at)],
  );
  return {
    name: j.name,
    text: j.text,
    hz: j.hz,
    seconds: j.seconds,
    ms,
    n: t.n,
    phones: t.phones,
    beats: t.beats,
    reads,
  };
});
writeFileSync(join(out, 'cases.json'), JSON.stringify(cases));
console.log(
  `${cases.length} cases, ${real} of them real recordings (${clips.length} to pick from), in ${out}`,
);
