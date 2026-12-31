// Held things, clothes, hats and gear: the browser game's own against Unity's (Assets/Scripts/Items), corner by corner.
//   node tools/unity/items/check.mjs      (.NET 8 on the PATH)
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const dir = mkdtempSync(join(tmpdir(), 'items-'));
const box = await load(`${here}/itemsPage.ts`, join(dir, 'page.js'));
writeFileSync(join(dir, 'looks.json'), box.looks);
writeFileSync(join(dir, 'people.json'), box.people);
const want = JSON.parse(box.told);
execFileSync(
  'dotnet',
  [
    'run',
    '--project',
    here,
    '--',
    join(dir, 'unity.json'),
    join(dir, 'looks.json'),
    join(dir, 'people.json'),
  ],
  {
    stdio: 'inherit',
  },
);
const have = JSON.parse(readFileSync(join(dir, 'unity.json'), 'utf8'));
rmSync(dir, { recursive: true });
let [bad, numbers, worst] = [0, 0, 0];
const size = (m) => [0, 4, 8].map((i) => Math.hypot(m[i], m[i + 1], m[i + 2]).toFixed(4)).join();
// Whole people: each thing Unity hangs on them is there in the browser too, in the same place. What is left over there is the body itself.
JSON.parse(box.people).forEach((p, i) =>
  p.shots.forEach(({ name, all }) => {
    const key = `person ${i} ${name}`;
    const mine = have[key];
    delete have[key];
    const left = [...all];
    let lost = 0;
    for (let k = 0; k < mine.length; k += 18) {
      const [n, sum, ...at] = mine.slice(k, k + 18);
      const same = (m) =>
        m.n === n && Math.abs(m.sum - sum) < 1e-3 * n && m.at.every((x, j) => Math.abs(x - at[j]) < 1e-4);
      const found = left.findIndex(same);
      if (found >= 0) left.splice(found, 1);
      else {
        lost++;
        const near = left
          .filter((m) => m.n === n)
          .map(
            (m) => `${m.sum.toFixed(3)} at ${m.at.slice(12, 15).map((x) => x.toFixed(3))} size ${size(m.at)}`,
          );
        console.log('  not there:', key, n, sum.toFixed(3), 'at', at.slice(12, 15).map((x) => x.toFixed(3)).join(), 'size', size(at), '| same size there:', near.slice(0, 3).join(' ; ')); // prettier-ignore
      }
    }
    if (lost) bad++;
    console.log(
      `${key}: ${mine.length / 18 - lost} of ${mine.length / 18} found, ${left.length} left there (${left.map((m) => m.n).join()})`,
    );
  }),
);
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
