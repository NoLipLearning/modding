import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  isFinished,
  stateHash,
  stepAll,
  type World,
} from '../src/index';
import { hordeIncident } from '../src/horde';
import { contentFolder } from './content';

const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
function hordeWorld(seed: number): World {
  const incident = hordeIncident(catalog.incidents.find((i) => i.id === 'bar-fight')!);
  return createWorld(catalog.levels[incident.level]!, incident, { seed, driverMode: 'comply', horde: true });
}

/** Co-op Mandatory Overtime: rioters split between officers; the run ends only when both are down. */
describe('co-op horde', () => {
  test('fighters go after both officers, and one officer down does not end it', () => {
    const w = hordeWorld(4);
    addOfficer(w, 'Unit 2');
    const [a, b] = w.officers;
    a!.hp = 1e9;
    b!.hp = 1e9;
    b!.pos = { x: a!.pos.x + 6, y: 0, z: a!.pos.z };
    const idle = () => w.officers.map((_o, i) => emptyInput(w, i));
    const targets = new Set<number>();
    for (let i = 0; i < 30 * 25; i++) {
      stepAll(w, idle());
      for (const c of w.civilians) if (c.fighter?.target !== undefined) targets.add(c.fighter.target);
    }
    expect(targets).toEqual(new Set([0, 1]));
    // Officer 1 goes down: still on, fighters turn to officer 2.
    a!.alive = false;
    stepAll(w, idle());
    expect(isFinished(w)).toBe(false);
    stepAll(w, idle());
    const after = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
    expect(after.every((c) => c.fighter!.target === 1)).toBe(true);
    b!.alive = false;
    for (let i = 0; i < 30 * 4; i++) stepAll(w, idle());
    expect(isFinished(w)).toBe(true);
  }, 60_000);

  test('each officer is credited with the rioters they put down', () => {
    const w = hordeWorld(6);
    addOfficer(w, 'Unit 2');
    const [a, b] = w.officers;
    b!.pos = { x: a!.pos.x + 5, y: 0, z: a!.pos.z };
    // Both shoot at the rioter nearest them, at different moments.
    const aimAt = (k: number) => {
      const o = w.officers[k]!;
      const input = { ...emptyInput(w, k), weapon: 1 as const, aim: true };
      const up = w.civilians.filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone');
      const near = up.sort(
        (p, q) =>
          Math.hypot(p.pos.x - o.pos.x, p.pos.z - o.pos.z) - Math.hypot(q.pos.x - o.pos.x, q.pos.z - o.pos.z),
      )[0];
      if (!near) return input;
      const dx = near.pos.x - o.pos.x;
      const dz = near.pos.z - o.pos.z;
      return Object.assign(input, {
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(0.82 - 1.38, Math.hypot(dx, dz)),
        fire: (w.tick + k * 3) % 6 === 0,
        reload: o.ammo === 0,
      });
    };
    for (let i = 0; i < 30 * 40; i++) {
      a!.hp = 1e9;
      b!.hp = 1e9;
      stepAll(w, [aimAt(0), aimAt(1)]);
    }
    const by = w.horde!.downedBy!;
    expect(by[0]).toBeGreaterThan(0);
    expect(by[1]).toBeGreaterThan(0);
    expect(by[0]! + by[1]!).toBeLessThanOrEqual(w.horde!.downed);
  }, 60_000);

  test('same seed, same inputs: two co-op horde runs stay in sync', () => {
    const run = () => {
      const w = hordeWorld(9);
      addOfficer(w, 'Unit 2');
      for (let i = 0; i < 30 * 20; i++)
        stepAll(
          w,
          w.officers.map((_o, k) => emptyInput(w, k)),
        );
      return stateHash(w);
    };
    expect(run()).toBe(run());
  }, 60_000);
});
