// Are the faces in C# (packages/unity/Assets/Scripts/People/Faces) the browser's own? In Unity's JavaScript engine, without Unity.
// The browser's faces play and what was done to them is written down; Program.cs does the same to the C# ones and compares every number,
// every drawing order and every word.
//   node tools/unity/people/faces/compare.mjs [only the plays with this in their name]        DOTNET=path to dotnet (.NET 8)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const out = mkdtempSync(join(tmpdir(), 'faces-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
let status;
try {
  await build({
    entryPoints: [`${here}/page.ts`],
    bundle: true,
    charset: 'ascii',
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '"page"' },
    alias: {
      '@ci/shared': `${root}/packages/shared/src/index.ts`,
      '@ci/sim': `${root}/packages/sim/src/index.ts`,
    },
    nodePaths: [`${root}/node_modules`],
    logLevel: 'error',
    outfile: `${out}/page.js`,
  });
  // The rules are a second project, so the half-built files stay in each project's own obj folder (git leaves it out).
  execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo', '-nodeReuse:false'], { stdio: 'inherit' }); // prettier-ignore
  status = spawnSync(dotnet, [`${out}/bin/faces.dll`, `${out}/page.js`, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1; // prettier-ignore
} finally {
  rmSync(out, { recursive: true, force: true });
}
process.exit(status);
