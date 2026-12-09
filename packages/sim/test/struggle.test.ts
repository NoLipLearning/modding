import { describe, expect, test } from 'vitest';
import { P, emptyInput, step, type DriverState, type World } from '../src/index';
import { particlesFromSkeleton } from '../src/ragdoll/body';
import { forwardKinematics } from '../src/skeleton';
import { aimAndFire, aimAtDriver, driverReady, run, runUntil } from './helpers';

const pelvisY = (w: World) => w.driver.ragdoll?.pos[P.pelvis * 3 + 1] ?? -1;

/** An armed fighter, tased where he stands (4 m away), and left on the ground until he starts fighting. */
function struggling(seed = 1, gunLeftOut = false): World {
  const w = driverReady('fight', 'armed', { seed });
  w.officer.hp = 1e6;
  aimAndFire(w, 2);
  expect(w.driver.state).toBe('tased');
  // Most tests are about the struggle itself: the dropped gun is already secured.
  if (!gunLeftOut) w.groundGun.visible = false;
  expect(runUntil(w, (x) => x.driver.state === 'struggling', 7)).toBe(true);
  return w;
}

/** Puts the officer right beside him, facing him. */
function closeIn(w: World): void {
  w.officer.pos = { x: w.driver.pos.x + 0.9, y: 0, z: w.driver.pos.z };
}

describe('fighting back up after a tase', () => {
  test('left alone, he pushes up onto hands and knees and gets to his feet', () => {
    for (const seed of [1, 2, 3]) {
      const w = struggling(seed);
      const seen = new Set<DriverState>();
      let highest = 0;
      let pop = Infinity;
      runUntil(
        w,
        (x) => {
          seen.add(x.driver.state);
          if (x.driver.state === 'struggling') highest = Math.max(highest, pelvisY(x));
          return x.driver.state === 'standing';
        },
        8,
      );
      expect([...seen]).toEqual(['struggling', 'rising', 'standing']);
      // On hands and knees the short-legged body's hips are about 0.34 m up.
      expect(highest).toBeGreaterThan(0.25);
      expect(w.driver.ragdoll).toBeNull();
      expect(w.events.some((e) => e.type === 'getUp')).toBe(true);
      // The animated body takes over where the ragdoll left off (no visible jump).
      const w2 = struggling(seed);
      for (let i = 0; i < 30 * 8 && w2.driver.state === 'struggling'; i++) {
        const before = w2.driver.ragdoll!.pos.slice();
        step(w2, emptyInput(w2));
        if ((w2.driver.state as DriverState) !== 'rising') continue;
        const now = particlesFromSkeleton(forwardKinematics(w2.driver.pose, w2.driver.pos, w2.driver.yaw));
        pop = 0;
        for (let k = 0; k < now.length; k += 3)
          pop = Math.max(
            pop,
            Math.hypot(now[k]! - before[k]!, now[k + 1]! - before[k + 1]!, now[k + 2]! - before[k + 2]!),
          );
      }
      expect(pop).toBeLessThan(0.25);
    }
  });

  test('a runner who makes it up takes off', () => {
    const w = driverReady('flee', 'holding');
    w.officer.hp = 1e6;
    aimAndFire(w, 2);
    expect(runUntil(w, (x) => x.driver.state === 'struggling', 7)).toBe(true);
    expect(runUntil(w, (x) => x.driver.state === 'flee', 8)).toBe(true);
  });

  test('holding F on him pins him down while the cuffs go on', () => {
    const w = struggling();
    closeIn(w);
    const seen = new Set<DriverState>();
    const cuffed = runUntil(
      w,
      (x) => {
        seen.add(x.driver.state);
        return x.driver.state === 'cuffed';
      },
      5,
      () => ({ interact: true }),
    );
    expect(cuffed).toBe(true);
    expect(seen.has('rising')).toBe(false);
  });

  test('pulling the trigger again sends another cycle down the wires', () => {
    const w = struggling();
    expect(w.officer.taser).toBe(0);
    aimAndFire(w, 2);
    expect(w.driver.state).toBe('tased');
    expect(w.driver.tasedCount).toBe(2);
    expect(w.events.filter((e) => e.type === 'taser' && e.hit)).toHaveLength(2);
  });

  test('once he is up and away the wires are gone: the trigger just clicks', () => {
    const w = struggling();
    runUntil(w, (x) => x.driver.state === 'standing', 8);
    w.officer.pos = { x: w.driver.pos.x + 12, y: 0, z: w.driver.pos.z };
    aimAndFire(w, 2);
    expect(w.driver.state).not.toBe('tased');
    expect(w.events.some((e) => e.type === 'dryFire')).toBe(true);
  });

  test('tackled on the way up, he is back on the ground still fighting', () => {
    const w = struggling();
    expect(runUntil(w, (x) => x.driver.state === 'rising', 8)).toBe(true);
    closeIn(w);
    for (let i = 0; i < 4 && w.driver.state === 'rising'; i++) {
      step(w, { ...emptyInput(w), interact: true });
      step(w, emptyInput(w));
    }
    expect(w.driver.state).toBe('struggling');
    expect(w.driver.ragdoll).not.toBeNull();
  });

  test('"Get on the ground!" can get him to quit fighting', () => {
    let quit = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = struggling(seed);
      closeIn(w);
      for (let i = 0; i < 6 && w.driver.state === 'struggling'; i++) {
        step(w, { ...emptyInput(w), ...aimAtDriver(w), command: 'ground' });
        run(w, 1.2);
        if ((w.driver.state as DriverState) === 'rising') break;
      }
      if (w.driver.state === 'prone') quit++;
    }
    expect(quit).toBeGreaterThan(0);
  });

  test('someone who wants no trouble usually stays down', () => {
    let stayed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = driverReady('comply', 'holding', { seed });
      w.officer.hp = 1e6;
      aimAndFire(w, 2);
      run(w, 6);
      if (w.driver.state === 'prone') stayed++;
    }
    expect(stayed).toBeGreaterThanOrEqual(6);
  });
});

describe('going back for the dropped weapon', () => {
  test('a fighter who gets up goes for the gun still on the ground and ends up armed again', () => {
    const w = struggling(1, true);
    expect(w.groundGun.visible).toBe(true);
    expect(runUntil(w, (x) => !!x.driver.grab, 10)).toBe(true);
    expect(w.events.some((e) => e.type === 'grabTry')).toBe(true);
    expect(runUntil(w, (x) => x.driver.state === 'armed', 10)).toBe(true);
    expect(w.driver.gunOut).toBe(true);
    expect(w.groundGun.visible).toBe(false);
  });

  test('securing the gun first takes the fight out of him', () => {
    const w = struggling(1, true);
    expect(runUntil(w, (x) => !!x.driver.grab, 10)).toBe(true);
    w.groundGun.visible = false;
    run(w, 0.2);
    expect(w.driver.state).toBe('hands_up');
    expect(w.driver.gunOut).toBe(false);
  });
});
