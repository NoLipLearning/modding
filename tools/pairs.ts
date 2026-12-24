import { writeFileSync } from 'node:fs';
import { createRng } from '../packages/sim/src/index';
import { DOING, HAPPENS, pair } from '../packages/sim/qa/pairs';
import { twin } from '../packages/sim/qa/twins';
import { onPerson, OTHERS, THINGS } from '../packages/sim/qa/peoplePairs';

/**
 * Interruption pairs: everything a suspect can be in the middle of, times everything that can happen
 * to him then. `node --import tsx tools/pairs.ts [part of X] [part of Y] [out.json]`
 * `twins 200 7`: 200 random pairs with a partner joining in the middle; both games must stay the same.
 */
const [x0 = '', y0 = '', out] = process.argv.slice(2);
/** `chain 300 7`: 300 random chains of three things on top of X, from seed 7. */
const chains = x0 === 'chain' ? Number(y0) : 0;
/** `people 300 7`: the same on everybody who is not a suspect. */
const crowd = x0 === 'people' ? Number(y0) : 0;
const twins = x0 === 'twins' ? Number(y0) : 0;
const rng = createRng(Number(process.argv[4]) || 1);
const some = (o: object) => rng.pick(Object.keys(o));
const seen = new Map<string, string[]>();
let n = 0;
const one = (x: string, y: string | string[]) => {
  n++;
  const name = `${x} + ${[y].flat().join(' + ')}`;
  try {
    const r = crowd ? onPerson(x, y as never) : pair(x, y);
    if (x0 && y0 && !chains && !crowd) console.log(`${name}: ${r.path}`);
    for (const [b, t] of [...r.bad].map((q) => (Array.isArray(q) ? q : [q, 0]) as [string, number]))
      seen.set(b, [...(seen.get(b) ?? []), `${name} (${t}s; ${r.path})`]);
  } catch (e) {
    const text = `threw ${String(e).split('\n')[0]}`;
    seen.set(text, [...(seen.get(text) ?? []), name]);
  }
};
for (let k = 0; k < twins; k++) {
  const [x, y] = [some(DOING), some(HAPPENS)];
  n++;
  try {
    const d = twin(x, y, Math.floor(rng.range(0, 30)));
    if (d) seen.set(d, [...(seen.get(d) ?? []), `${x} + ${y}`]);
  } catch (e) {
    seen.set(String(e).split('\n')[0]!, [`${x} + ${y}`]);
  }
}
for (let k = 0; k < crowd; k++)
  one(OTHERS[k % OTHERS.length]!, [rng.pick(THINGS), rng.pick(THINGS), rng.pick(THINGS)]);
for (let k = 0; k < chains; k++) one(some(DOING), [some(HAPPENS), some(HAPPENS), some(HAPPENS)]);
for (const x of Object.keys(DOING).filter((k) => k.includes(x0)))
  for (const y of Object.keys(HAPPENS).filter((k) => k.includes(y0))) one(x, y);
if (out && !chains && !crowd && !twins) writeFileSync(out, JSON.stringify(Object.fromEntries(seen), null, 1));
console.log(`${n} pairs, ${seen.size} kinds of trouble`);
for (const [b, all] of [...seen].sort((a, c) => c[1].length - a[1].length))
  console.log(`\n${all.length}x ${b}\n   ${all.slice(0, 4).join('\n   ')}`);
