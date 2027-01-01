// The doors to films and reports (Core/FilmDoor.cs, Core/ReportDoor.cs) without Unity and without a script: films are written by a
// stand-in, and the server is one on this computer. What the server gets for the same report is compared in ../reports.
//   node tools/unity/doors/check.mjs        DOTNET=path to dotnet (.NET 8)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'doors-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/doors.dll`, out], { stdio: 'inherit' });
