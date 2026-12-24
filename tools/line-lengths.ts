/**
 * How long every recorded line takes to say, and where the voice sits in its file: `npm run line-lengths`.
 * Reads each clip in packages/client/public/voice/ (through voice/index.json, so your own
 * recordings count over the AI ones) with ffmpeg and writes two tables:
 *   content/dialogue/lineLengths.json            seconds of voice in each line (the sim's timing)
 *   packages/client/public/voice/trim.json       per clip: [start, seconds, gain]
 * The game plays only the part of a clip between the silence at its start and end, and brings every
 * voice to the same talking level (LEVEL_DB), so nothing is cut from the files themselves. Run this after
 * every voice run. A line with no clip gets an estimate from its word count at run time.
 *
 * Loudness is measured the way broadcasters do (ITU-R BS.1770's weighting, so a deep voice and a thin one
 * that measure the same also sound the same), and everybody is brought to one level. A shout is not left
 * louder here: which lines are shouts, and how much they stand out, is worked out from the words when they
 * are played (`effort` in voiceTone.ts), so it is the same for every voice.
 *
 * People's own voices (voice/cast/, content/voices/cast.json) get only a loudness table:
 *   packages/client/public/voice/castLevels.json   the gain that brings a take to talking level
 *   packages/client/public/voice/castTrim.json     [start, seconds] of the takes with dead air at an end
 *   content/voices/cast.json                       those takes' seconds, so the game waits for the voice only
 *   npm run line-lengths -- --cast     writes just that one
 *
 *   npm run line-lengths -- --since <commit>   measures only the clips added or changed since then (seconds, not minutes)
 *   npm run line-lengths -- --levels   checks a few takes of every voice: is anybody louder or softer than the rest?
 *   npm run line-lengths -- --check    reads the tables back and fails if a clip would be heard
 *                                      with more than a twentieth of a second of silence on it
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';

const VOICE_DIR = 'packages/client/public/voice';
const OUT = 'content/dialogue/lineLengths.json';
const TRIM = `${VOICE_DIR}/trim.json`;
const CAST_LEVELS = `${VOICE_DIR}/castLevels.json`;
const CAST_TRIM = `${VOICE_DIR}/castTrim.json`;
const CAST = 'content/voices/cast.json';
/** Quieter than this for this long counts as silence. */
const SILENCE_DB = -42;
const SILENCE_S = 0.03;
/** Kept on each side of the voice so a soft first or last sound is not clipped. */
const PAD = 0.04;
/** The most silence a clip may be heard with at either end. */
const MAX_EDGE = 0.05;
/** A person's own take is only cut where this much dead air or more stands at an end. */
const CAST_EDGE = 0.25;
/** This far under the voice a take is dead air (or its hiss), and a sound shorter than this many hundredths is a click. */
const CAST_SILENCE_DB = -36;
const CLICK = 3;
/** Unless it is this strong: the t or k that ends a word can be a burst that short. */
const BURST_DB = -28;
/** Kept on each side of a person's own take, for the breath and the ring of the voice. */
const CAST_PAD = 0.08;
/** Sound cards write clips in blocks: ffmpeg's length can be this much past the last sample it hands over. */
const BLOCKS_S = 0.1;
/**
 * How loud every voice talks (weighted dB below full, the part with voice in it only): the same for everybody
 * (Eric, Dec 23). Dispatch goes through the shoulder radio, which is louder by itself, so it goes in lower and
 * comes out level with the rest.
 */
const TALK_DB = -15.7;
const LEVEL_DB: Record<string, number> = { dispatch: -28 };
/** How far a take may be heard from that level. */
const MAX_UNEVEN_DB = 1;
/** Limits on that gain. The softest recordings (the narrator's, Kara next door's) need eleven to fifteen times. */
const GAIN_MIN = 0.4;
const GAIN_MAX = 16;
/** Past this gain the loudest moment of a clip may not go over full volume, or a soft take would crackle. */
const GAIN_FREE = 5;
/** Under this a recording has nobody in it. */
const SILENT_DB = -60;

type Measured = { id: string; dur: number; start: number; end: number };
const round = (n: number, p = 100) => Math.round(n * p) / p;
const index = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;

/** `--since <commit>`: the clip files that are new or different since then. Missing: measure everything. */
const sinceAt = process.argv.indexOf('--since');
const changed =
  sinceAt < 0
    ? null
    : new Set(
        execFileSync(
          'git',
          ['diff', '--name-only', '--diff-filter=d', process.argv[sinceAt + 1] ?? '', '--', VOICE_DIR],
          { encoding: 'utf8', maxBuffer: 1 << 28 },
        ).split('\n'),
      );
const wanted = (file: string): boolean => !changed || changed.has(file);

/** Runs ffmpeg and hands back what it wrote. */
function ffmpeg(args: string[]): Promise<{ ok: boolean; out: Buffer; err: string }> {
  return new Promise((done) => {
    const run = spawn('ffmpeg', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const out: Buffer[] = [];
    let err = '';
    run.stdout.on('data', (b: Buffer) => out.push(b));
    run.stderr.on('data', (b: Buffer) => (err += b.toString()));
    run.on('error', () => done({ ok: false, out: Buffer.alloc(0), err }));
    run.on('close', (code) => done({ ok: code === 0, out: Buffer.concat(out), err }));
  });
}

/** `fn` over every item, one per processor core at a time (one by one, a full run took over half an hour). */
async function each<T, R>(items: T[], fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array<R>(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]!);
    }
  };
  await Promise.all(cpus().map(worker));
  return out;
}

/** One pass of ffmpeg over a clip: its length and the silence at each end. */
async function measure(id: string, file: string): Promise<Measured | null> {
  // ffmpeg writes its report to stderr.
  const { err: log } = await ffmpeg([
    '-hide_banner',
    '-nostats',
    '-i',
    file,
    '-af',
    `silencedetect=noise=${SILENCE_DB}dB:d=${SILENCE_S}`,
    '-f',
    'null',
    '-',
  ]);
  const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(log);
  if (!d) return null;
  const dur = Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]);
  if (!(dur > 0)) return null;
  const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map((m) => Math.max(0, Number(m[1])));
  const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  // Silence that starts the file, and silence that runs to its end.
  const start = starts.length && starts[0]! <= 0.01 && ends.length ? ends[0]! : 0;
  const lastStart = starts.at(-1);
  const lastEnd = ends.length === starts.length ? ends.at(-1)! : dur;
  const end = lastStart !== undefined && lastStart > start && lastEnd >= dur - BLOCKS_S ? lastStart : dur;
  return { id, dur, start: Math.min(start, dur), end: Math.max(end, start) };
}

async function build(): Promise<void> {
  const ids = Object.keys(index)
    .sort()
    .filter((id) => wanted(`${VOICE_DIR}/${index[id]}`));
  const heard = await each(ids, async (id) => {
    const file = `${VOICE_DIR}/${index[id]}`;
    const m = existsSync(file) ? await measure(id, file) : null;
    return m && { m, voice: await voicedLevel(file) };
  });
  const seconds: Record<string, number> = {};
  const clips: Record<string, [number, number, number]> = {};
  if (changed) {
    const had = (JSON.parse(readFileSync(TRIM, 'utf8')) as { clips: typeof clips }).clips;
    for (const id of Object.keys(index).sort())
      if (had[id]) {
        clips[id] = had[id];
        seconds[id] = round(had[id][1]);
      }
  }
  let trimmed = 0;
  let levelled = 0;
  const all = heard.filter((h) => h !== null);
  const missing = heard.length - all.length;
  for (const { m, voice } of all) {
    const from = Math.max(0, m.start - PAD);
    const to = Math.min(m.dur, m.end + PAD);
    const len = Math.max(0.1, to - from);
    const want = LEVEL_DB[m.id.split('/')[0]!] ?? TALK_DB;
    const gain = voice === null ? 1 : Math.max(GAIN_MIN, gainTo(want, voice));
    seconds[m.id] = round(len);
    clips[m.id] = [round(from, 1000), round(len, 1000), round(gain)];
    if (m.dur - len > MAX_EDGE) trimmed++;
    if (Math.abs(gain - 1) > 0.1) levelled++;
  }
  writeFileSync(OUT, `${JSON.stringify({ seconds }, null, 1)}\n`);
  writeFileSync(TRIM, `${JSON.stringify({ silenceDb: SILENCE_DB, pad: PAD, clips })}\n`);
  console.log(
    `${all.length} clips measured${missing ? `, ${missing} unreadable` : ''}: ${trimmed} had silence trimmed, ${levelled} had their loudness evened out.`,
  );
  console.log(`Written: ${OUT} and ${TRIM}.`);
}

/** Reads the tables back and measures what would be heard at each end of every clip. */
async function check(): Promise<void> {
  const trim = (JSON.parse(readFileSync(TRIM, 'utf8')) as { clips: Record<string, [number, number, number]> })
    .clips;
  let bad = 0;
  let worst = 0;
  let none = 0;
  await each(Object.keys(index).sort(), async (id) => {
    const t = trim[id];
    const file = `${VOICE_DIR}/${index[id]}`;
    if (!t) {
      none++;
      return;
    }
    const m = existsSync(file) ? await measure(id, file) : null;
    if (!m) return;
    // Silence left inside the window that is played.
    const lead = Math.max(0, m.start - t[0]);
    const tail = Math.max(0, t[0] + t[1] - m.end);
    worst = Math.max(worst, lead, tail);
    if (lead > MAX_EDGE || tail > MAX_EDGE) {
      bad++;
      if (bad <= 10) console.log(`  ${id}: ${lead.toFixed(3)} s before, ${tail.toFixed(3)} s after`);
    }
  });
  console.log(
    `${Object.keys(trim).length} clips checked: the most silence heard at either end is ${worst.toFixed(3)} s (limit ${MAX_EDGE} s).`,
  );
  if (none) console.log(`${none} clips are not in the table yet: run "npm run line-lengths".`);
  const uneven = await checkLevels(trim);
  if (bad || none || uneven) process.exit(1);
}

/** A few takes of every voice with their gain on: how far from everybody else's level they are heard. */
async function checkLevels(trim: Record<string, [number, number, number]>): Promise<number> {
  const cast = JSON.parse(readFileSync(CAST_LEVELS, 'utf8')) as Record<string, number>;
  const by: Record<string, { id: string; file: string; gain: number; want: number }[]> = {};
  for (const [id, [, , gain]] of Object.entries(trim)) {
    const voice = id.split('/')[0]!;
    if (index[id])
      (by[voice] ??= []).push({
        id,
        file: `${VOICE_DIR}/${index[id]}`,
        gain,
        want: LEVEL_DB[voice] ?? TALK_DB,
      });
  }
  for (const [id, gain] of Object.entries(cast))
    if (!id.includes('/reaction/'))
      (by[`cast/${id.split('/')[0]}`] ??= []).push({
        id,
        file: `${VOICE_DIR}/cast/${id}.m4a`,
        gain,
        want: TALK_DB,
      });
  const some = Object.values(by).flatMap((t) =>
    [0.1, 0.35, 0.6, 0.85].map((k) => t[Math.floor(k * t.length)]!),
  );
  let uneven = 0;
  await each([...new Set(some)], async ({ id, file, gain, want }) => {
    const heard = await voicedLevel(file);
    if (!heard) return;
    const off = heard.level + 20 * Math.log10(gain) - want;
    // A take with one sharp peak can't be lifted all the way.
    if (off > MAX_UNEVEN_DB || (off < -MAX_UNEVEN_DB && heard.peak * gain < 0.95)) {
      uneven++;
      console.log(`  ${id}: heard ${off.toFixed(1)} dB away from everybody else`);
    }
  });
  console.log(`${Object.keys(by).length} voices checked for loudness: ${uneven} takes are uneven.`);
  return uneven;
}

/** `from`, `to`: where the voice starts and ends in the take; `dur`: how long the take is (seconds). */
type Heard = { level: number; peak: number; from: number; to: number; dur: number };

const RATE = 16000;
/** The two filters of BS.1770 at this sample rate: a lift of 4 dB from about 1.7 kHz up, and a cut below 38 Hz. */
const WEIGHTING = (() => {
  const at = (f: number) => Math.tan((Math.PI * f) / RATE);
  let k = at(1681.974);
  let q = 0.70718;
  const high = 10 ** (4 / 20);
  const mid = high ** 0.49967;
  let a = 1 + k / q + k * k;
  const shelf = [
    (high + (mid * k) / q + k * k) / a,
    (2 * (k * k - high)) / a,
    (high - (mid * k) / q + k * k) / a,
    (2 * (k * k - 1)) / a,
    (1 - k / q + k * k) / a,
  ];
  k = at(38.135);
  q = 0.50033;
  a = 1 + k / q + k * k;
  return [shelf, [1, -2, 1, (2 * (k * k - 1)) / a, (1 - k / q + k * k) / a]];
})();
/** The sound as the ear weighs it. */
function weighted(x: Float32Array): Float32Array {
  const y = new Float32Array(x);
  for (const [b0, b1, b2, a1, a2] of WEIGHTING as [number, number, number, number, number][]) {
    let z1 = 0;
    let z2 = 0;
    for (let i = 0; i < y.length; i++) {
      const v = y[i]!;
      const o = b0 * v + z1;
      z1 = b1 * v - a1 * o + z2;
      z2 = b2 * v - a2 * o;
      y[i] = o;
    }
  }
  return y;
}

/** The level of the voiced part of a clip (so a short word with a long tail isn't taken for a soft one) and its loudest moment. */
async function voicedLevel(file: string): Promise<Heard | null> {
  const run = await ffmpeg(['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-']);
  if (!run.ok || !run.out.length) return null;
  const x = new Float32Array(
    run.out.buffer.slice(run.out.byteOffset, run.out.byteOffset + (run.out.length & ~3)) as ArrayBuffer,
  );
  const w = weighted(x);
  const frame = 800;
  const power: number[] = [];
  let peak = 0;
  for (let i = 0; i + frame <= x.length; i += frame) {
    let e = 0;
    for (let j = i; j < i + frame; j++) {
      e += w[j]! * w[j]!;
      peak = Math.max(peak, Math.abs(x[j]!));
    }
    power.push(e / frame);
  }
  const top = Math.max(0, ...power);
  const voiced = power.filter((p) => p > top * 0.01);
  if (!voiced.length || top <= 0) return null;
  const mean = voiced.reduce((a, b) => a + b, 0) / voiced.length;
  const floor = mean * 10 ** (CAST_SILENCE_DB / 10);
  const step = RATE / 100;
  const loud: number[] = [];
  let on = 0;
  for (let i = 0; i + step <= w.length; i += step) {
    let e = 0;
    for (let j = i; j < i + step; j++) e += w[j]! * w[j]!;
    on = e / step > floor ? on + 1 : 0;
    if (on === CLICK) for (let k = CLICK - 1; k > 0; k--) loud.push(i - k * step);
    if (on >= CLICK || e / step > mean * 10 ** (BURST_DB / 10)) loud.push(i);
  }
  return {
    level: 10 * Math.log10(mean),
    peak,
    from: (loud[0] ?? 0) / RATE,
    to: loud.length ? (loud.at(-1)! + step) / RATE : x.length / RATE,
    dur: x.length / RATE,
  };
}

/** The gain that brings a clip to this level, as far as it goes without crackling. */
const gainTo = (db: number, { level, peak }: Heard): number =>
  Math.min(10 ** ((db - level) / 20), Math.max(GAIN_FREE, Math.min(GAIN_MAX, 1 / peak)));

/** Every take goes to talking level, up or down. Screams with no words in them only ever go up. */
async function castLevels(): Promise<void> {
  const cast = JSON.parse(readFileSync(CAST, 'utf8')) as { seconds: Record<string, number> };
  const levels: Record<string, Heard> = {};
  let unreadable = 0;
  const ids = Object.keys(cast.seconds)
    .sort()
    .filter((id) => wanted(`${VOICE_DIR}/cast/${id}.m4a`));
  const takes = await each(ids, async (id) => {
    const file = `${VOICE_DIR}/cast/${id}.m4a`;
    return existsSync(file) ? voicedLevel(file) : null;
  });
  for (const [i, id] of ids.entries()) {
    const heard = takes[i];
    if (!heard) {
      unreadable++;
      continue;
    }
    const { level } = heard;
    if (level < SILENT_DB) console.log(`  ${id}: there is no voice in this take, record it again.`);
    levels[id] = heard;
  }
  const read = (file: string) => (changed ? JSON.parse(readFileSync(file, 'utf8')) : {}) as unknown;
  const out = read(CAST_LEVELS) as Record<string, number>;
  const windows = read(CAST_TRIM) as Record<string, [from: number, seconds: number]>;
  for (const [id, heard] of Object.entries(levels)) {
    const lead = heard.from >= CAST_EDGE ? heard.from - CAST_PAD : 0;
    const end = heard.dur - heard.to >= CAST_EDGE ? heard.to + CAST_PAD : heard.dur;
    if (lead || end < heard.dur) {
      windows[id] = [round(lead, 1000), round(end - lead, 1000)];
      cast.seconds[id] = windows[id][1];
    } else {
      // A new take in place of an old one that had dead air: the old window doesn't fit it.
      delete windows[id];
      if (Math.abs(cast.seconds[id]! - heard.dur) > 0.1) cast.seconds[id] = round(heard.dur);
    }
    const want = id.includes('/reaction/') ? Math.max(TALK_DB, heard.level) : TALK_DB;
    const gain = Math.max(GAIN_MIN, gainTo(want, heard));
    // Every take is in the table, so a test can tell when a new group of voices was never measured.
    out[id] = round(gain);
  }
  writeFileSync(CAST_TRIM, `${JSON.stringify(windows).replaceAll('],', '],\n')}\n`);
  writeFileSync(CAST, `${JSON.stringify(cast, null, 2)}\n`);
  console.log(`${Object.keys(windows).length} of them had dead air at an end: ${CAST_TRIM}.`);
  writeFileSync(CAST_LEVELS, `${JSON.stringify(out, null, 0).replaceAll(',', ',\n')}\n`);
  console.log(
    `${Object.keys(cast.seconds).length} of people's own takes: ${Object.keys(out).length} brought to talking level${unreadable ? `, ${unreadable} unreadable` : ''}. Written: ${CAST_LEVELS}.`,
  );
}

if (process.argv.includes('--check')) await check();
else if (process.argv.includes('--levels')) {
  const { clips } = JSON.parse(readFileSync(TRIM, 'utf8')) as {
    clips: Record<string, [number, number, number]>;
  };
  if (await checkLevels(clips)) process.exit(1);
} else {
  if (!process.argv.includes('--cast')) await build();
  await castLevels();
}
