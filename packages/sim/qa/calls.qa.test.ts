import { describe, expect, test } from 'vitest';
import { chaosShift, CHAOS_WARNINGS } from '../src/index';
import { emptyInput, step, type World } from '../src/index';
import { aimAndFire, aimAtDriver, driverReady, run, runUntil } from '../test/helpers';
import { CATALOG } from '../test/content';

describe('calls', () => {
  test('a taser does not leave the officer unable to talk: he gives a command a few seconds later', () => {
    const w: World = driverReady('fight', 'armed', { seed: 2 });
    w.officer.hp = 1e6;
    aimAndFire(w, 2);
    expect(w.driver.state).toBe('tased');
    const before = w.events.length;
    run(w, 6);
    w.officer.pos = { x: w.driver.pos.x + 0.9, y: 0, z: w.driver.pos.z };
    step(w, { ...emptyInput(w), ...aimAtDriver(w), command: 'hands' });
    const spoke = runUntil(
      w,
      (x) => x.events.slice(before).some((e) => e.type === 'cmd' && e.id === 'hands'),
      10,
      (x) => aimAtDriver(x),
    );
    expect(spoke).toBe(true);
  });

  test('a whole patrol shift of calls, one after another, stays sane', () => {
    const hood = CATALOG.levels.neighborhood!;
    const r = chaosShift(hood, CATALOG.incidents, { seed: 20261214, maxSeconds: 5 * 60, time: 'day' });
    const bad = r.problems.filter((p) => !CHAOS_WARNINGS.includes(p.kind));
    expect(bad).toEqual([]);
  }, 120_000);
});
