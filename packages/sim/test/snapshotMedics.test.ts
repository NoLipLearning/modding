import { expect, it } from 'vitest';
import { createWorld, restore, snapshot, type World } from '../src/index';
import { CATALOG } from './content';

// Somebody came back into a co-op call while a medic pushed the stretcher: their copy looked up another way for it.
it('keeps a medic on the way they had picked for the stretcher, after coming back into a call', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const level = CATALOG.levels[inc.level]!;
  const world = createWorld(level, inc, { seed: 7, driverMode: 'comply' });
  const goal = { to: { x: 1, y: 0, z: 2 }, moved: { stuck: 0 } };
  const cot = { goal, look: 0, until: 4, way: [], part: false };
  const old = { to: { x: 5, y: 0, z: 5 }, moved: { stuck: 0 } };
  world.ems = {
    medics: [
      { goal, cot },
      { goal, cot: { ...cot, goal: old } },
    ],
  } as unknown as World['ems'];
  const back = restore(level, inc, JSON.parse(JSON.stringify(snapshot(world))));
  const [a, b] = back.ems!.medics;
  expect(a!.cot!.goal).toBe(a!.goal);
  expect(b!.cot!.goal).not.toBe(b!.goal);
});
