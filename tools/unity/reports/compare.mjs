// Bug reports, their film, crashes and the anonymous numbers in C#, through the real bridge in Unity's JavaScript engine, beside the
// browser's own code: does the server get the same? Films are written by a stand-in, and the server is one on this computer.
//   node tools/unity/reports/compare.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'reports-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/comparePage.ts`, `${out}/compare.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/reports.dll`, `${out}/compare.js`, out], { stdio: 'inherit' });
