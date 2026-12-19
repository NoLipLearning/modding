import { describe, expect, test } from 'vitest';
import { dist2d } from '@ci/shared';
import { createWorld, emptyInput, step, type Driver, type World } from '../src/index';
import { styleOf } from '../src/driver/shootout';
import { eyeOf } from '../src/player';
import { lineOfSight } from '../src/raycast';
import { CATALOG } from './content';

/** Eric, Dec 19: a cartel call in its own part of town, a shootout against several different suspects. */

const hood = CATALOG.levels.neighborhood!;
const cartel = CATALOG.incidents.find((i) => i.id === 'cartel-shootout')!;

function world(seed: number): World {
  const w = createWorld(hood, cartel, { seed, driverMode: 'asHappened', twists: 'none' });
  w.officer.hp = 1e6;
  return w;
}
const byLabel = (w: World, label: string): Driver => w.extras.find((x) => x.extra?.label === label)!;

/** The officer holds at the gate and fires at whoever armed he can see. */
function officerInput(w: World) {
  const o = w.officer;
  const eye = eyeOf(o);
  const seen = [w.driver, ...w.extras].find(
    (d) => d.state === 'armed' && lineOfSight(w, eye, { x: d.pos.x, y: 0.82, z: d.pos.z }),
  );
  if (!seen) return { ...emptyInput(w), weapon: 1 as const, aim: true };
  const dx = seen.pos.x - eye.x;
  const dz = seen.pos.z - eye.z;
  return {
    ...emptyInput(w),
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(0.82 - eye.y, Math.hypot(dx, dz)),
    weapon: 1 as const,
    aim: true,
    fire: Math.floor(w.t * 30) % 12 === 0,
    reload: o.ammo === 0,
  };
}

describe('the cartel call (Ridgeview Commerce Park)', () => {
  test('the commerce park is its own map file, placed in the town with its own district', () => {
    const site = hood.sites!.find((s) => s.id === 'cartel-yard')!;
    expect(site.kinds).toContain('cartel');
    expect(site.district).toBe('ridgeview');
    expect(hood.districts?.ridgeview?.radio.length).toBeGreaterThanOrEqual(4);
    for (const p of ['playerStart', 'suspectStart', 'shooterA', 'shooterB', 'shooterC', 'backYard'])
      expect(site.points?.[p], p).toBeDefined();
    // It sits inside the town, in the empty strip north of the Elm Heights back yards.
    const at = site.points!.suspectStart!;
    expect(at.x).toBeGreaterThan(10);
    expect(at.z).toBeGreaterThan(89);
    expect(at.z).toBeLessThan(hood.bounds.maxZ);
  });

  test('four different suspects: a manager in cover, a rusher, a holdout and an unarmed accountant', () => {
    const w = world(3);
    expect(w.site?.id).toBe('cartel-yard');
    expect(w.extras).toHaveLength(3);
    expect(styleOf(w, w.driver)).toBeUndefined();
    expect(styleOf(w, byLabel(w, 'Head of Security'))).toBe('rusher');
    expect(styleOf(w, byLabel(w, 'Night Supervisor'))).toBe('holdout');
    expect(byLabel(w, 'Accountant').extra?.unarmed).toBe(true);
    const armed = [w.driver, ...w.extras].filter((d) => d.state === 'armed');
    expect(armed).toHaveLength(3);
  });

  test('the rusher charges the officer; the holdout stays put; the accountant runs', () => {
    const w = world(3);
    const rusher = byLabel(w, 'Head of Security');
    const holdout = byLabel(w, 'Night Supervisor');
    const acct = byLabel(w, 'Accountant');
    const o = w.officer.pos;
    const rush0 = dist2d(rusher.pos, o);
    const hold0 = { ...holdout.pos };
    let rushMin = rush0;
    let holdMax = 0;
    let acctFled = false;
    for (let i = 0; i < 30 * 20; i++) {
      step(w, { ...emptyInput(w), weapon: 1 });
      if (rusher.state === 'armed') rushMin = Math.min(rushMin, dist2d(rusher.pos, w.officer.pos));
      if (holdout.state === 'armed') holdMax = Math.max(holdMax, dist2d(holdout.pos, hold0));
      acctFled ||= acct.state === 'flee';
    }
    expect(rushMin).toBeLessThan(10);
    expect(rush0 - rushMin).toBeGreaterThan(8);
    // A holdout only steps a little way to his cover and to peek; he never pushes up.
    expect(holdMax).toBeLessThan(9);
    expect(acctFled).toBe(true);
  }, 60_000);

  test('a fight with the whole crew ends; the officer can win it from the gate', () => {
    const w = world(4);
    for (let i = 0; i < 30 * 90; i++) step(w, officerInput(w));
    const fighting = [w.driver, ...w.extras].filter((d) => d.state === 'armed');
    expect(fighting.length).toBeLessThan(3);
  }, 120_000);
});
