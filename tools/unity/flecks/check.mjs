/**
 * Checks what flies off when something is hit (packages/unity/Assets/Scripts/Flecks/Flecks.cs) without Unity:
 *   node tools/unity/flecks/check.mjs          needs `dotnet` 8 on the path; half a minute
 * On five of the game's real maps the same 45 hits are played at 30, 60 and 144 pictures a second, at a stuttering speed and
 * not watched at all (as a replay jumps ahead): every piece must end in exactly the same place, none inside anything or under
 * the floor. Then it says what it costs.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';

const root = resolve(fileURLToPath(import.meta.url), '../../../..');
const work = mkdtempSync(join(tmpdir(), 'flecks-'));
writeFileSync(
  join(work, 'in.ts'),
  `export { levelGeometry, LevelSchema } from '${root}/packages/shared/src/index.ts';`,
);
await build({
  entryPoints: [join(work, 'in.ts')],
  outfile: join(work, 'in.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'error',
  nodePaths: [join(root, 'node_modules')],
});
const { levelGeometry, LevelSchema } = await import(pathToFileURL(join(work, 'in.mjs')).href);
for (const map of ['house', 'bank', 'motel-room', 'donut-shop', 'neighborhood']) {
  const level = LevelSchema.parse(JSON.parse(readFileSync(join(root, `content/levels/${map}.json`), 'utf8')));
  const boxes = levelGeometry(level).colliders.flatMap(({ center: c, half: h }) => [
    c.x,
    c.y,
    c.z,
    h.x,
    h.y,
    h.z,
  ]);
  writeFileSync(join(work, `${map}.boxes`), new Uint8Array(new Float32Array(boxes).buffer));
}
execFileSync('dotnet', ['run', '-c', 'Release', '--project', join(root, 'tools/unity/flecks'), '--', work], {
  stdio: 'inherit',
});
