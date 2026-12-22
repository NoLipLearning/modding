/**
 * `npm run video -- <video file> [captions.vtt]`: everything needed to study a video, in a folder next to it.
 *
 *   sheets/    contact sheets, a frame every two seconds, stamped with the time
 *   frames/    those frames one by one (0014.jpg is second 14), for `npm run match`
 *   heard.txt  what a speech tool hears, with times; [word?] is one it isn't sure of: listen again
 *   pauses.txt the silences: these set the gaps between our lines
 *   said.txt   the same words as YouTube's own captions, if given, to compare with heard.txt
 *
 * The first run fetches the speech tool (faster-whisper) into ~/.cache. Keep the folder outside the repository.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, parse, resolve } from 'node:path';

const [video, vtt] = process.argv.slice(2);
if (!video || !existsSync(video)) {
  console.log('Which video? npm run video -- <file> [captions.vtt]');
  process.exit(1);
}
const EVERY = 2;
const out = join(resolve(parse(video).dir), `${parse(video).name}-study`);
for (const d of ['sheets', 'frames']) mkdirSync(join(out, d), { recursive: true });
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status) throw new Error(`${cmd}: ${r.stderr || r.error}`);
  return r;
};
const ff = (...args) => run('ffmpeg', ['-hide_banner', '-y', '-i', resolve(video), ...args]);

ff('-vf', `fps=1/${EVERY}:round=up,scale=960:-2`, '-start_number', '0', join(out, 'frames', 'n%04d.jpg'));
for (const f of readdirSync(join(out, 'frames')).filter((f) => f.startsWith('n')))
  renameSync(
    join(out, 'frames', f),
    join(out, 'frames', `${String(Number(f.slice(1, 5)) * EVERY).padStart(4, '0')}.jpg`),
  );
const stamp = `drawtext=text='%{pts\\:hms}':x=8:y=8:fontsize=26:fontcolor=white:box=1:boxcolor=black@0.6`;
ff('-vf', `fps=1/${EVERY}:round=up,scale=480:-2,${stamp},tile=4x5`, join(out, 'sheets', 'sheet-%02d.jpg'));

const quiet = ff('-af', 'silencedetect=noise=-32dB:d=0.6', '-f', 'null', '-').stderr;
const pauses = [...quiet.matchAll(/silence_end: ([\d.]+) \| silence_duration: ([\d.]+)/g)].map(
  ([, end, long]) => `${(end - long).toFixed(1)}  quiet for ${Number(long).toFixed(1)} s`,
);
writeFileSync(join(out, 'pauses.txt'), `${pauses.join('\n') || 'no real silence: noise all through'}\n`);

if (vtt) {
  const lines = [];
  let at = '';
  for (const l of readFileSync(vtt, 'utf8').split('\n')) {
    const t = /^(\d\d:\d\d:\d\d)\.\d+ -->/.exec(l);
    if (t) at = t[1];
    else {
      const text = l.replace(/<[^>]*>/g, '').replaceAll('&gt;', '>').replaceAll('&amp;', '&').trim();
      // YouTube's captions repeat each line as they scroll.
      if (at && text && !/^\d+$/.test(text) && lines.at(-1)?.text !== text) lines.push({ at, text });
    }
  }
  writeFileSync(join(out, 'said.txt'), lines.map((l) => `${l.at} ${l.text}`).join('\n') + '\n');
}

const env = join(homedir(), '.cache', 'paid-leave-hear');
const py = join(env, process.platform === 'win32' ? 'Scripts/python.exe' : 'bin/python');
try {
  if (!existsSync(py)) {
    run(process.platform === 'win32' ? 'python' : 'python3', ['-m', 'venv', env]);
    run(py, ['-m', 'pip', '-q', 'install', 'faster-whisper']);
  }
  writeFileSync(join(out, 'heard.txt'), run(py, ['-I', resolve('tools/hear.py'), resolve(video)]).stdout);
} catch (e) {
  console.log(`No heard.txt: the speech tool did not run.\n${String(e).slice(0, 400)}`);
}
console.log(out);
