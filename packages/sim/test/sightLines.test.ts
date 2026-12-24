import { expect, test } from 'vitest';
import { createWorld } from '../src/index';
import { lineOfSight, raycast } from '../src/raycast';
import { CATALOG } from './content';

/**
 * `lineOfSight` stops at the first thing in the way instead of asking `raycast` for the nearest one (Dec 24,
 * it was a quarter of every tick). The two must always agree, in town, on the hills and round the doors.
 */
test('a quick look sees exactly what a full ray sees', () => {
  let blocked = 0;
  let clear = 0;
  let x = 7;
  const dice = () => (x = (x * 16807) % 2147483647) / 2147483647;
  for (const [id, n] of [
    ['traffic-stop', 3000],
    ['bar-fight', 3000],
    ['domestic-3b', 3000],
  ] as const) {
    const inc = CATALOG.incidents.find((i) => i.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply' });
    w.doors.forEach((d, i) => (d.angle = (i % 4) * 0.5));
    const doors = w.level.doors ?? [];
    for (let i = 0; i < n; i++) {
      // Round the officer, round a door, or anywhere at all.
      const b = w.level.bounds;
      const door = doors[Math.floor(dice() * doors.length)]?.hinge;
      const mid =
        i % 3 === 0
          ? w.officer.pos
          : i % 3 === 1 && door
            ? door
            : { x: b.minX + dice() * (b.maxX - b.minX), z: b.minZ + dice() * (b.maxZ - b.minZ) };
      const spot = () => ({ x: mid.x + (dice() - 0.5) * 16, y: dice() * 3, z: mid.z + (dice() - 0.5) * 16 });
      const from = spot();
      const to = spot();
      const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
      const dist = Math.hypot(d.x, d.y, d.z);
      const hit = raycast(w, from, d, dist, { driver: false, civilians: false });
      const sees = !hit || hit.dist >= dist - 0.05;
      expect(lineOfSight(w, from, to), JSON.stringify({ id, from, to })).toBe(sees);
      if (sees) clear++;
      else blocked++;
    }
  }
  expect(Math.min(clear, blocked)).toBeGreaterThan(500);
});
