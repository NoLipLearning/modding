import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { eyeOf } from '../src/player';
import { CATALOG } from './content';

/** Plan 13 step 8: bad shooting in front of people runs hot, and someone may step in. */

const hood = CATALOG.levels.neighborhood!;
const gas = CATALOG.incidents.find((i) => i.id === 'gas-station-armed')!;

/** Shoots at the suspect on sight, whatever he is doing. */
function rampage(w: World) {
  const o = w.officer;
  const eye = eyeOf(o);
  const d = w.driver;
  const dx = d.pos.x - eye.x;
  const dz = d.pos.z - eye.z;
  return {
    ...emptyInput(w),
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(1.2 - eye.y, Math.hypot(dx, dz)),
    weapon: 1 as const,
    aim: true,
    fire: Math.floor(w.t * 30) % 10 === 0,
    reload: o.ammo === 0,
  };
}

describe('heat (plan 13)', () => {
  test('shooting a complying man in front of the clerk runs hot; she sometimes steps in', () => {
    let hot = 0;
    let stepped = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = createWorld(hood, gas, { seed, driverMode: 'comply' });
      w.officer.hp = 1000;
      w.officer.pos = { x: 27, y: 0, z: -25.5 };
      for (let i = 0; i < 30 * 25; i++) step(w, rampage(w));
      if ((w.heat?.n ?? 0) > 0) hot++;
      if (w.events.some((e) => e.type === 'intervene')) stepped++;
      expect(w.heat?.interveners ?? 0).toBeLessThanOrEqual(2);
    }
    expect(hot).toBeGreaterThan(8);
    expect(stepped).toBeGreaterThan(0);
    expect(stepped).toBeLessThan(12);
  }, 60_000);

  test('justified shooting adds no heat', () => {
    const w = createWorld(hood, gas, { seed: 3, driverMode: 'comply' });
    w.officer.hp = 1000;
    w.officer.pos = { x: 27, y: 0, z: -25.5 };
    w.driver.gunOut = true;
    w.driver.state = 'armed';
    w.driver.fireCd = 99;
    for (let i = 0; i < 30 * 3 && w.driver.state === 'armed' && !w.driver.ragdoll; i++) step(w, rampage(w));
    const shots = w.events.filter((e) => e.type === 'shot' && e.by === 'officer');
    expect(shots.length).toBeGreaterThan(0);
    expect(shots.filter((s) => s.type === 'shot' && s.justified).length).toBeGreaterThan(0);
    expect(w.heat?.n ?? 0).toBe(0);
  });
});
