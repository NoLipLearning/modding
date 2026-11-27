import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, lineOfSight, raycast, type World } from '../src/index';
import { run } from './helpers';

const apartment = loadLevel(apartmentJson);
const onFoot = IncidentSchema.parse({
  ...incidentJson,
  site: { kind: 'domestic' },
  roles: { driver: { exitAfter: [99, 99], seat: 'suspectStart', onFoot: true } },
});
const world = () => createWorld(apartment, onFoot, { seed: 1, driverMode: 'comply' });
const P = (x: number, y: number, z: number) => ({ x, y, z });

/** Walks the officer in a straight line (world-space direction) for `s` seconds. */
function walk(w: World, dx: number, dz: number, s: number): void {
  // Movement input is relative to where the officer faces: face the direction and walk forward.
  const yaw = Math.atan2(-dx, -dz);
  w.officer.yaw = yaw;
  run(w, s, { yaw, move: { x: 0, z: 1 } });
}

describe('walls and doors in the sim', () => {
  test('the officer stops at a wall but walks through an open doorway', () => {
    const w = world();
    // Hallway, facing the wall left of the front door: blocked.
    w.officer.pos = P(0.6, 0, -1);
    walk(w, 0, 1, 2);
    expect(w.officer.pos.z).toBeLessThan(0);
    // Open the front door and walk straight in.
    w.doors[0]!.open = true;
    w.doors[0]!.angle = apartment.doors![0]!.openAngle;
    w.officer.pos = P(2.05, 0, -1);
    walk(w, 0, 1, 2);
    expect(w.officer.pos.z).toBeGreaterThan(1);
  });

  test('a closed door blocks walking', () => {
    const w = world();
    w.officer.pos = P(2.05, 0, -1);
    walk(w, 0, 1, 2);
    expect(w.officer.pos.z).toBeLessThan(0);
  });

  test('walls and closed doors stop bullets and sight; windows and open doors do not', () => {
    const w = world();
    const eye = P(2.05, 1.4, -1);
    // Through the closed front door.
    const door = raycast(w, eye, P(0, 0, 1), 5, { driver: false });
    expect(door?.kind === 'world' && door.tag).toBe('door:frontDoor');
    expect(lineOfSight(w, eye, P(2.05, 1.4, 2))).toBe(false);
    w.doors[0]!.angle = apartment.doors![0]!.openAngle;
    expect(lineOfSight(w, eye, P(2.05, 1.4, 2))).toBe(true);
    // A plain wall.
    expect(lineOfSight(w, P(0.6, 1.4, -1), P(0.6, 1.4, 1))).toBe(false);
    // The kitchen window on the east wall, from the lot outside.
    expect(lineOfSight(w, P(12, 1.4, 2.1), P(8.5, 1.4, 2.1))).toBe(true);
    // Under the sill it's wall.
    expect(lineOfSight(w, P(12, 0.5, 2.1), P(8.5, 0.5, 2.1))).toBe(false);
  });

  test('furniture blocks walking and low furniture blocks low shots', () => {
    const w = world();
    w.officer.pos = P(2.6, 0, 1.2);
    walk(w, 0, 1, 1.5); // into the sofa at z 1.85
    expect(w.officer.pos.z).toBeLessThan(1.6);
    expect(lineOfSight(w, P(2.6, 0.4, 1.2), P(2.6, 0.4, 3))).toBe(false);
    expect(lineOfSight(w, P(2.6, 1.5, 1.2), P(2.6, 1.5, 3))).toBe(true);
  });
});
