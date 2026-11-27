import { describe, expect, test } from 'vitest';
import { emptyInput, eyeOf, nearestDoor, officerEye, step, useHint, type World } from '../src/index';
import { makeWorld, run, runUntil } from './helpers';

const types = (w: World) => w.events.map((e) => e.type);

describe('lean', () => {
  test('leaning moves the eye sideways and lower, and shots come from there', () => {
    const w = makeWorld();
    w.officer.pos = { x: 0, y: 0, z: 0 };
    w.officer.yaw = 0; // facing -Z, right is +X
    const e0 = officerEye(w);
    run(w, 1, { yaw: 0, lean: 1 });
    const e1 = officerEye(w);
    expect(e1.x - e0.x).toBeGreaterThan(0.3);
    expect(e1.y).toBeLessThan(e0.y);
    run(w, 1, { yaw: 0, lean: -1 });
    expect(officerEye(w).x - w.officer.pos.x).toBeLessThan(-0.3);
    run(w, 1, { yaw: 0 });
    expect(w.officer.lean).toBe(0);
  });

  test('a wall stops the lean so the eye never pokes through', () => {
    const w = makeWorld();
    w.level = { ...w.level, solids: [{ minX: 0.5, maxX: 1.5, minZ: -2, maxZ: 2 }] };
    w.officer.pos = { x: 0.1, y: 0, z: 0 };
    run(w, 1, { yaw: 0, lean: 1 });
    expect(eyeOf(w.officer).x).toBeLessThan(0.5);
  });

  test('no lean while sprinting', () => {
    const w = makeWorld();
    run(w, 1, { lean: 1, sprint: true, move: { x: 0, z: 1 } });
    expect(Math.abs(w.officer.lean)).toBeLessThan(0.05);
  });
});

describe('body collision', () => {
  test('the officer cannot walk through a standing driver', () => {
    const w = makeWorld();
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
    const d = w.driver.pos;
    w.officer.pos = { x: d.x, y: 0, z: d.z + 2 };
    w.driver.beatAt = 999;
    // Walk straight at him (facing -Z toward him).
    run(w, 2, { yaw: 0, move: { x: 0, z: 1 } });
    expect(Math.hypot(w.officer.pos.x - w.driver.pos.x, w.officer.pos.z - w.driver.pos.z)).toBeGreaterThan(
      0.6,
    );
  });
});

describe('doors', () => {
  const atGate = (w: World) => {
    w.officer.pos = { x: 7.5, y: 0, z: 41.3 };
  };

  test('the gate blocks the way when closed and opens with the use key', () => {
    const w = makeWorld();
    atGate(w);
    expect(nearestDoor(w)).toBe(0);
    expect(useHint(w)).toBe('F  Open gate');
    // Walk +X into the closed gate: stays on this side.
    run(w, 1.5, { yaw: -Math.PI / 2, move: { x: 0, z: 1 } });
    expect(w.officer.pos.x).toBeLessThan(8.2);
    step(w, { ...emptyInput(w), interact: true });
    run(w, 1);
    expect(types(w)).toContain('door');
    expect(w.doors[0]!.open).toBe(true);
    expect(w.frames.at(-1)!.doors[0]).toBeCloseTo(Math.PI / 2, 3);
    expect(useHint(w)).toBe('F  Close gate');
    atGate(w);
    run(w, 2, { yaw: -Math.PI / 2, move: { x: 0, z: 1 } });
    expect(w.officer.pos.x).toBeGreaterThan(8.3);
  });
});
