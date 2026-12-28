import { afterAll, expect, it } from 'vitest';
import { seededRng } from '../../shared/src/decor';

const { sin, cos, tan, atan, atan2, exp, acos, asin } = Math;
const node = { sin, cos, tan, atan, exp, acos, asin };
afterAll(() => void Object.assign(Math, node, { atan2 }));

const dice = seededRng('sums');
const tries = [
  0,
  -0,
  1e-9,
  1e-20,
  0.3,
  0.5,
  0.6744,
  0.78125,
  0.975,
  1,
  -1,
  Math.PI,
  Infinity,
  -Infinity,
  NaN,
];
for (let i = -64; i <= 64; i++) for (const d of [-1e-9, 0, 1e-9]) tries.push((i * Math.PI) / 4 + d);
for (const size of [1, 7, 100, 800, 400_000])
  for (let i = 0; i < 40_000; i++) tries.push((dice() * 2 - 1) * size);

it('works out every angle and power of e the way the co-op server does, to the last digit', async () => {
  const mine = await import('../bridge/sums');
  for (const name of Object.keys(node) as (keyof typeof node)[])
    expect([name, tries.filter((x) => !Object.is(mine[name](x), node[name](x))).slice(0, 5)]).toEqual([
      name,
      [],
    ]);
  const wrong = tries.map((x, i) => [x, tries[(i * 7) % 90_000]!] as const);
  for (const y of [0, -0, 1, -1, Infinity, -Infinity, NaN]) for (const x of [0, -0, 1, -1, Infinity, -Infinity, NaN]) wrong.push([y, x]); // prettier-ignore
  expect(wrong.filter(([y, x]) => !Object.is(mine.atan2(y, x), atan2(y, x))).slice(0, 5)).toEqual([]);
});
