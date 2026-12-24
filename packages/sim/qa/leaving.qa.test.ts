import { roomAt } from '@ci/shared';
import { expect, test } from 'vitest';
import { createWorld, emptyInput, eyeOf, lineOfSight, step } from '../src/index';
import { civilianOrder } from '../src/civilians/ai';
import { CATALOG } from '../test/content';

/**
 * Found by the motion watchdog: people told to leave walked to the pavement by the door, a few steps from
 * the officer, and vanished there in plain sight.
 */
for (const id of ['bar-fight', 'donut-heist', 'pump-dispute', 'grill-incident', 'shoplifter'])
  test(`${id}: whoever is sent away goes out of sight before they are gone`, () => {
    const inc = CATALOG.incidents.find((x) => x.id === id)!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply', twists: 'none' });
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    const seen: string[] = [];
    const was = new Map(w.civilians.map((c) => [c.id, c.state]));
    for (const c of w.civilians) c.behavior = 'calm';
    for (let i = 0; i < 30 * 80; i++) {
      if (i % 90 === 0)
        for (const c of w.civilians)
          if (c.state !== 'walk' && c.state !== 'gone') civilianOrder(w, c, 'leave');
      step(w, emptyInput(w));
      for (const c of w.civilians) {
        if (c.state === 'gone' && was.get(c.id) !== 'gone' && !roomAt(w.level, c.pos.x, c.pos.z)) {
          const far = Math.hypot(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z);
          if (far < 40 && lineOfSight(w, eyeOf(w.officer), { x: c.pos.x, y: 1.4, z: c.pos.z }))
            seen.push(`${c.id} ${far.toFixed(1)} m away at ${w.t.toFixed(1)} s`);
        }
        was.set(c.id, c.state);
      }
    }
    expect(seen).toEqual([]);
    expect(w.events.filter((e) => e.type === 'civilianLeft').length).toBeGreaterThan(0);
  });

test('nobody who leaves stops inside the man in a suit who stands by the door', () => {
  const inc = CATALOG.incidents.find((x) => x.id === 'bar-fight')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 2, driverMode: 'comply', twists: 'random' });
  const suit = w.civilians.find((c) => c.id === 'lawyer')!;
  expect(suit).toBeDefined();
  let on = 0;
  for (let i = 0; i < 30 * 30; i++) {
    if (i % 90 === 30)
      for (const c of w.civilians)
        if (c !== suit && c.state !== 'walk' && c.state !== 'gone') {
          c.behavior = 'calm';
          civilianOrder(w, c, 'leave');
        }
    step(w, emptyInput(w));
    for (const c of w.civilians)
      if (c !== suit && c.state !== 'gone' && Math.hypot(c.pos.x - suit.pos.x, c.pos.z - suit.pos.z) < 0.35)
        on++;
  }
  // Walking past is a tick or two; on the same spot was 72 of them.
  expect(on).toBeLessThan(15);
});

// Found in review (Dec 24): the door of room 4 swung into her way, and she walked on the spot against it for good.
test.each([1, 2, 3])(
  'checkout-time (seed %i): a door in the way does not keep her walking for ever',
  (seed) => {
    const inc = CATALOG.incidents.find((x) => x.id === 'checkout-time')!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    for (let i = 0; i < 30 * 120; i++) {
      if (i % 90 === 0)
        for (const c of w.civilians)
          if (c.state !== 'walk' && c.state !== 'gone') {
            c.behavior = 'calm';
            civilianOrder(w, c, 'leave');
          }
      step(w, emptyInput(w));
    }
    expect(w.civilians.filter((c) => c.left !== undefined && c.state !== 'gone').map((c) => c.id)).toEqual(
      [],
    );
    expect(w.events.some((e) => e.type === 'civilianLeft')).toBe(true);
  },
);
