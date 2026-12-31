// Are the vehicles the C# makes (Assets/Scripts/Cars/Models) the same as the browser's? Every corner of every part, its normal and
// its picture place, in the same order, through the real bridge in Unity's JavaScript engine, without Unity.
//   node tools/unity/models/compare.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'models-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/comparePage.ts`, `${out}/compare.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/models.dll`, `${out}/compare.js`], { stdio: 'inherit' });
