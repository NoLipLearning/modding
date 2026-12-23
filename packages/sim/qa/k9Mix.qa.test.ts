import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, useHint, type World } from '../src';
import { canPet } from '../src/k9';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** Sergeant Biscuit's jobs getting in each other's way (found by the review of Dec 23). */
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;
const run = (w: World, secs: number) => {
  for (let i = 0; i < secs * 30; i++) step(w, emptyInput(w));
};

/** A call with the dog already there and waiting beside the officer. */
function withDog(id: string, level: string, mode: 'comply' | 'flee' = 'comply'): World {
  const w = createWorld(CATALOG.levels[level]!, callOf(id), { seed: 5, driverMode: mode, twists: 'none' });
  step(w, emptyInput(w));
  const at = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result',
    at: 0,
    since: 0,
    dog: { pos: { ...at }, yaw: 0, mode: 'sit' },
    handler: { pos: { ...at }, yaw: 0 },
    path: [],
    home: { ...at },
    hit: false,
  };
  return w;
}
const off = (w: World) => {
  const d = w.driver;
  d.pos = { x: w.officer.pos.x, y: 0, z: w.officer.pos.z + 6 };
  d.state = 'flee';
  d.fledOnce = true;
  d.t = 0;
  return d;
};

describe('the K9 with more than one thing to do', () => {
  test('F sends him after the one who runs, not the one already in cuffs', () => {
    const inc = callOf('case-mailbox-bandit');
    const w = withDog(inc.id, inc.level);
    w.driver.state = 'cuffed';
    const x = w.extras[0]!;
    x.pos = { x: w.officer.pos.x, y: 0, z: w.officer.pos.z + 3 };
    x.state = 'flee';
    x.t = 0;
    expect(useHint(w)).toBe('F  Send Sergeant Biscuit');
    step(w, { ...emptyInput(w), interact: true });
    expect(w.k9!.chase?.who).toBe(1);
    step(w, emptyInput(w));
    expect(w.k9!.chase?.who).toBe(1);
  });

  test('he lets go of a man who gets up again or has a gun', () => {
    for (const how of ['flee', 'gun'] as const) {
      const w = withDog('traffic-stop', 'route9', 'flee');
      const d = off(w);
      step(w, { ...emptyInput(w), interact: true });
      for (let i = 0; i < 300 && !did(w, 'grab'); i++) step(w, emptyInput(w));
      expect(did(w, 'grab')).toBe(1);
      run(w, 1);
      if (how === 'gun') d.gunOut = true;
      else {
        d.ragdoll = null;
        d.state = 'flee';
      }
      step(w, emptyInput(w));
      expect(w.k9!.chase, how).toBeUndefined();
    }
  });

  test('a chase he gave up on is not started again by his handler', () => {
    const w = withDog('traffic-stop', 'route9', 'flee');
    const d = off(w);
    for (let i = 0; i < 30 * 45; i++) {
      // Always out of reach, and never off the edge of the map.
      const { x, z } = w.k9!.dog.pos;
      d.pos = { x, y: 0, z: z > w.officer.pos.z ? z - 9 : z + 9 };
      d.state = 'flee';
      d.escaped = false;
      step(w, emptyInput(w));
    }
    expect(did(w, 'sent')).toBe(1);
  });

  test('a chase in the middle of a find: he goes back and finds it, where it is', () => {
    const w = withDog('traffic-stop', 'route9');
    const o = w.officer.pos;
    w.driver.mood = { fear: 0, anger: 0, panic: 0, deception: 0 };
    w.groundGun = { visible: true, pos: { x: o.x + 1, y: 0.01, z: o.z + 5 }, ry: 0, item: 'gun' };
    for (let i = 0; i < 900 && w.k9!.find?.leg !== 'nose'; i++) step(w, emptyInput(w));
    expect(w.k9!.find?.leg).toBe('nose');
    // He is called off to the other end of the scene and comes back later.
    w.k9!.chase = { who: 0, at: w.t, pathAt: 0, caught: -1 };
    w.k9!.dog.pos = { x: o.x + 1, y: 0, z: o.z - 8 };
    step(w, emptyInput(w));
    const alerts = did(w, 'alert');
    for (let i = 0; i < 30 * 40 && did(w, 'alert') === alerts; i++) step(w, emptyInput(w));
    expect(did(w, 'alert')).toBe(alerts + 1);
    const g = w.groundGun.pos;
    expect(Math.hypot(w.k9!.dog.pos.x - g.x, w.k9!.dog.pos.z - g.z)).toBeLessThan(1);
  });

  test('somebody he can never get to does not keep him all call', () => {
    const w = withDog('traffic-stop', 'route9');
    const d = w.driver;
    d.state = 'standing';
    for (let i = 0; i < 30 * 40; i++) {
      d.mood = { fear: 80, anger: 0, panic: 80, deception: 0 };
      d.pos = { x: w.k9!.dog.pos.x, y: 0, z: w.k9!.dog.pos.z + 6 };
      step(w, emptyInput(w));
    }
    expect(w.k9!.calm).toBeUndefined();
  });

  test('nobody pets him on the person-in-crisis call', () => {
    const inc = callOf('person-in-crisis');
    const w = withDog(inc.id, inc.level);
    w.officer.yaw = Math.atan2(-1, 0);
    expect(canPet(w)).toBe(false);
  });
});
