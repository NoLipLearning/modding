// The films in the menus in a form Unity plays on a Mac and on Windows. The browser's are VP9; Unity opens a .webm only when it
// is VP8, the same family and as free to sell with. Same names, same size, no sound (they never had any).
//   node build/films.mjs [folder, else Assets/StreamingAssets/menu]
// Needs ffmpeg: the one in FFMPEG, the computer's own, or else a ready-made one that is fetched once (never part of the game).
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const here = dirname(fileURLToPath(import.meta.url));
const from = resolve(here, '../../client/public/menu');

export function ffmpeg() {
  const works = (f) => spawnSync(f, ['-version'], { stdio: 'ignore' }).status === 0;
  for (const f of [process.env.FFMPEG, 'ffmpeg']) if (f && works(f)) return f;
  const kept = resolve(here, '../generated/ffmpeg');
  const get = () => createRequire(`${kept}/x.js`)('@ffmpeg-installer/ffmpeg').path;
  try {
    return get();
  } catch {
    mkdirSync(kept, { recursive: true });
    execFileSync('npm', ['install', '--prefix', kept, '--no-audit', '--no-fund', '@ffmpeg-installer/ffmpeg@1.1.0'], { stdio: 'inherit', shell: process.platform === 'win32' }); // prettier-ignore
    return get();
  }
}

/** Every film that is not there yet, or older than the browser's. */
export async function films(to) {
  const make = [];
  for (const sub of ['', 'calls']) {
    mkdirSync(join(to, sub), { recursive: true });
    for (const f of readdirSync(join(from, sub)).filter((f) => f.endsWith('.webm'))) {
      const [a, b] = [join(from, sub, f), join(to, sub, f)];
      if (!existsSync(b) || statSync(b).mtimeMs < statSync(a).mtimeMs)
        make.push([a, b, sub ? '1500k' : '6M']);
    }
  }
  if (!make.length) return;
  const tool = ffmpeg();
  for (const [a, b, most] of make)
    await promisify(execFile)(tool, ['-v', 'error', '-y', '-i', a, '-an', '-c:v', 'libvpx', '-crf', '8', '-b:v', most, '-g', '48', '-cpu-used', '2', '-threads', '8', '-pix_fmt', 'yuv420p', b], { windowsHide: true }); // prettier-ignore
  console.log(`${make.length} films are ready in ${to}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await films(resolve(process.argv[2] ?? resolve(here, '../Assets/StreamingAssets/menu')));
