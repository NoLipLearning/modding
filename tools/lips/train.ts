/**
 * Step 2 of 2 for the lip model (step 1: align.py). Learns what each sound looks like from the timings,
 * keeps every sixth recording back, and prints how far off the middles of its sounds are, for the model
 * in the game and for the new one. Writes the new one only when a second path is given.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { align, features, type SoundModel } from '../../packages/client/src/audio/lipSync';

type Timed = [name: string, start: number, length: number];
type Clip = { file: string; words: Timed[]; phones: Timed[] };
const [truthFile, out] = process.argv.slice(2);
const truth = JSON.parse(readFileSync(truthFile!, 'utf8')) as Record<string, Clip>;
const VOICE = 'packages/client/public/voice/';
const NOW = 'packages/client/src/audio/lipModel.json';
const now = JSON.parse(readFileSync(NOW, 'utf8')) as SoundModel;
const phones = now.phones;
const id = new Map(phones.map((p, i) => [p, i]));
const DIMS = 26;

const data = Object.values(truth).map((c, i) => {
  const b = execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', VOICE + c.file, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-'],
    { maxBuffer: 1e9 },
  );
  const pcm = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  const words = c.words
    .filter(([w]) => w[0] !== '<')
    .map(([, s, d]) => c.phones.filter((p) => p[1] >= s && p[1] < s + d && p[0] !== 'SIL').map((p) => p[0]));
  return { ...features(pcm, 48000), words, phones: c.phones, held: i % 6 === 0 };
});

const zero = () => phones.map(() => [0, 1, 2].map(() => new Float64Array(DIMS)));
const count = phones.map(() => [0, 0, 0]);
const sum = zero();
const square = zero();
const all = { n: 0, sum: new Float64Array(DIMS), square: new Float64Array(DIMS) };
for (const d of data) {
  if (d.held) continue;
  for (const [name, start, length] of d.phones)
    for (let t = start; t < start + length; t++) {
      const p = id.get(name);
      const row = d.rows[t];
      if (p === undefined || !row) continue;
      const third = Math.min(2, Math.floor((3 * (t - start)) / length));
      count[p]![third]!++;
      all.n++;
      for (let k = 0; k < DIMS; k++) {
        sum[p]![third]![k]! += row[k]!;
        square[p]![third]![k]! += row[k]! ** 2;
        all.sum[k]! += row[k]!;
        all.square[k]! += row[k]! ** 2;
      }
    }
}
const round = (v: number) => +v.toPrecision(4);
const made: SoundModel = { phones, mean: [], inv: [], det: [] };
phones.forEach((_, p) => {
  const mean: number[][] = [];
  const inv: number[][] = [];
  const det: number[] = [];
  for (let s = 0; s < 3; s++) {
    const n = count[p]![s]!;
    // A sound heard only a few times leans on the average of all of them.
    const w = n / (n + 8);
    mean.push([]);
    inv.push([]);
    let d = 0;
    for (let k = 0; k < DIMS; k++) {
      const gm = all.sum[k]! / all.n;
      const gv = all.square[k]! / all.n - gm ** 2;
      const m = n ? sum[p]![s]![k]! / n : gm;
      const v = Math.max(gv * 0.05, w * (n ? square[p]![s]![k]! / n - m * m : gv) + (1 - w) * gv);
      mean[s]!.push(round(w * m + (1 - w) * gm));
      inv[s]!.push(round(0.5 / v));
      d -= 0.5 * Math.log(v);
    }
    det.push(round(d));
  }
  made.mean.push(mean);
  made.inv.push(inv);
  made.det.push(det);
});

function report(name: string, m: SoundModel) {
  const off: number[] = [];
  const lips: number[] = [];
  for (const d of data) {
    if (!d.held) continue;
    const got = align(d.rows, d.words, m, d.loud).phones.filter((p) => p.p !== 'SIL');
    const want = d.phones.filter((p) => p[0] !== 'SIL');
    if (got.length !== want.length) continue;
    got.forEach((p, i) => {
      const e = Math.abs((p.from + p.to) / 2 - (want[i]![1] + want[i]![2] / 2) / 100) * 1000;
      off.push(e);
      if ('MBP'.includes(p.p)) lips.push(e);
    });
  }
  const within = (a: number[]) => `${((100 * a.filter((x) => x <= 45).length) / a.length).toFixed(1)}%`;
  console.log(`${name}: ${off.length} sounds, ${within(off)} within 45 ms; M, B and P ${within(lips)}`);
}
report('the model in the game', now);
report('the new one', made);
if (out) writeFileSync(out, JSON.stringify(made));
