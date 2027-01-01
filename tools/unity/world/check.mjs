// Is the world that C# has (Assets/Scripts/Core/WorldCopy.cs) the world the rules made?
//   node tools/unity/world/check.mjs [seconds] [call ...]        needs `dotnet` 8 on the path; about a minute
// Bots play a traffic stop, a bar fight and a shift (the town, a call, a co-op resync, the town again) with the rules as they are.
// After every tick the copy, written back as JSON, must say the same as the real world. Also: how long a tick takes on each side,
// and how much C# throws away.
import { execFileSync } from 'node:child_process';
import { closeSync, mkdtempSync, openSync, rmSync, writeSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const [seconds = '20', ...only] = process.argv.slice(2);
const here = dirname(fileURLToPath(import.meta.url));
const out = mkdtempSync(join(tmpdir(), 'world-'));
const calls = only.length ? only : ['traffic-stop', 'bar-fight', 'shift'];
try {
  for (const call of calls) {
    const { check } = await load(`${here}/page.ts`, `${out}/page.js`);
    const lines = openSync(`${out}/${call}.json`, 'w');
    // The first goes over whole, for the others C# has the levels from the files.
    const ms = check.run(call, Number(seconds), call !== 'traffic-stop', (s) => writeSync(lines, `${s}\n`), () => performance.now()); // prettier-ignore
    closeSync(lines);
    console.log(`${call}: a tick's text takes ${ms.toFixed(3)} ms to write`);
  }
  execFileSync('dotnet', ['run', '-c', 'Release', '--project', here, '--', out, ...calls], {
    stdio: 'inherit',
  });
} catch (e) {
  if (e.status == null) console.error(e);
  process.exitCode = 1;
}
if (!process.env.KEEP) rmSync(out, { recursive: true });
else console.log(out);
