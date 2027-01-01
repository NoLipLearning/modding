// Do blood, wounds and bullet marks in C# (Assets/Scripts/People/Wounds) look the same as the browser's (render/gore.ts and what it uses)?
// The same shots, falls and hits go to both, side by side in one program, and everything left in the scene is laid beside the other's.
// Without Unity and without a browser, about a minute.
//   node tools/unity/wounds/compare.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'wounds-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/page.ts`, `${out}/page.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/wounds.dll`, `${out}/page.js`], { stdio: 'inherit' });
