import { describe, expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, stateHash, step, type World } from '../src/index';
import { incident, level, run } from './helpers';

/** Kneeling in front of an officer who puts the cuffs on. Returns how far he looked away from the officer at the most (radians). */
function cuffed(handsOn: boolean, crew = 1): { w: World; away: number } {
  const w = createWorld(level, incident, { seed: 1, driverMode: 'comply', twists: [] });
  if (crew > 1) addOfficer(w);
  if (handsOn) w.opts.handsOn = true;
  run(w, 1);
  const [o, d] = [w.officer, w.driver];
  Object.assign(d.pos, { x: o.pos.x, y: 0, z: o.pos.z - 1.1 });
  Object.assign(d, { state: 'kneeling' });
  d.compliance = 95;
  d.yaw = 0;
  let away = 0;
  for (let i = 0; i < 150 && d.state !== 'cuffed'; i++) {
    step(w, { ...emptyInput(w), interact: true });
    const to = Math.atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
    if (o.cuffProg > 0)
      away = Math.max(away, Math.abs(Math.atan2(Math.sin(d.yaw - to), Math.cos(d.yaw - to))));
  }
  return { w, away };
}

describe('turned round for the cuffs', () => {
  test("today's calls: he looks at the officer all the while", () => {
    const { w, away } = cuffed(false);
    expect(w.driver.state).toBe('cuffed');
    expect(away).toBeLessThan(0.6);
  });

  test('asked for: his back is turned, and he ends up in cuffs just the same', () => {
    const { w, away } = cuffed(true);
    expect(w.driver.state).toBe('cuffed');
    expect(away).toBeGreaterThan(2.8);
  });

  test('two players get the same from it', () => {
    expect(stateHash(cuffed(true, 2).w)).toBe(stateHash(cuffed(true, 2).w));
  });
});
