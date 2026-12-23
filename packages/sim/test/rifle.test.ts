import { describe, expect, test } from 'vitest';
import { buildCatalog, type SimEvent } from '@ci/shared';
import {
  computeReview,
  createWorld,
  emptyInput,
  freshGun,
  restore,
  snapshot,
  stateHash,
  step,
  toRecording,
  type World,
} from '../src/index';
import { officerFire } from '../src/combat';
import { innerWall, rifleStats, rifleTrace } from '../src/rifle';
import { contentFolder } from './content';
import { aimAtDriver, driverReady, incident, level, run } from './helpers';

// Trunk and long guns plan, step L5: the rifle.
type Shot = Extract<SimEvent, { type: 'shot' }>;
const pulls = (w: World) => w.events.filter((e): e is Shot => e.type === 'shot' && e.by === 'officer');
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const house = catalog.levels.house!;
const domestic = catalog.incidents.find((i) => i.id === 'barricaded-man')!;

/** In the house: the officer at `from` looking straight at the suspect standing at `to`, rifle up. */
function indoors(from: { x: number; z: number }, to: { x: number; z: number }): World {
  const w = createWorld(house, domestic, { seed: 2, driverMode: 'comply' });
  w.civilians = [];
  const d = w.driver;
  d.pos = { x: to.x, y: 0, z: to.z };
  d.state = 'standing';
  d.hp = 100;
  const o = w.officer;
  o.pos = { x: from.x, y: 0, z: from.z };
  o.vel = { x: 0, y: 0, z: 0 };
  o.yaw = Math.atan2(-(to.x - from.x), -(to.z - from.z));
  o.pitch = 0;
  o.aimBlend = 1;
  o.longGun = freshGun('rifle', w.equipment);
  o.weapon = 4;
  return w;
}

/** Outdoors: the driver out of the car, the officer `dist` metres off with the rifle up. */
function withRifle(seed = 1, dist = 6): World {
  const w = driverReady('comply', 'holding', { seed });
  w.officer.longGun = freshGun('rifle', w.equipment);
  w.officer.weapon = 4;
  const d = w.driver.pos;
  const o = w.officer.pos;
  const k = dist / Math.hypot(o.x - d.x, o.z - d.z);
  w.officer.pos = { x: d.x + (o.x - d.x) * k, y: 0, z: d.z + (o.z - d.z) * k };
  return w;
}
function aimAndFire(w: World): void {
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4 });
  step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: true });
}

describe('rifle', () => {
  test('one accurate round, about three times the pistol', () => {
    const w = withRifle(1, 30);
    w.driver.hp = 1000;
    aimAndFire(w);
    const s = pulls(w)[0]!;
    expect(s.gun).toBe('rifle');
    expect(s.hit?.kind).toBe('driver');
    const zone = s.hit?.kind === 'driver' ? s.hit.zone : 'torso';
    expect(1000 - w.driver.hp).toBeCloseTo(rifleStats(w).damage[zone]);
    expect(rifleStats(w).damage.torso / w.equipment.pistol.damage.torso).toBeGreaterThan(2.5);
    expect(w.officer.longGun!.mag).toBe(19);
  });

  test('a shot through a closed interior door hits the person behind it, with less left', () => {
    // The first bedroom's door sits in the wall at x = 3, from z = 1.2 to 2.1.
    const w = indoors({ x: 4.2, z: 1.65 }, { x: 1.4, z: 1.65 });
    officerFire(w);
    const s = pulls(w)[0]!;
    expect(s.hit).toMatchObject({ kind: 'world', tag: 'door:bed1Door' });
    expect(s.pellets?.[0]?.hit?.kind).toBe('driver');
    const zone =
      s.pellets![0]!.hit!.kind === 'driver' ? (s.pellets![0]!.hit as { zone: 'torso' }).zone : 'torso';
    expect(100 - w.driver.hp).toBeCloseTo(rifleStats(w).damage[zone] * rifleStats(w).pierce.keep);
  });

  test('it goes through an inside wall but not through the outside wall of the house', () => {
    // Bedroom to bathroom: the wall at z = 3.5 has a room on both sides.
    expect(innerWall(house, { x: 1.5, y: 1.3, z: 3.5 }, { x: 0, y: 0, z: -1 })).toBe(true);
    // The front of the house at z = 0 has the yard on one side.
    expect(innerWall(house, { x: 2, y: 1.3, z: 0 }, { x: 0, y: 0, z: -1 })).toBe(false);
    const out = indoors({ x: 2.2, z: -2.5 }, { x: 2.2, z: 1.6 });
    officerFire(out);
    const s = pulls(out)[0]!;
    expect(s.hit).toMatchObject({ kind: 'world', tag: 'wall' });
    expect(s.pellets).toBeUndefined();
    expect(out.driver.hp).toBe(100);
  });

  test('it stops after going through two things, and never goes through the ground', () => {
    const w = withRifle(1, 6);
    const o = w.officer.pos;
    const d = w.driver.pos;
    const k = 1 / Math.hypot(d.x - o.x, d.z - o.z);
    const along = { x: (d.x - o.x) * k, z: (d.z - o.z) * k };
    // Three people in a row behind him.
    for (const back of [1.2, 2.4, 3.6])
      w.walkers.push({
        pos: { x: d.x + along.x * back, y: 0, z: d.z + along.z * back },
        yaw: 0,
        walk: '',
        next: 0,
        speed: 0,
        phase: 0,
      });
    const eye = { x: o.x, y: 1.2, z: o.z };
    const trace = rifleTrace(w, eye, { x: along.x, y: 0, z: along.z });
    expect(trace.map((s) => s.hit.kind)).toEqual(['driver', 'civilian', 'civilian']);
    expect(trace.map((s) => s.scale)).toEqual([1, 0.6, 0.36]);
    const down = rifleTrace(w, eye, { x: along.x * 0.2, y: -1, z: along.z * 0.2 });
    expect(down.length).toBe(1);
    expect(down[0]!.hit).toMatchObject({ kind: 'world', tag: 'ground' });
  });

  test('a bystander standing behind the suspect is hit by the same round, and the review says so', () => {
    const w = withRifle(1, 6);
    const o = w.officer.pos;
    const d = w.driver.pos;
    const k = 1 / Math.hypot(d.x - o.x, d.z - o.z);
    w.walkers.push({
      pos: { x: d.x + (d.x - o.x) * k * 1.5, y: 0, z: d.z + (d.z - o.z) * k * 1.5 },
      yaw: 0,
      walk: '',
      next: 0,
      speed: 0,
      phase: 0,
    });
    aimAndFire(w);
    const s = pulls(w)[0]!;
    expect(s.hit?.kind).toBe('driver');
    expect(s.pellets?.[0]?.hit?.kind).toBe('civilian');
    expect(w.walkers.at(-1)!.down).toBe(true);
    expect(w.events.filter((e) => e.type === 'civilianHit').length).toBe(1);
    run(w, 1, { weapon: 4 });
    expect(computeReview(toRecording(w)).items.some(([t]) => /bystander/i.test(t))).toBe(true);
  });

  test('a magazine change takes its time, moves rounds from the spares, and the trigger is dead meanwhile', () => {
    const w = withRifle(1, 30);
    w.driver.hp = 100_000;
    const lg = w.officer.longGun!;
    lg.mag = 3;
    step(w, { ...emptyInput(w), weapon: 4, reload: true });
    const n = pulls(w).length;
    step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 4, fire: true });
    expect(pulls(w).length).toBe(n);
    run(w, rifleStats(w).reloadReadyAt + 0.1, { weapon: 4 });
    expect(lg.mag).toBe(20);
    // One full magazine gone from the belt, and the three rounds from the old one kept.
    expect(lg.spare).toBe(w.equipment.rifle!.magSize * (w.equipment.rifle!.mags - 2) + 3);
    lg.mag = 0;
    lg.spare = 0;
    step(w, { ...emptyInput(w), weapon: 4, fire: true });
    expect(w.events.some((e) => e.type === 'dryFire')).toBe(true);
  });

  test('solo and co-op agree: the same shot plays out the same, also from a copy of the world', () => {
    const play = (w: World) => {
      aimAndFire(w);
      run(w, 2, { weapon: 4 });
      return stateHash(w);
    };
    const a = withRifle(4, 8);
    const copy = restore(level, incident, snapshot(a));
    const ha = play(a);
    expect(play(withRifle(4, 8))).toBe(ha);
    expect(play(copy)).toBe(ha);
  });
});
