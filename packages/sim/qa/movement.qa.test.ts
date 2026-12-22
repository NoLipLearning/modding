import { describe, expect, test } from 'vitest';
import { levelGeometry } from '@ci/shared';
import { createShift, emptyInput, shiftWorld, stepShift, type PlayerInput, type Shift } from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Plan 16 Track M: moving on foot feels weighty but in control. A sprint builds up rather than
 * snapping to full speed, letting go stops you within a short step, and walking at a wall slides
 * along it without storing speed into it.
 */
const town = CATALOG.levels.neighborhood!;
/** One unbroken test wall over the west shops' front, so doorways moving on the map can't change these. */
const hood = {
  ...town,
  solids: [...town.solids, { minX: -9, maxX: -8.5, minZ: -73.5, maxZ: -56 }],
};

function patrol(): Shift {
  const s = createShift(hood, { seed: 2, incidents: CATALOG.incidents, length: 1200, time: 'night' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  const w = shiftWorld(s);
  w.walkers = [];
  w.cars = [];
  return s;
}
function step(s: Shift, input: Partial<PlayerInput> = {}, n = 1): void {
  for (let k = 0; k < n; k++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? input : {}) })),
    );
  }
}
const speed = (s: Shift) => Math.hypot(shiftWorld(s).officer.vel.x, shiftWorld(s).officer.vel.z);

/** Middle of an open stretch of the main road, facing up it (+z is yaw pi: officers look along -sin, -cos). */
function openRoad(s: Shift): void {
  const o = shiftWorld(s).officer;
  o.pos = { x: 1, y: 0, z: -40 };
  o.yaw = Math.PI;
}

describe('moving on foot (plan 16 M)', () => {
  test('a sprint builds over about half a second, then holds full speed', () => {
    const s = patrol();
    openRoad(s);
    const go = { move: { x: 0, z: 1 }, sprint: true, yaw: Math.PI };
    step(s, go, 3); // 0.1 s
    expect(speed(s)).toBeLessThan(2.6);
    step(s, go, 27); // 1 s in all
    expect(speed(s)).toBeGreaterThan(5.4);
  });

  test('letting go of a sprint stops you in well under half a second and under a metre', () => {
    const s = patrol();
    openRoad(s);
    step(s, { move: { x: 0, z: 1 }, sprint: true, yaw: Math.PI }, 45);
    const z0 = shiftWorld(s).officer.pos.z;
    step(s, { yaw: Math.PI }, 9); // 0.3 s
    expect(speed(s)).toBeLessThan(0.3);
    expect(Math.abs(shiftWorld(s).officer.pos.z - z0)).toBeLessThan(1);
  });

  test('walking at a wall at 30 degrees slides along it and keeps no speed pressing into it', () => {
    const s = patrol();
    const w = shiftWorld(s);
    // The test wall west of Main St: its east face is x = -8.5, from z -73.5 to -56.
    const wall = levelGeometry(w.level).solids.find((b) => b.maxX === -8.5 && b.minZ < -66 && b.maxZ > -66);
    expect(wall).toBeTruthy();
    const o = w.officer;
    o.pos = { x: -8.0, y: 0, z: -72 };
    // Forward is (-sin yaw, -cos yaw): aim 30 degrees off +z, toward the wall (-x).
    const yaw = Math.PI - Math.PI / 6;
    const z0 = o.pos.z;
    for (let i = 0; i < 30; i++) {
      step(s, { move: { x: 0, z: 1 }, yaw });
      // Never inside the wall, and never storing speed into it.
      expect(o.pos.x).toBeGreaterThan(-8.5);
    }
    expect(o.vel.x).toBeGreaterThan(-0.05);
    // 70% of the walking speed's share along the wall (2.5 m/s x cos 30) over the second.
    expect(o.pos.z - z0).toBeGreaterThan(2.5 * Math.cos(Math.PI / 6) * 0.7);
  });
});
