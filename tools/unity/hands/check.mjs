// The hands and what they hold: the browser game's own against Unity's (Assets/Scripts/Items), corner by corner.
//   node tools/unity/hands/check.mjs      (.NET 8 on the PATH)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'hands-'));
const box = await load(`${here}/handsPage.ts`, join(dir, 'page.js'));
if (box.warm) console.log('The browser kit of paints could not be made here:', box.warm);
const want = JSON.parse(box.told);
execFileSync('dotnet', ['run', '--project', here, '--', join(dir, 'unity.json')], {
  stdio: 'inherit',
  env: { ...process.env, HOSE: box.hose },
});
const have = JSON.parse(readFileSync(join(dir, 'unity.json'), 'utf8'));
rmSync(dir, { recursive: true });
let [bad, numbers, worst] = [0, 0, 0];
const groups = {};
for (const key of new Set([...Object.keys(want), ...Object.keys(have)])) {
  const [a, b] = [want[key], have[key]];
  let wrong =
    !a || !b
      ? `only in ${a ? 'the browser' : 'Unity'}`
      : a.length !== b.length
        ? `${a.length} against ${b.length} things`
        : '';
  for (let i = 0; a && b && i < Math.min(a.length, b.length); i++) {
    const off =
      typeof a[i] === 'number' && typeof b[i] === 'number'
        ? Math.abs(a[i] - b[i])
        : a[i] === b[i]
          ? 0
          : Infinity;
    if (!(off <= 1e-5)) {
      wrong += ` at ${i}: ${a.slice(Math.max(0, i - 3), i + 3)} against ${b.slice(Math.max(0, i - 3), i + 3)}`;
      break;
    }
    worst = Math.max(worst, off);
    numbers++;
  }
  const g = (groups[key.split(' ')[0]] ??= [0, 0]);
  g[1]++;
  if (wrong) {
    bad++;
    console.log('WRONG', key, wrong);
  } else g[0]++;
}
console.log(
  Object.entries(groups)
    .map(([k, [ok, all]]) => `${k} ${ok}/${all}`)
    .join(', '),
);
console.log(`${numbers} numbers and words compared, worst difference ${worst}, ${bad} wrong`);
process.exit(bad ? 1 : 0);
