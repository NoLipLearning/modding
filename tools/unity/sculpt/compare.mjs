// The makers of people's bodies in TypeScript and in C# beside each other, in the JavaScript engine Unity uses, without Unity.
// The same looks, wounds and moments go through both; Program.cs compares every list of numbers that comes out and times them.
//   node tools/unity/sculpt/compare.mjs            needs .NET 8 (DOTNET=path to dotnet)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const dotnet = process.env.DOTNET ?? 'dotnet';
const out = mkdtempSync(join(tmpdir(), 'sculpt-'));
await build({
  entryPoints: [join(here, 'both.ts')],
  bundle: true,
  format: 'iife',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  alias: {
    '@ci/shared': `${root}/packages/shared/src/index.ts`,
    '@ci/sim': `${root}/packages/sim/src/index.ts`,
  },
  nodePaths: [`${root}/node_modules`],
  logLevel: 'error',
  outfile: join(out, 'both.js'),
});
const run = (args) => execFileSync(dotnet, args, { stdio: 'inherit' });
run(['build', here, '-c', 'Release', '-o', join(out, 'bin'), '-v', 'q', '--nologo']);
try {
  run([join(out, 'bin/sculpt.dll'), join(out, 'both.js')]);
} catch {
  process.exit(1);
}
