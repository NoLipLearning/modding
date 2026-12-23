/**
 * How long every recorded line takes to say, and where the voice sits in its file: `npm run line-lengths`.
 * Reads each clip in packages/client/public/voice/ (through voice/index.json, so your own
 * recordings count over the AI ones) with ffmpeg and writes two tables:
 *   content/dialogue/lineLengths.json            seconds of voice in each line (the sim's timing)
 *   packages/client/public/voice/trim.json       per clip: [start, seconds, gain]
 * The game plays only the part of a clip between the silence at its start and end, and evens out
 * how loud each speaker's lines are, so nothing is cut from the files themselves. Run this after
 * every voice run. A line with no clip gets an estimate from its word count at run time.
 *
 * People's own voices (voice/cast/, content/voices/cast.json) get only a loudness table:
 *   packages/client/public/voice/castLevels.json   the gain that brings a soft take up to talking level
 *   npm run line-lengths -- --cast     writes just that one
 *
 *   npm run line-lengths -- --check    reads the tables back and fails if a clip would be heard
 *                                      with more than a twentieth of a second of silence on it
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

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
/** Loudness is evened out towards each speaker's usual level, within these limits. */
const GAIN_MIN = 0.6;
const GAIN_MAX = 1.6;

type Measured = { id: string; dur: number; start: number; end: number; mean: number };
const round = (n: number, p = 100) => Math.round(n * p) / p;
const index = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;

/** One pass of ffmpeg over a clip: its length, the silence at each end, and its average level. */
function measure(id: string, file: string): Measured | null {
  // ffmpeg writes its report to stderr.
  const run = spawnSync(
    'ffmpeg',
    [
      '-hide_banner',
      '-nostats',
      '-i',
      file,
      '-af',
      `silencedetect=noise=${SILENCE_DB}dB:d=${SILENCE_S},volumedetect`,
      '-f',
      'null',
      '-',
    ],
    { encoding: 'utf8' },
  );
  const log = `${run.stderr ?? ''}`;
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
  const mean = Number(/mean_volume: (-?[\d.]+) dB/.exec(log)?.[1] ?? 'NaN');
  return { id, dur, start: Math.min(start, dur), end: Math.max(end, start), mean };
}

function build(): void {
  const all: Measured[] = [];
  let missing = 0;
  for (const id of Object.keys(index).sort()) {
    const file = `${VOICE_DIR}/${index[id]}`;
    const m = existsSync(file) ? measure(id, file) : null;
    if (m) all.push(m);
    else missing++;
  }
  // Each speaker's usual level: the middle one of their clips.
  const usual: Record<string, number> = {};
  for (const voice of new Set(all.map((m) => m.id.split('/')[0]!))) {
    const levels = all
      .filter((m) => m.id.startsWith(`${voice}/`) && Number.isFinite(m.mean))
      .map((m) => m.mean)
      .sort((a, b) => a - b);
    usual[voice] = levels[Math.floor(levels.length / 2)] ?? 0;
  }
  const seconds: Record<string, number> = {};
  const clips: Record<string, [number, number, number]> = {};
  let trimmed = 0;
  let levelled = 0;
  for (const m of all) {
    const from = Math.max(0, m.start - PAD);
    const to = Math.min(m.dur, m.end + PAD);
    const len = Math.max(0.1, to - from);
    const want = usual[m.id.split('/')[0]!]!;
    const gain = Number.isFinite(m.mean)
      ? Math.min(GAIN_MAX, Math.max(GAIN_MIN, 10 ** ((want - m.mean) / 20)))
      : 1;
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
function check(): void {
  const trim = (JSON.parse(readFileSync(TRIM, 'utf8')) as { clips: Record<string, [number, number, number]> })
    .clips;
  let bad = 0;
  let worst = 0;
  let none = 0;
  for (const id of Object.keys(index).sort()) {
    const t = trim[id];
    const file = `${VOICE_DIR}/${index[id]}`;
    if (!t) {
      none++;
      continue;
    }
    const m = existsSync(file) ? measure(id, file) : null;
    if (!m) continue;
    // Silence left inside the window that is played.
    const lead = Math.max(0, m.start - t[0]);
    const tail = Math.max(0, t[0] + t[1] - m.end);
    worst = Math.max(worst, lead, tail);
    if (lead > MAX_EDGE || tail > MAX_EDGE) {
      bad++;
      if (bad <= 10) console.log(`  ${id}: ${lead.toFixed(3)} s before, ${tail.toFixed(3)} s after`);
    }
  }
  console.log(
    `${Object.keys(trim).length} clips checked: the most silence heard at either end is ${worst.toFixed(3)} s (limit ${MAX_EDGE} s).`,
  );
  if (none) console.log(`${none} clips are not in the table yet: run "npm run line-lengths".`);
  if (bad || none) process.exit(1);
}

/**
 * How loud people talk against the officer (dB below full, the part with voice in it only): his
 * recordings sit at -14.7, and the measured bodycam has the other person about 1 dB under.
 */
const CAST_LEVEL_DB = -15.7;
/** Some designed voices record very softly (Kara next door talks at -39 dB), so there is room for 24 dB. */
const CAST_GAIN_MAX = 16;
/** Past this gain the loudest moment may not go over full volume, or a soft take would crackle. */
const CAST_GAIN_FREE = 5;

/** The level of the voiced part of a clip and its loudest moment, so a short word with a long tail isn't taken for a soft one. */
function voicedLevel(file: string): { level: number; peak: number } | null {
  const run = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', '16000', '-'],
    { maxBuffer: 1 << 26 },
  );
  if (run.status !== 0 || !run.stdout.length) return null;
  const x = new Float32Array(
    run.stdout.buffer.slice(run.stdout.byteOffset, run.stdout.byteOffset + (run.stdout.length & ~3)),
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

/** A soft take is brought all the way up; one louder than talk is left alone, since it was probably meant. */
function castLevels(): void {
  const cast = JSON.parse(readFileSync('content/voices/cast.json', 'utf8')) as {
    seconds: Record<string, number>;
  };
  const out: Record<string, number> = {};
  let unreadable = 0;
  for (const id of Object.keys(cast.seconds).sort()) {
    const file = `${VOICE_DIR}/cast/${id}.m4a`;
    const heard = existsSync(file) ? voicedLevel(file) : null;
    if (heard === null) {
      unreadable++;
      continue;
    }
    const wanted = 10 ** ((CAST_LEVEL_DB - heard.level) / 20);
    const room = Math.max(CAST_GAIN_FREE, Math.min(CAST_GAIN_MAX, 1 / heard.peak));
    const gain = Math.min(wanted, room);
    if (gain > 1.05) out[id] = round(gain);
  }
  writeFileSync(CAST_LEVELS, `${JSON.stringify(out, null, 0).replaceAll(',', ',\n')}\n`);
  console.log(
    `${Object.keys(cast.seconds).length} of people's own takes: ${Object.keys(out).length} brought up to talking level${unreadable ? `, ${unreadable} unreadable` : ''}. Written: ${CAST_LEVELS}.`,
  );
}

if (process.argv.includes('--check')) check();
else {
  if (!process.argv.includes('--cast')) build();
  castLevels();
}
