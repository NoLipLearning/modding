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
 * People's own voices (voice/cast/, content/voices/cast.json) get only a loudness table:
 *   packages/client/public/voice/castLevels.json   the gain that brings a soft take up to talking level
 *   npm run line-lengths -- --cast     writes just that one
 *
 *   npm run line-lengths -- --check    reads the tables back and fails if a clip would be heard
 *                                      with more than a twentieth of a second of silence on it
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus } from 'node:os';

const VOICE_DIR = 'packages/client/public/voice';
const OUT = 'content/dialogue/lineLengths.json';
const TRIM = `${VOICE_DIR}/trim.json`;
const CAST_LEVELS = `${VOICE_DIR}/castLevels.json`;
/** Quieter than this for this long counts as silence. */
const SILENCE_DB = -42;
const SILENCE_S = 0.03;
/** Kept on each side of the voice so a soft first or last sound is not clipped. */
const PAD = 0.04;
/** The most silence a clip may be heard with at either end. */
const MAX_EDGE = 0.05;
/**
 * How loud every voice talks (dB below full, the part with voice in it only). The officer's recordings sit at
 * -14.7, and the measured bodycam has the other person about 1 dB under. Dispatch goes through the shoulder
 * radio, which is louder by itself, so it goes in lower and comes out level with the officer.
 */
const TALK_DB = -15.7;
const LEVEL_DB: Record<string, number> = { officer: -14.7, dispatch: -22.6 };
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
  const end = lastStart !== undefined && lastStart > start && lastEnd >= dur - 0.03 ? lastStart : dur;
  return { id, dur, start: Math.min(start, dur), end: Math.max(end, start) };
}

async function build(): Promise<void> {
  const heard = await each(Object.keys(index).sort(), async (id) => {
    const file = `${VOICE_DIR}/${index[id]}`;
    const m = existsSync(file) ? await measure(id, file) : null;
    return m && { m, voice: await voicedLevel(file) };
  });
  const seconds: Record<string, number> = {};
  const clips: Record<string, [number, number, number]> = {};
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
  if (bad || none) process.exit(1);
}

type Heard = { level: number; peak: number };

/** The level of the voiced part of a clip (so a short word with a long tail isn't taken for a soft one) and its loudest moment. */
async function voicedLevel(file: string): Promise<Heard | null> {
  const run = await ffmpeg(['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-']);
  if (!run.ok || !run.out.length) return null;
  const x = new Float32Array(
    run.out.buffer.slice(run.out.byteOffset, run.out.byteOffset + (run.out.length & ~3)) as ArrayBuffer,
  );
  const frame = 800;
  const power: number[] = [];
  let peak = 0;
  for (let i = 0; i + frame <= x.length; i += frame) {
    let e = 0;
    for (let j = i; j < i + frame; j++) {
      e += x[j]! * x[j]!;
      peak = Math.max(peak, Math.abs(x[j]!));
    }
    power.push(e / frame);
  }
  const top = Math.max(0, ...power);
  const voiced = power.filter((p) => p > top * 0.01);
  if (!voiced.length || top <= 0) return null;
  return { level: 10 * Math.log10(voiced.reduce((a, b) => a + b, 0) / voiced.length), peak };
}

/** The gain that brings a clip to this level, as far as it goes without crackling. */
const gainTo = (db: number, { level, peak }: Heard): number =>
  Math.min(10 ** ((db - level) / 20), Math.max(GAIN_FREE, Math.min(GAIN_MAX, 1 / peak)));

/** A person needs this many takes before their usual level says anything. */
const ENOUGH_TAKES = 5;

/**
 * A soft take is brought all the way up. One louder than talk was probably meant, so it stays louder than the
 * person's others; but somebody whose takes are nearly all loud was only recorded loud, and all of them come
 * down together until their usual line is at talking level.
 */
async function castLevels(): Promise<void> {
  const cast = JSON.parse(readFileSync('content/voices/cast.json', 'utf8')) as {
    seconds: Record<string, number>;
  };
  const levels: Record<string, Heard> = {};
  const by: Record<string, number[]> = {};
  let unreadable = 0;
  const ids = Object.keys(cast.seconds).sort();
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
    if (!id.includes('/reaction/')) (by[id.split('/')[0]!] ??= []).push(level);
  }
  const out: Record<string, number> = {};
  for (const [id, heard] of Object.entries(levels)) {
    const mine = (by[id.split('/')[0]!] ?? []).sort((a, b) => a - b);
    const usual = mine.length < ENOUGH_TAKES ? TALK_DB : mine[Math.floor(mine.length / 2)]!;
    // Screams stay screams.
    const down = id.includes('/reaction/') ? 0 : Math.max(0, usual - TALK_DB);
    const gain = gainTo(Math.max(TALK_DB, heard.level - down), heard);
    if (Math.abs(gain - 1) > 0.05) out[id] = round(gain);
  }
  writeFileSync(CAST_LEVELS, `${JSON.stringify(out, null, 0).replaceAll(',', ',\n')}\n`);
  console.log(
    `${Object.keys(cast.seconds).length} of people's own takes: ${Object.keys(out).length} brought to talking level${unreadable ? `, ${unreadable} unreadable` : ''}. Written: ${CAST_LEVELS}.`,
  );
}

if (process.argv.includes('--check')) await check();
else {
  if (!process.argv.includes('--cast')) await build();
  await castLevels();
}
