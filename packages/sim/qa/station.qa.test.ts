import { describe, expect, test } from 'vitest';
import { TOWN_SECRETS, type Vec3 } from '@ci/shared';
import {
  addOfficer,
  createShift,
  emptyInput,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
} from '../src/index';
import { findPath } from '../src/nav';
import { CATALOG } from '../test/content';

/**
 * The police station, on foot: the first half minute of every shift. The officer is walked with the
 * same stick a player has, so a desk in the way or a doorway too tight to get through shows here.
 */
const hood = CATALOG.levels.neighborhood!;
const shift = (seed = 1): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = 1e9;
  return s;
};
const at = (x: number, z: number): Vec3 => ({ x, y: 0, z });
/** Everybody but officer `who` stands still. */
const tick = (s: Shift, who: number, input: Partial<PlayerInput>) =>
  stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => ({ ...emptyInput(shiftWorld(s), i), ...(i === who ? input : {}) })),
  );

/** Walks there, opening doors on the way. Returns how far off he ended up. */
function walk(s: Shift, to: Vec3, who = 0, near = 0.4, secs = 30): number {
  const w = shiftWorld(s);
  const o = w.officers[who]!;
  const left = () => Math.hypot(to.x - o.pos.x, to.z - o.pos.z);
  let path: Vec3[] = [];
  for (let i = 0; i < secs * 30 && left() > near; i++) {
    if (i % 10 === 0) path = findPath(w.level, o.pos, to) ?? [to];
    const next = path.find((p) => Math.hypot(p.x - o.pos.x, p.z - o.pos.z) > 0.3) ?? to;
    const shut = w.doors.some(
      (d, k) =>
        !d.open &&
        Math.hypot(w.level.doors![k]!.hinge.x - o.pos.x, w.level.doors![k]!.hinge.z - o.pos.z) < 1.8,
    );
    tick(s, who, {
      yaw: Math.atan2(o.pos.x - next.x, o.pos.z - next.z),
      move: { x: 0, z: 1 },
      interact: shut && i % 30 === 5,
    });
  }
  return left();
}

const ROOMS: [string, Vec3][] = [
  ['the coffee', at(14.4, -96.2)],
  ['the lockers', at(16.1, -90.6)],
  ['the telescope', at(12.1, -90.4)],
  ['behind the front desk', at(25.3, -96.3)],
  ['the squad room', at(30.4, -91.2)],
  ['the board about the Chief', at(27.7, -93.2)],
  ['the cell', at(35.6, -96)],
  ['the evidence', at(38.5, -96)],
  ['the Chief’s office', at(36.3, -91)],
  ['the car park', at(42.2, -93.5)],
  ['the K9 car', at(49, -91.5)],
];

describe('the police station', () => {
  test('the shift starts indoors, facing the way out, and the car is a few steps away', () => {
    const s = shift();
    const w = shiftWorld(s);
    const o = w.officer;
    expect(o.pos.x).toBeGreaterThan(9);
    expect(o.pos.x).toBeLessThan(17);
    // Looking west, at the car through the open door.
    const car = w.cars[0]!;
    expect(Math.abs(Math.atan2(Math.sin(o.yaw - Math.PI / 2), Math.cos(o.yaw - Math.PI / 2)))).toBeLessThan(
      0.3,
    );
    // Holding forward and nothing else gets him there.
    for (let i = 0; i < 30 * 8 && Math.hypot(car.pos.x - o.pos.x, car.pos.z - o.pos.z) > 2.3; i++)
      tick(s, 0, { yaw: o.yaw, move: { x: 0, z: 1 } });
    expect(Math.hypot(car.pos.x - o.pos.x, car.pos.z - o.pos.z)).toBeLessThan(2.4);
    for (let i = 0; i < 60 && !o.seated; i++) tick(s, 0, { interact: i % 30 === 5 });
    expect(o.seated).toBe(true);
  });

  test('every room can be walked to and out of again', () => {
    const s = shift();
    const start = { ...shiftWorld(s).officer.pos };
    for (const [name, to] of ROOMS) expect(walk(s, to), name).toBeLessThan(0.45);
    expect(walk(s, start), 'back to the ready room').toBeLessThan(0.45);
  });

  test('five friends start apart, inside, and all five get out', () => {
    const s = shift();
    const w = shiftWorld(s);
    while (w.officers.length < 5) addOfficer(w);
    for (const [i, o] of w.officers.entries()) {
      expect(o.pos.x, `officer ${i}`).toBeGreaterThan(9.2);
      expect(o.pos.x, `officer ${i}`).toBeLessThan(16.4);
      for (const p of w.officers.slice(i + 1))
        expect(Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z)).toBeGreaterThan(0.6);
    }
    for (const i of w.officers.keys())
      expect(walk(s, at(7.7, -96 + i * 1.3), i), `officer ${i}`).toBeLessThan(0.45);
  });

  test('more ammo asked for indoors is set down outside, a short walk away', () => {
    const s = shift();
    const w = shiftWorld(s);
    w.officer.mags = 0;
    tick(s, 0, { command: 'ammo' });
    for (let i = 0; i < 30 * 25 && !w.fleet?.crate; i++) tick(s, 0, {});
    const crate = { ...w.fleet!.crate!.pos };
    expect(crate.x, 'outside').toBeLessThan(9);
    expect(Math.hypot(crate.x - w.officer.pos.x, crate.z - w.officer.pos.z)).toBeLessThan(8.5);
    walk(s, crate, 0, 0.8, 10);
    for (let i = 0; i < 30; i++) tick(s, 0, {});
    expect(w.officer.mags).toBe(w.equipment.pistol.mags);
  });

  test('the Chief is a mop, and the machine is a long way ahead of the desk', () => {
    const s = shift();
    const w = shiftWorld(s);
    for (const [id, from] of [
      ['acting-chief', at(36.5, -90.8)],
      ['now-serving', at(20.9, -90)],
    ] as const) {
      const t = TOWN_SECRETS.find((x) => x.id === id)!;
      const o = w.officer;
      Object.assign(o.pos, from);
      const yaw = Math.atan2(o.pos.x - t.at!.x, o.pos.z - t.at!.z);
      tick(s, 0, { yaw });
      tick(s, 0, { yaw, interact: true });
      tick(s, 0, { yaw });
      expect(
        w.events.some((e) => e.type === 'secret' && e.id === id),
        id,
      ).toBe(true);
    }
  });
});
