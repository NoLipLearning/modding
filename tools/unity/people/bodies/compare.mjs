// Are the bodies of people in C# (packages/unity/Assets/Scripts/People/Bodies) the browser's own? In Unity's JavaScript engine, without Unity.
// The browser's bodies play and what was done to them is written down; Program.cs does the same to the C# ones and compares every number.
//   node tools/unity/people/bodies/compare.mjs [only the plays with this in their name]        DOTNET=path to dotnet (.NET 8)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../../..');
const out = mkdtempSync(join(tmpdir(), 'bodies-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
const pack = (from, to) =>
  build({
    entryPoints: [from],
    bundle: true,
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '"page"' },
    alias: { '@ci/shared': `${root}/packages/shared/src/index.ts`, '@ci/sim': `${root}/packages/sim/src/index.ts` },
    nodePaths: [`${root}/node_modules`],
    logLevel: 'error',
    outfile: to,
  });
let status;
try {
  await pack(`${here}/page.ts`, `${out}/page.js`);
  await pack(`${root}/packages/client/src/render/sculpt/shapeWorker.ts`, `${out}/side.js`);
  // Nothing of the build is left behind here.
  execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, `-p:BaseIntermediateOutputPath=${out}/obj/`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
  status = spawnSync(dotnet, [`${out}/bin/bodies.dll`, `${out}/page.js`, `${out}/side.js`, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1; // prettier-ignore
} finally {
  rmSync(out, { recursive: true, force: true });
}
process.exit(status);
