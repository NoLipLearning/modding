import { describe, expect, test } from 'vitest';
import { computeReview, toRecording, WireInputSchema, toWire, emptyInput } from '../src/index';
import { aimAtDriver, driverReady, makeWorld, run, runUntil } from './helpers';
import type { World } from '../src/index';

/** The officer 2 m from the suspect, looking at him, pepper spray drawn. */
function close(w: World, dist = 2): void {
  const d = w.driver.pos;
  w.officer.pos = { x: d.x, y: 0, z: d.z - dist };
  w.officer.weapon = 3;
  const a = aimAtDriver(w);
  w.officer.yaw = a.yaw;
  w.officer.pitch = a.pitch;
}
const burst = (w: World) =>
  run(w, 0.5, { weapon: 3, fire: true, aim: true, yaw: w.officer.yaw, pitch: w.officer.pitch });

describe('pepper spray', () => {
  test('a burst blinds a standing suspect: he stumbles, coughing, and then complies', () => {
    const w = makeWorld({ driverMode: 'comply' });
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
    close(w);
    burst(w);
    const e = w.events.find((x) => x.type === 'spray');
    expect(e && e.type === 'spray' && e.hit).toBe(true);
    // Dec 19: he is blind for a moment (no instant kneel), then he gives up on his own.
    expect(w.driver.fight?.blind).toBeDefined();
    expect(w.officer.pepper).toBe(w.equipment.pepper.charges - 1);
    expect(runUntil(w, (x) => x.driver.state === 'kneeling', 6)).toBe(true);
    expect(w.driver.compliance).toBe(100);
  });

  test('it takes the gun out of an armed suspect', () => {
    const w = driverReady('fight', 'armed');
    close(w, 2.2);
    burst(w);
    expect(w.driver.gunOut).toBe(false);
    expect(w.driver.fight?.blind).toBeDefined();
    expect(w.events.some((x) => x.type === 'drop')).toBe(true);
  });

  test('out of range it only hisses', () => {
    const w = makeWorld({ driverMode: 'comply' });
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    close(w, 8);
    burst(w);
    const e = w.events.find((x) => x.type === 'spray');
    expect(e && e.type === 'spray' && e.hit).toBe(false);
    expect(w.driver.state).toBe('standing');
  });

  test('bursts run out and the trigger then clicks empty', () => {
    const w = makeWorld({ driverMode: 'comply' });
    w.officer.weapon = 3;
    w.officer.pepper = 0;
    run(w, 1, { weapon: 3, fire: true });
    expect(w.events.some((x) => x.type === 'dryFire')).toBe(true);
    expect(w.events.some((x) => x.type === 'spray')).toBe(false);
  });

  test('spraying a man who already has his hands up is over-aggressive and shows in the review', () => {
    const w = makeWorld({ driverMode: 'comply' });
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    w.driver.compliance = 90;
    close(w);
    burst(w);
    const r = computeReview(toRecording(w));
    expect(r.sprayed).toBe(1);
    expect(r.items.some(([t]) => t.startsWith('Over-aggressive'))).toBe(true);
  });

  test('weapon 3 travels over the wire', () => {
    const w = makeWorld();
    const wire = toWire({ ...emptyInput(w), weapon: 3 });
    expect(WireInputSchema.safeParse(wire).success).toBe(true);
  });
});
