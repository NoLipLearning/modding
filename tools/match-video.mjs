/**
 * `npm run match -- <folder>`: pictures of a Real Call next to the same moments of its video.
 *
 * The folder (outside the repository: it holds real people) has `match.json` and the video's frames:
 *   { "call": "real-...", "shots": [{ "name": "arrive", "frame": "arrive.jpg", "t": 4,
 *     "x": -10, "z": -28, "at": "driver", "pitch": -5 }] }
 * It writes `ours/<name>.png` and `side-by-side/<name>.jpg` (the video left, the game right).
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const dir = resolve(process.argv[2] ?? '.');
const file = join(dir, 'match.json');
if (!existsSync(file)) {
  console.log(`No match.json in ${dir}. The top of tools/match-video.mjs says what goes in it.`);
  process.exit(1);
}
const run = spawnSync('npx', ['playwright', 'test', 'e2e/matchVideo.spec.ts', '--trace', 'off'], {
  cwd: resolve('packages/client'),
  stdio: 'inherit',
  env: { ...process.env, MATCH: file },
});
if (run.status) process.exit(run.status);
mkdirSync(join(dir, 'side-by-side'), { recursive: true });
for (const s of JSON.parse(readFileSync(file, 'utf8')).shots) {
  if (!s.frame) continue;
  const half = 'scale=960:540:force_original_aspect_ratio=decrease,pad=960:540:(ow-iw)/2:(oh-ih)/2';
  const to = join(dir, 'side-by-side', `${s.name}.jpg`);
  const ff = spawnSync(
    'ffmpeg',
    ['-v', 'error', '-y', '-i', join(dir, s.frame), '-i', join(dir, 'ours', `${s.name}.png`)].concat([
      '-filter_complex',
      `[0]${half}[a];[1]${half}[b];[a][b]hstack`,
      '-frames:v',
      '1',
      to,
    ]),
    { stdio: 'inherit' },
  );
  console.log(ff.status ? `could not make ${to}` : to);
}
