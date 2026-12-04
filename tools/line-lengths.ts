/**
 * How long every recorded line takes to say: `npm run line-lengths`.
 * Reads each clip in packages/client/public/voice/ (through voice/index.json, so your own
 * recordings count over the AI ones) with ffprobe and writes content/dialogue/lineLengths.json.
 * The sim uses the table to know when a line ends, so run this after every voice run.
 * A line with no clip gets an estimate from its word count at run time (see `estimateLineSeconds`).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const VOICE_DIR = 'packages/client/public/voice';
const OUT = 'content/dialogue/lineLengths.json';
const index = (
  JSON.parse(readFileSync(`${VOICE_DIR}/index.json`, 'utf8')) as { clips: Record<string, string> }
).clips;
const seconds: Record<string, number> = {};
let missing = 0;
for (const id of Object.keys(index).sort()) {
  const file = `${VOICE_DIR}/${index[id]}`;
  if (!existsSync(file)) {
    missing++;
    continue;
  }
  const probe = ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file];
  const s = Number(execFileSync('ffprobe', probe, { encoding: 'utf8' }));
  if (Number.isFinite(s) && s > 0) seconds[id] = Math.round(s * 100) / 100;
  else missing++;
}
writeFileSync(OUT, `${JSON.stringify({ seconds }, null, 1)}\n`);
console.log(
  `${Object.keys(seconds).length} line lengths written to ${OUT}${missing ? `, ${missing} clips unreadable` : ''}.`,
);
