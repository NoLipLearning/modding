import { afterAll, expect, it } from 'vitest';
import { seededRng } from '../../shared/src/decor';

const node = { sin: Math.sin, cos: Math.cos };
afterAll(() => void Object.assign(Math, node));

it('works out every sine and cosine the way the co-op server does, to the last digit', async () => {
  const { sin, cos } = await import('../bridge/sums');
  const dice = seededRng('sums');
  const tries = [0, -0, 1e-9, 0.3, 0.78125, Math.PI, Infinity, NaN];
  for (let i = -64; i <= 64; i++) for (const d of [-1e-9, 0, 1e-9]) tries.push((i * Math.PI) / 4 + d);
  for (const size of [0.8, 7, 100, 400_000])
    for (let i = 0; i < 50_000; i++) tries.push((dice() * 2 - 1) * size);
  const wrong = tries.filter((x) => !Object.is(sin(x), node.sin(x)) || !Object.is(cos(x), node.cos(x)));
  expect(wrong).toEqual([]);
});
