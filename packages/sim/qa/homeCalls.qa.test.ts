import { expect, test } from 'vitest';
import { createWorld, damageDriver, emptyInput, step } from '../src/index';
import { CATALOG } from '../test/content';
import { callOf, talkAt } from './talkAt';

/** The calls at people's homes, the donut shop and the story cases (Dec 23): who is awake, who sits, who falls. */

test.each(['welfare-check', 'gamer-welfare', 'case-the-will'])(
  '%s: the man on the floor is awake, eyes open',
  (id) => {
    const w = talkAt(id, 'x', 'comply', undefined, '', { seed: 2, temper: 'calm' }, true);
    expect(w.driver.state).toBe('down');
    expect(w.frames.some((f) => f.driver.face === 'out')).toBe(false);
  },
);

test('the gamer sits and plays until he is shot, then he is down like anyone', () => {
  const w = createWorld(CATALOG.levels['neighborhood']!, callOf('gamer-welfare'), {
    seed: 2,
    driverMode: 'comply',
  });
  const run = (secs: number) => {
    for (let i = 0; i < secs * 30; i++) step(w, emptyInput(w));
  };
  run(3);
  expect(w.driver.stage).toMatchObject({ busy: true, body: 'sitFloor' });
  damageDriver(w, 'torso', { part: 1, dir: { x: 0, y: 0, z: 1 } });
  run(1);
  expect(w.driver.stage?.busy).toBe(false);
});
