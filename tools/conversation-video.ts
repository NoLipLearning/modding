/**
 * Turns one conversation script into a video you can listen to: the recorded clips at the moment
 * each would be heard, with the caption on screen. Lines with no clip yet are a soft murmur, as in
 * the game. Needs ffmpeg. Usage:
 *   npm run conversations -- --out conversations --json
 *   npx tsx tools/conversation-video.ts conversations/02-stop-nervous-steady.json out.mp4
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { lineKey } from '@ci/shared';

type Heard = { who: string; voice: string; text: string; heardAt: number; endedAt: number };
const [src, out] = process.argv.slice(2);
if (!src || !out) throw new Error('usage: conversation-video.ts <lines.json> <out.mp4>');
const VOICE_DIR = 'packages/client/public/voice';
const index = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;
const trim = (
  JSON.parse(readFileSync(`${VOICE_DIR}/trim.json`, 'utf8')) as {
    clips: Record<string, [number, number, number]>;
  }
).clips;
const lines = JSON.parse(readFileSync(src, 'utf8')) as Heard[];
const total = Math.max(...lines.map((l) => l.endedAt)) + 1.5;

// Captions: one row per speaker so two people (or the radio) can show at once.
const COLOUR: Record<string, string> = {
  officer: '&H00FFD27A',
  dispatch: '&H0080E0FF',
  driver: '&H00FFFFFF',
};
const ROW: Record<string, number> = { dispatch: 120, officer: 400, driver: 560 };
const stamp = (t: number) => {
  const cs = Math.round(t * 100);
  const p = (n: number, w = 2) => String(n).padStart(w, '0');
  return `${Math.floor(cs / 360000)}:${p(Math.floor(cs / 6000) % 60)}:${p(Math.floor(cs / 100) % 60)}.${p(cs % 100)}`;
};
const ass = [
  '[Script Info]',
  'ScriptType: v4.00+',
  'PlayResX: 1280',
  'PlayResY: 720',
  'WrapStyle: 0',
  '',
  '[V4+ Styles]',
  'Format: Name, Fontname, Fontsize, PrimaryColour, OutlineColour, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV',
  'Style: d,DejaVu Sans,34,&H00FFFFFF,&H00000000,1,2,0,8,80,80,0',
  '',
  '[Events]',
  'Format: Layer, Start, End, Style, Text',
  ...lines.map((l) => {
    const y = ROW[l.voice] ?? 560;
    const clip = index[`${l.voice}/${lineKey(l.text)}`];
    const note = clip ? '' : '{\\fs22\\c&H00909090&}  (no voice yet)';
    return `Dialogue: 0,${stamp(l.heardAt)},${stamp(l.endedAt)},d,{\\an8\\pos(640,${y})\\c${COLOUR[l.voice] ?? '&H00C0FFC0'}}{\\fs24}${l.who}\\N{\\fs34}${l.text.replace(/[{}]/g, '')}${note}`;
  }),
].join('\n');
const assFile = `${out}.ass`;
writeFileSync(assFile, ass);

const inputs: string[] = [];
const filters: string[] = [];
lines.forEach((l, i) => {
  const id = `${l.voice}/${lineKey(l.text)}`;
  const file = index[id];
  const ms = Math.round(l.heardAt * 1000);
  const len = Math.max(0.1, l.endedAt - l.heardAt);
  if (file && existsSync(`${VOICE_DIR}/${file}`)) {
    const [start, seconds, gain] = trim[id] ?? [0, len, 1];
    inputs.push('-i', `${VOICE_DIR}/${file}`);
    filters.push(
      `[${i}:a]atrim=start=${start}:duration=${Math.min(seconds, len).toFixed(3)},asetpts=PTS-STARTPTS,aresample=44100,volume=${gain},afade=t=out:st=${Math.max(0, Math.min(seconds, len) - 0.04).toFixed(3)}:d=0.04,adelay=${ms}:all=1[a${i}]`,
    );
  } else {
    inputs.push('-f', 'lavfi', '-t', len.toFixed(3), '-i', 'anoisesrc=c=pink:r=44100:a=0.5');
    filters.push(`[${i}:a]bandpass=f=320:w=260,tremolo=f=5:d=0.95,volume=0.5,adelay=${ms}:all=1[a${i}]`);
  }
});
const n = lines.length;
filters.push(
  `${lines.map((_, i) => `[a${i}]`).join('')}amix=inputs=${n}:normalize=0:duration=longest,apad=whole_dur=${total.toFixed(2)}[mix]`,
);
filters.push(`color=c=0x101418:s=1280x720:r=15:d=${total.toFixed(2)},ass=${assFile}[v]`);
const r = spawnSync(
  'ffmpeg',
  [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    ...inputs,
    '-filter_complex',
    filters.join(';'),
    '-map',
    '[v]',
    '-map',
    '[mix]',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '30',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-t',
    total.toFixed(2),
    out,
  ],
  { encoding: 'utf8' },
);
if (r.status !== 0) throw new Error(r.stderr);
console.log(
  `${out}: ${n} lines, ${total.toFixed(0)} s, ${lines.filter((l) => !index[`${l.voice}/${lineKey(l.text)}`]).length} with no voice yet`,
);
