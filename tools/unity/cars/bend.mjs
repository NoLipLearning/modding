// Does the C# bend the metal of the ambulance and the fire engine just as dents.ts does, and how long does each take? In Unity's JavaScript engine, without Unity.
//   node tools/unity/cars/bend.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'bend-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/bendPage.ts`, `${out}/bend.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/cars.dll`, 'bend', `${out}/bend.js`], { stdio: 'inherit' });
