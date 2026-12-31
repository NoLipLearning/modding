// Do the dog and the raccoons in C# (packages/unity/Assets/Scripts/Animals) move just like the browser's? In Unity's JavaScript engine, without Unity.
//   node tools/unity/animals/compare.mjs [only the plays with this in their name]        DOTNET=path to dotnet (.NET 8)
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'animals-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/page.ts`, `${out}/page.js`);
// Nothing of the build is left behind here.
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, `-p:BaseIntermediateOutputPath=${out}/obj/`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
const models = resolve(here, '../../../packages/client/public/models');
process.exit(spawnSync(dotnet, [`${out}/bin/animals.dll`, `${out}/page.js`, models, ...process.argv.slice(2)], { stdio: 'inherit' }).status ?? 1); // prettier-ignore
