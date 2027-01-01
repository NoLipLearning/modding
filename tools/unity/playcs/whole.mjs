// The whole game in C# without Unity, as `--csharp` starts it: the title screen, a call to its end, the review, its video (Whole.cs).
//   node tools/unity/playcs/whole.mjs        Needs .NET 8 (DOTNET=path to dotnet).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const unity = `${root}/packages/unity`;
const made = mkdtempSync(join(tmpdir(), 'whole-'));
for (const f of ['saves', 'films']) mkdirSync(`${made}/${f}`);
for (const f of ['rules', 'net'])
  execFileSync(process.execPath, [`${unity}/build/${f}.mjs`], { stdio: 'inherit' });
copyFileSync(`${unity}/generated/page.json`, `${made}/page.json`);
execFileSync(process.execPath, [`${unity}/build/fonts.mjs`, `${made}/fonts`, 'ttf']);
const run = spawnSync(
  process.env.DOTNET ?? 'dotnet',
  ['run', '-c', 'Release', '--', 'whole', made, `${root}/packages/client/public`],
  { cwd: here, stdio: 'inherit' },
);
process.exitCode = run.status ?? 1;
