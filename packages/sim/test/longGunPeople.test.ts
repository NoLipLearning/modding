import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { computeReview, freshGun, toRecording, type World } from '../src/index';
import { driverReady, run } from './helpers';

// Trunk and long guns plan, step L6: people and paperwork.
const dir = new URL('../../../content/incidents/', import.meta.url);

/** A suspect standing by the car, the officer close by with a shotgun just out of the trunk. */
function shotgunUp(warranted: boolean): World {
  const w = driverReady('comply', 'holding');
  w.incident = { ...w.incident, longGun: warranted ? 'warranted' : 'unwarranted' };
  w.officer.longGun = freshGun('shotgun', w.equipment);
  w.officer.weapon = 4;
  w.events.push({ t: w.t, type: 'longGun', gun: 'shotgun', how: 'taken' });
  return w;
}

describe('long guns: people and paperwork', () => {
  test('every call file says whether a long gun is warranted', () => {
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.json') && x !== 'walk-ons.json')) {
      const inc = JSON.parse(readFileSync(new URL(f, dir), 'utf8')) as { longGun?: string };
      expect(['warranted', 'unwarranted'], f).toContain(inc.longGun);
    }
  });

  test('on a call that did not warrant one, the suspect reacts, and the review writes it down', () => {
    const w = shotgunUp(false);
    const panic = w.driver.mood.panic;
    run(w, 0.2, { weapon: 4 });
    expect(w.events.find((e) => e.type === 'longGunSeen')).toMatchObject({
      gun: 'shotgun',
      warranted: false,
    });
    expect(w.driver.mood.panic).toBeGreaterThan(panic + 20);
    run(w, 1, { weapon: 4 });
    expect(w.events.filter((e) => e.type === 'longGunSeen')).toHaveLength(1);
    const r = computeReview(toRecording(w));
    expect(r.items.find(([t]) => t.startsWith('Excessive presentation'))).toEqual([
      'Excessive presentation: brought a shotgun to a traffic stop',
      -15,
    ]);
  });

  test('on a call that warranted one, people lean towards giving up and there is no review line', () => {
    const w = shotgunUp(true);
    const anger = w.driver.mood.anger;
    run(w, 0.2, { weapon: 4 });
    expect(w.events.find((e) => e.type === 'longGunSeen')).toMatchObject({ warranted: true });
    expect(w.driver.mood.anger).toBeLessThanOrEqual(anger);
    const r = computeReview(toRecording(w));
    expect(r.items.some(([t]) => t.startsWith('Excessive presentation'))).toBe(false);
  });
});
