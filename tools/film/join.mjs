/** Pictures to a film and one sheet of stills: node tools/film/join.mjs DIR NAME FROM FPS */
import { execFileSync } from 'node:child_process';
import { readdirSync, rmSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function join(dir, name, from, fps) {
  const frames = `${dir}/.${name}-frames`;
  const n = readdirSync(frames).length;
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a]);
  const src = ['-framerate', String(fps), '-i', `${frames}/%05d.jpg`];
  ff(...src, '-c:v', 'libx264', '-crf', '20', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${dir}/${name}.mp4`); // prettier-ignore
  // Up to twenty stills, evenly spread, the second of the call on each: one picture to look the film over.
  const every = Math.max(1, Math.ceil(n / 20));
  const rows = Math.ceil(Math.ceil(n / every) / 4);
  const clock = `drawtext=text='%{eif\\:${from}+n/${fps}\\:d}.%{eif\\:mod((${from}+n/${fps})*10\\,10)\\:d} s':x=8:y=8:fontsize=44:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=8`; // prettier-ignore
  ff(...src, '-vf', `${clock},select='not(mod(n\\,${every}))',scale=640:-2,tile=4x${rows}:padding=4`, '-frames:v', '1', '-q:v', '4', `${dir}/${name}.jpg`); // prettier-ignore
  rmSync(frames, { recursive: true, force: true });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [dir, name, from, fps] = process.argv.slice(2);
  join(dir, name, Number(from), Number(fps));
}
