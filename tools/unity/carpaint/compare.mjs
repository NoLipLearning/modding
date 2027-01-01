// Are the whole vehicles the C# puts together (Assets/Scripts/Cars/Paint) the same as the browser's? Every thing in the tree, where it
// stands, its corners, its paint and the orders of every picture on it. Without Unity and without a browser.
//   node tools/unity/carpaint/compare.mjs        DOTNET=path to dotnet (.NET 8)
//   node tools/unity/carpaint/compare.mjs springs   the cars on a drive with a crash, in place of the ones that stand (or: plain, without springs)
import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'carpaint-'));
const dotnet = process.env.DOTNET ?? 'dotnet';
await load(`${here}/comparePage.ts`, `${out}/compare.js`);
execFileSync(dotnet, ['build', here, '-c', 'Release', '-o', `${out}/bin`, '-v', 'q', '--nologo'], { stdio: 'inherit' }); // prettier-ignore
execFileSync(dotnet, [`${out}/bin/carpaint.dll`, `${out}/compare.js`, ...process.argv.slice(2)], {
  stdio: 'inherit',
});
