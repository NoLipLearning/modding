// The whole game in C# without Unity, as `--csharp` starts it: the title screen, a call to its end, the review, its video (Whole.cs).
//   node tools/unity/playcs/whole.mjs        Needs .NET 8 (DOTNET=path to dotnet).
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeLists } from '../../../packages/unity/build/sound.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const unity = `${root}/packages/unity`;
const made = mkdtempSync(join(tmpdir(), 'whole-'));
for (const f of ['saves', 'films']) mkdirSync(`${made}/${f}`);
for (const f of ['rules', 'net'])
  execFileSync(process.execPath, [`${unity}/build/${f}.mjs`], { stdio: 'inherit' });
copyFileSync(`${unity}/generated/page.json`, `${made}/page.json`);
execFileSync(process.execPath, [`${unity}/build/fonts.mjs`, `${made}/fonts`, 'ttf']);
// The lists of the recordings, and which ones there are (Sweep.cs says what is asked for and missing).
writeLists(made, () => true);
const pub = `${root}/packages/client/public`;
const bare = (f) => f.replaceAll('\\', '/').replace(/\.\w+$/, '');
const lines = Object.keys(JSON.parse(readFileSync(`${pub}/voice/index.json`, 'utf8')).clips);
const own = readdirSync(`${pub}/voice/cast`, { recursive: true }).map((f) => `cast/${bare(f)}`);
const sounds = readdirSync(`${pub}/sfx`, { recursive: true }).map((f) => `sfx/${bare(f)}`);
writeFileSync(`${made}/recordings.txt`, [...lines, ...own, ...sounds].join('\n'));
// TRACE=file: written down by dotnet-trace as it runs (`dotnet tool install -g dotnet-trace`), after a run that built it.
const whole = ['whole', made, `${root}/packages/client/public`];
const { TRACE } = process.env;
const run = spawnSync(
  TRACE ? 'dotnet-trace' : (process.env.DOTNET ?? 'dotnet'),
  TRACE
    ? ['collect', ...(process.env.ALLOC ? ['--profile', 'gc-verbose'] : []), '--format', process.env.ALLOC ? 'NetTrace' : 'speedscope', '-o', TRACE, '--', 'dotnet', 'bin/Release/net8.0/playcs.dll', ...whole]
    : ['run', '-c', 'Release', '--', ...whole],
  { cwd: here, stdio: 'inherit' },
);
process.exitCode = run.status ?? 1;
