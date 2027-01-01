// Makes hrtf.wav: how two ears hear a sound from 24 directions around and 10 heights, laid out as Chromium's own
// composite.wav is, which Assets/Scripts/Sound/Heads.cs reads. The measurements are MIT's, of a KEMAR dummy head.
// Only needed to make it again:
//   unzip https://sound.media.mit.edu/resources/KEMAR/diffuse.zip into a folder, then
//   node packages/unity/build/heads.mjs <that folder>
// Copyright 1994 by the MIT Media Laboratory, Bill Gardner and Keith Martin: "provided free with no restrictions on
// use, provided the authors are cited" (https://sound.media.mit.edu/resources/KEMAR.html).
import { Buffer } from 'node:buffer';
import { URL } from 'node:url';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const N = 256;
/** Where the echo starts, and how loud everything is, so that the mix stays as it was with Chromium's file. */
const START = 20;
const LOUD = 0.72;
/** The loudspeaker MIT measured with had little bass, so its files do too: this much back (dB), below about this (Hz). */
const BASS = [8, 420];

/** Height, then degrees to the right (0 to 180): the left ear and the right ear. */
const heads = new Map();
for (const dir of readdirSync(process.argv[2]).filter((d) => d.startsWith('elev'))) {
  const row = new Map();
  for (const f of readdirSync(`${process.argv[2]}/${dir}`)) {
    const b = readFileSync(`${process.argv[2]}/${dir}/${f}`);
    const at = b.indexOf('data') + 8;
    const ear = (k) => Float64Array.from({ length: N }, (_, i) => (i < START || i >= START + 128 ? 0 : b.readInt16LE(at + (i - START) * 4 + k * 2) / 32768)); // prettier-ignore
    row.set(Number(/e(\d+)a/.exec(f)[1]), [ear(0), ear(1)]);
  }
  heads.set(Number(dir.slice(4)), row);
}

/** A plain bass knob (the Audio EQ Cookbook's low shelf). */
function bass(x) {
  const A = 10 ** (BASS[0] / 40);
  const w = (2 * Math.PI * BASS[1]) / 44100;
  const c = Math.cos(w);
  const s = 2 * Math.sqrt(A) * Math.sin(w) * Math.SQRT1_2;
  const b = [A * (A + 1 - (A - 1) * c + s), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - s)];
  const a = [A + 1 + (A - 1) * c + s, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - s];
  const y = new Float64Array(N);
  for (let i = 0; i < N; i++)
    y[i] = (b[0] * x[i] + b[1] * (x[i - 1] ?? 0) + b[2] * (x[i - 2] ?? 0) - a[1] * (y[i - 1] ?? 0) - a[2] * (y[i - 2] ?? 0)) / a[0]; // prettier-ignore
  return y;
}

const wave = Array.from({ length: N }, (_, i) => [
  Math.cos((2 * Math.PI * i) / N),
  Math.sin((2 * Math.PI * i) / N),
]);
const spectrum = (x) =>
  Array.from({ length: N / 2 + 1 }, (_, k) => {
    let re = 0;
    let im = 0;
    for (let i = 0; i < N; i++) {
      re += x[i] * wave[(i * k) % N][0];
      im -= x[i] * wave[(i * k) % N][1];
    }
    return [re, im];
  });
/** How many samples `b` comes after `a`, to a tenth of one. */
function later(a, b) {
  let best = 0;
  let most = -Infinity;
  for (let s = -40; s <= 40; s += 0.1) {
    let sum = 0;
    for (let k = 1; k < 60; k++) {
      const [re, im] = [a[k][0] * b[k][0] + a[k][1] * b[k][1], a[k][0] * b[k][1] - a[k][1] * b[k][0]];
      const t = (2 * Math.PI * k * s) / N;
      sum += re * Math.cos(t) - im * Math.sin(t);
    }
    if (sum > most) [most, best] = [sum, s];
  }
  return best;
}
/** Between two echoes of one ear: first laid over each other, then mixed, then as late as belongs in between. */
function between(x, y, share) {
  if (share < 1e-6) return x;
  if (share > 1 - 1e-6) return y;
  const [a, b] = [spectrum(x), spectrum(y)];
  const gap = later(a, b);
  const mix = a.map((p, k) => {
    const turn = ([re, im], s) => {
      const t = (2 * Math.PI * k * s) / N;
      return [re * Math.cos(t) - im * Math.sin(t), re * Math.sin(t) + im * Math.cos(t)];
    };
    const [p2, q2] = [turn(p, -gap * share), turn(b[k], gap * (1 - share))];
    return [p2[0] * (1 - share) + q2[0] * share, p2[1] * (1 - share) + q2[1] * share];
  });
  return Float64Array.from({ length: N }, (_, i) => {
    let sum = mix[0][0] + mix[N / 2][0] * (i % 2 ? -1 : 1);
    for (let k = 1; k < N / 2; k++)
      sum += 2 * (mix[k][0] * wave[(i * k) % N][0] - mix[k][1] * wave[(i * k) % N][1]);
    return sum / N;
  });
}
const both = (p, q, share) => [between(p[0], q[0], share), between(p[1], q[1], share)];
const around = (up, turn) => {
  const row = heads.get(up);
  const all = [...row.keys()].sort((a, b) => a - b);
  const lo = all.findLast((a) => a <= turn);
  const hi = all.find((a) => a >= turn) ?? lo;
  return lo === hi ? row.get(lo) : both(row.get(lo), row.get(hi), (turn - lo) / (hi - lo));
};
const from = (up, turn) => {
  const at = Math.max(-40, up); // nobody measured lower
  const lo = Math.floor(at / 10) * 10;
  return at === lo ? around(lo, turn) : both(around(lo, turn), around(lo + 10, turn), (at - lo) / 10);
};

const out = Buffer.alloc(44 + 240 * N * 4);
out.write('RIFF', 0);
out.writeUInt32LE(out.length - 8, 4);
out.write('WAVEfmt ', 8);
out.writeUInt32LE(16, 16);
[1, 2].forEach((v, i) => out.writeUInt16LE(v, 20 + i * 2));
out.writeUInt32LE(44100, 24);
out.writeUInt32LE(44100 * 4, 28);
out.writeUInt16LE(4, 32);
out.writeUInt16LE(16, 34);
out.write('data', 36);
out.writeUInt32LE(240 * N * 4, 40);
for (let a = 0; a < 24; a++)
  [0, 15, 30, 45, 60, 75, 90, -45, -30, -15].forEach((up, h) => {
    // Chromium counts to the left, MIT to the right, and a head is the same on both sides.
    const turn = a * 15;
    const [near, far] = from(up, turn > 180 ? 360 - turn : turn);
    const ears = (turn > 180 ? [near, far] : [far, near]).map(bass);
    for (let i = 0; i < N; i++)
      ears.forEach((e, k) => out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(e[i] * LOUD * 32768))), 44 + ((a * 10 + h) * N + i) * 4 + k * 2)); // prettier-ignore
  });
writeFileSync(new URL('./hrtf.wav', import.meta.url), out);
