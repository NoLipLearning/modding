import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, type CivilianBehavior } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import {
  availableOrders,
  computeReview,
  createWorld,
  emptyInput,
  findPath,
  step,
  toRecording,
  visibleCues,
  type World,
} from '../src/index';
import { run } from './helpers';

const apartment = loadLevel(apartmentJson);
const P = (x: number, y: number, z: number) => ({ x, y, z });
const one = (b: CivilianBehavior) => ({ calm: 0, panic: 0, freeze: 0, film: 0, refuse: 0, [b]: 1 });

function incident(neighbor: CivilianBehavior = 'calm') {
  return IncidentSchema.parse({
    ...incidentJson,
    site: { kind: 'domestic' },
    roles: { driver: { exitAfter: [99, 99], seat: 'suspectStart', onFoot: true } },
    civilians: [
      {
        id: 'neighbor',
        name: 'Neighbor',
        start: 'neighborStart',
        exit: 'hallExit',
        odds: one(neighbor),
        asHappened: neighbor,
      },
      {
        id: 'victim',
        name: 'Victim',
        start: 'victimStart',
        exit: 'hallExit',
        odds: one('freeze'),
        asHappened: 'freeze',
      },
    ],
  });
}
function world(neighbor: CivilianBehavior = 'calm'): World {
  const w = createWorld(apartment, incident(neighbor), { seed: 3, driverMode: 'comply' });
  w.driver.beatAt = 999;
  return w;
}
/** Officer in the hallway looking east at the neighbor. */
function faceNeighbor(w: World): void {
  w.officer.pos = P(6.5, 0, -1.2);
  w.officer.yaw = -Math.PI / 2; // facing +X
}
const order = (w: World, id: 'leave' | 'comeHere' | 'getBack' | 'hands' | 'ground') => {
  step(w, { ...emptyInput(w), yaw: w.officer.yaw, command: id });
  run(w, 1.2, { yaw: w.officer.yaw });
};
const civ = (w: World, id: string) => w.civilians.find((c) => c.id === id)!;

describe('paths', () => {
  test('a path from the bedroom to the hallway goes through the doors, not the walls', () => {
    const path = findPath(apartment, P(2.5, 0, 6.2), P(-2.4, 0, -1.1))!;
    expect(path.length).toBeGreaterThan(1);
    // It must pass the bedroom doorway (x 3.6-4.5 at z=5) and the front door (x 1.5-2.4 at z=0).
    const crosses = (z: number, x0: number, x1: number) =>
      path.some((p, i) => {
        const a = i ? path[i - 1]! : P(2.5, 0, 6.2);
        if ((a.z - z) * (p.z - z) > 0) return false;
        const t = (z - a.z) / (p.z - a.z || 1);
        const x = a.x + (p.x - a.x) * t;
        return x > x0 && x < x1;
      });
    expect(crosses(5, 3.6, 4.5)).toBe(true);
    expect(crosses(0, 1.5, 2.4)).toBe(true);
  });
});

describe('civilians', () => {
  test('behaviours come from the odds (or the real call) and are logged', () => {
    const w = world('film');
    expect(w.civilians.map((c) => c.behavior)).toEqual(['film', 'freeze']);
    expect(w.events.filter((e) => e.type === 'civilian')).toHaveLength(2);
  });

  test('orders go to the person you face; the wheel offers bystander orders', () => {
    const w = world();
    faceNeighbor(w);
    expect(availableOrders(w)).toContain('leave');
    expect(visibleCues(w)[0]).toBe('NEIGHBOR');
    w.officer.yaw = Math.PI; // turn away: back to the suspect's orders
    expect(availableOrders(w)).not.toContain('leave');
  });

  test('a calm neighbor told to leave walks to the exit and is gone', () => {
    const w = world('calm');
    faceNeighbor(w);
    order(w, 'leave');
    expect(civ(w, 'neighbor').state).toBe('walk');
    run(w, 12, { yaw: w.officer.yaw });
    expect(civ(w, 'neighbor').state).toBe('gone');
    expect(w.events.some((e) => e.type === 'civilianLeft' && e.id === 'neighbor')).toBe(true);
  });

  test('someone filming needs telling twice; someone refusing three times', () => {
    const film = world('film');
    faceNeighbor(film);
    run(film, 0.5, { yaw: film.officer.yaw });
    expect(civ(film, 'neighbor').phoneOut).toBe(true);
    order(film, 'leave');
    expect(civ(film, 'neighbor').state).not.toBe('walk');
    order(film, 'leave');
    expect(civ(film, 'neighbor').state).toBe('walk');

    const refuse = world('refuse');
    faceNeighbor(refuse);
    order(refuse, 'leave');
    order(refuse, 'leave');
    expect(civ(refuse, 'neighbor').state).not.toBe('walk');
    order(refuse, 'leave');
    expect(civ(refuse, 'neighbor').state).toBe('walk');
  });

  test('come here brings them to the officer through the kitchen doorway', () => {
    const w = world();
    w.doors[0]!.open = true;
    const v = civ(w, 'victim');
    // Officer in the living room looking at the victim in the kitchen.
    w.officer.pos = P(4.5, 0, 1.4);
    w.officer.yaw = -Math.PI / 2;
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, command: 'comeHere' });
    run(w, 0.2, { yaw: w.officer.yaw });
    expect(v.state).toBe('walk');
    run(w, 4, { yaw: w.officer.yaw });
    expect(v.state).toBe('idle');
    expect(Math.hypot(v.pos.x - 4.5, v.pos.z - 1.4)).toBeLessThan(1.6);
  });

  test('a shot makes a panicking neighbor run for the exit', () => {
    const w = world('panic');
    w.officer.weapon = 1;
    w.officer.pos = P(1.95, 0, -1);
    w.officer.yaw = Math.PI;
    step(w, { ...emptyInput(w), yaw: Math.PI, pitch: -0.6, fire: true });
    run(w, 0.3, { yaw: Math.PI, pitch: -0.6 });
    const n = civ(w, 'neighbor');
    expect(n.scared).toBe(true);
    expect(n.state).toBe('walk');
    expect(n.goal).toBe('flee');
  });

  test('shooting a bystander goes on the review and caps the grade', () => {
    const w = world();
    faceNeighbor(w);
    w.officer.pitch = -0.05;
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, pitch: -0.05, aim: true });
    run(w, 0.5, { yaw: w.officer.yaw, pitch: -0.05, aim: true });
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, pitch: -0.05, aim: true, fire: true });
    run(w, 0.2, { yaw: w.officer.yaw });
    expect(civ(w, 'neighbor').state).toBe('down');
    const r = computeReview(toRecording(w));
    expect(r.civiliansHitByOfficer).toBe(1);
    expect(r.items.some(([t]) => t.startsWith('Shot a bystander (neighbor)'))).toBe(true);
    expect('SABC').not.toContain(r.grade);
    expect(r.civilians.find((c) => c.id === 'neighbor')!.outcome).toMatch(/hurt|killed/);
  });

  test('civilians are recorded in every frame', () => {
    const w = world();
    run(w, 0.5);
    const rec = toRecording(w);
    expect(rec.civilians?.map((c) => c.name)).toEqual(['Neighbor', 'Victim']);
    expect(rec.frames.at(-1)!.civilians).toHaveLength(2);
  });
});
