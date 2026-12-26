import { expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { createWorld, emptyInput, lightFire, setFight, step } from '../src/index';
import { contentFolder } from '../test/content';

/**
 * Eric, Dec 26 (from the game, report 562, the gas station): "firefighters need to be organized chaos, and more
 * smooth". Measured before: one of the twelve on his back every second, everybody sent round every eight
 * seconds, 72 to 136 sudden jerks a minute per man, and men shaking on the spot at the corner of the engine.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const ON_FEET = (act: string) => !['fallen', 'tased', 'down', 'getUp', 'whip'].includes(act);

test.each([
  [1, 'hoses'],
  [2, 'foam'],
  [3, 'hoses'],
] as const)('the crew at the gas station: organized chaos, and smooth (%i, %s)', (seed, how) => {
  const call = REAL.incidents.find((i) => i.id === 'real-ten-dollars-of-regular')!;
  const w = createWorld(REAL.levels[call.level]!, call, { seed, driverMode: 'asHappened' });
  for (let i = 0; i < 30; i++) step(w, emptyInput(w));
  lightFire(w, { x: 11, y: 0, z: -1.7, size: 1.2, cause: 'pump' });
  let told = false;
  let manTicks = 0;
  const jerks: number[] = [];
  const swaps = new Set<number>();
  const last: { x: number; z: number; v?: [number, number] }[] = [];
  for (let i = 0; i < 30 * 75; i++) {
    step(w, emptyInput(w));
    const c = w.fireCrew;
    if (!c?.men.length) continue;
    if (!told) setFight(w, how);
    told = true;
    if (c.phase !== 'work' && c.phase !== 'soak') break;
    if (c.swapped) swaps.add(c.swapped);
    c.men.forEach((m, k) => {
      const was = last[k];
      if (m.gone || !ON_FEET(m.act)) return void delete last[k];
      const v: [number, number] | undefined = was && [(m.pos.x - was.x) * 30, (m.pos.z - was.z) * 30];
      manTicks++;
      if (v && was?.v && Math.hypot(v[0] - was.v[0], v[1] - was.v[1]) > 1.6) jerks[k] = (jerks[k] ?? 0) + 1;
      last[k] = { x: m.pos.x, z: m.pos.z, ...(v ? { v } : {}) };
    });
  }
  const all = jerks.reduce((a, b) => a + (b ?? 0), 0);
  expect(all / (manTicks / 1800), 'sudden jerks a minute, each man').toBeLessThan(50);
  expect(Math.max(...Array.from(jerks, (n) => n ?? 0)), 'nobody shakes on the spot').toBeLessThan(110);
  const round = [...swaps].sort((a, b) => a - b);
  expect(round.length).toBeGreaterThan(0);
  round.slice(1).forEach((t, n) => expect(t - round[n]!).toBeGreaterThan(6.9));
  // Still the clowns they are: somebody goes over every few seconds.
  const falls = w.events.filter((e) => e.type === 'soaked' && e.man !== undefined).length;
  expect(falls).toBeGreaterThan(5);
});
