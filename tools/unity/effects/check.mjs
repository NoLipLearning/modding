/**
 * Checks the C# for water on the ground, bullet hits, and the rest of fire and smoke (WaterHost.cs, HitHost.cs, FireHost.cs, and the
 * running flames of Billows.cs) without Unity:
 *   node tools/unity/effects/check.mjs          needs `dotnet` 8 on the path; a few seconds
 * scenes.ts is played twice in the engine the Unity version runs the game's code in: as the browser works it out, and with the C#
 * behind the same calls the game makes. Every number must be the same to a tenth of a millimetre. It also says what each costs.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(import.meta.url), '../../../..');
const { build } = createRequire(createRequire(import.meta.url).resolve('tsx'))('esbuild');
const out = join(mkdtempSync(join(tmpdir(), 'effects-')), 'scenes.js');
await build({
  entryPoints: [join(root, 'tools/unity/effects/scenes.ts')],
  outfile: out,
  bundle: true,
  format: 'iife',
  globalName: 'scenes',
  target: 'es2022',
  alias: {
    '@ci/shared': join(root, 'packages/shared/src/index.ts'),
    '@ci/sim': join(root, 'packages/sim/src/index.ts'),
  },
  logLevel: 'error',
});
execFileSync('dotnet', ['run', '-c', 'Release', '--project', join(root, 'tools/unity/effects'), '--', out], {
  stdio: 'inherit',
});
