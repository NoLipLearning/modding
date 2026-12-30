// Do three players see the same bumpers, hubcaps and doors come off? The real bridge and the real C#, in Unity's JavaScript
// engine, without Unity: one draws steadily, one stands still for up to 2 s while things break, one joins late and then stutters.
//   node tools/unity/cars/coop.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'coop-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/coopPage.ts`, `${out}/coop.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/cars.dll`, 'coop', `${out}/coop.js`], { stdio: 'inherit' });
