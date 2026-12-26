import { expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, POSES, step, type World } from '../src/index';
import { doorSegment, toggleDoor } from '../src/doors';
import { cotIn } from '../src/emsCrew';
import { canAid, canCuff, canTakedown } from '../src/interactions';
import { driverSkeleton } from '../src/raycast';
import { setState } from '../src/driver/actions';
import { newCar } from '../src/vehicle';
import { CATALOG } from '../test/content';
import { driverReady, run, runUntil, taseHim } from '../test/helpers';

/** The "Known problems" list of the development log (Eric, Dec 26: "also fix the known problems"). */

/** How far each hand is behind his back (m, along the way his chest faces; minus is in front). */
function behindBack(w: World): number[] {
  const s = driverSkeleton(w);
  const front = [s.spine.R[6], s.spine.R[7], s.spine.R[8]];
  return [s.handL.p, s.handR.p].map(
    (h) =>
      -((h.x - s.hips.p.x) * front[0]! + (h.y - s.hips.p.y) * front[1]! + (h.z - s.hips.p.z) * front[2]!),
  );
}

test.each(['kneeling', 'prone'] as const)('hands said to be behind the back are there: %s', (state) => {
  const w = driverReady('comply', 'holding', { seed: 4 });
  w.driver.compliance = 100;
  w.driver.stayKneel = true;
  setState(w, state);
  run(w, 1.5);
  issueCommand(w, 'behind');
  run(w, 1.5);
  expect(w.driver.handsBehind).toBe(true);
  expect(w.driver.state).toBe(state);
  for (const far of behindBack(w)) expect(far, 'hand behind the back (m)').toBeGreaterThan(0.12);
});

test('the same for somebody who was tased to the ground', () => {
  let seen = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const w = driverReady('comply', 'holding', { seed });
    if (!taseHim(w) || !runUntil(w, (x) => x.driver.state === 'prone', 12)) continue;
    run(w, 3);
    if (w.driver.state !== 'prone' || !w.driver.ragdoll) continue;
    issueCommand(w, 'behind');
    run(w, 3);
    if (w.driver.state !== 'prone' || !w.driver.handsBehind) continue;
    seen++;
    const s = driverSkeleton(w);
    const gap = Math.hypot(s.handL.p.x - s.handR.p.x, s.handL.p.y - s.handR.p.y, s.handL.p.z - s.handR.p.z);
    expect(gap, `seed ${seed}: hands together (m)`).toBeLessThan(0.35);
    run(w, 4);
    expect(w.driver.ragdoll.sleeping, `seed ${seed}: comes to rest`).toBe(true);
  }
  expect(seen).toBeGreaterThan(1);
});

test('nobody is cuffed, grabbed or treated through a shut door or a wall', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'motel-noise')!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply', twists: 'none' });
  const doors = w.level.doors!;
  let tried = 0;
  doors.forEach((def, i) => {
    if (w.doors[i]!.open || w.doors[i]!.angle || def.kind === 'gate') return;
    const [a, b] = doorSegment(def, 0);
    const l = Math.hypot(b.x - a.x, b.z - a.z);
    const n = { x: -(b.z - a.z) / l, z: (b.x - a.x) / l };
    const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    const at = (k: number) => ({ x: mid.x + n.x * k, y: 0, z: mid.z + n.z * k });
    w.officer.pos = at(0.6);
    w.driver.pos = at(-0.6);
    tried++;
    for (const s of ['prone', 'kneeling'] as const) {
      w.driver.state = s;
      expect(canCuff(w), `door ${i} ${s}`).toBe(false);
    }
    w.driver.state = 'hands_up';
    expect(canTakedown(w), `door ${i} grab`).toBe(false);
    [w.driver.state, w.driver.wounded] = ['down', true];
    expect(canAid(w), `door ${i} aid`).toBe(false);
    if (tried > 1 || w.doors[i]!.locked) return;
    // Open it, and the same man can be cuffed.
    toggleDoor(w, i);
    w.doors[i]!.angle = 1.5;
    w.driver.state = 'prone';
    expect(canCuff(w), 'open door').toBe(true);
  });
  expect(tried).toBeGreaterThan(10);
});

test('the influencer call: the stretcher goes round the parked cars, wherever yours is', () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'case-influencer-hostage')!;
  // Your car right between him and the ambulance, across its back, and by the pumps.
  for (const [x, z, yaw] of [
    [35.9, -16.1, 2.1],
    [40.4, -18.6, 5.6],
    [36.5, -21.5, 4.9],
  ] as const) {
    const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 1, driverMode: 'comply', twists: 'none' });
    w.cars.push(newCar('unit', { x, y: 0, z }, yaw));
    run(w, 2);
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70, pose: POSES.down.slice() });
    issueCommand(w, 'ems');
    let deep = 0;
    for (let i = 0; i < 30 * 130 && w.ems?.phase !== 'board'; i++) {
      step(w, emptyInput(w));
      const g = w.ems?.gurney;
      if (g?.visible && !g.up && w.ems!.phase === 'wheel')
        deep = Math.max(deep, cotIn(w, g.pos, g.yaw, g.tilt));
    }
    expect(w.ems?.phase, 'they got him to the ambulance').toBe('board');
    expect(deep, `metres into something, car at ${x}, ${z}`).toBeLessThan(0.12);
  }
}, 40_000);
