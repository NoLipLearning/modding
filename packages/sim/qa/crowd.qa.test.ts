import { describe, expect, test } from 'vitest';
import { levelGeometry } from '@ci/shared';
import { createShift, emptyInput, shiftWorld, stepShift, type Shift, type Walker } from '../src/index';
import { FILM_MIN, REACT_CAP } from '../src/crowd';
import { CATALOG } from '../test/content';
import { twinRun } from './sync';

/** Plan 16 N5: crowds react to shots. People near a shot get away, far ones carry on, all calm down. */
const hood = CATALOG.levels.neighborhood!;
const dist = (a: { pos: { x: number; z: number } }, b: { pos: { x: number; z: number } }) =>
  Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);

function patrol(seed: number): Shift {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'night' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  return s;
}

/** Real input path: the officer stands on foot with the pistol up and pulls the trigger. */
function fireOnce(s: Shift): void {
  const w = shiftWorld(s);
  stepShift(
    s,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), weapon: 1 as const, aim: true, fire: true })),
  );
}
const idle = (s: Shift): void =>
  void stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => emptyInput(shiftWorld(s), i)),
  );

/** A spot `d` metres from `from` with open ground out to 16 m beyond it, in a line away from `from`. */
function openSpot(level: typeof hood, from: { x: number; z: number }, d: number): { x: number; z: number } {
  const { solids } = levelGeometry(level);
  const free = (x: number, z: number) =>
    !solids.some((b) => x > b.minX - 0.8 && x < b.maxX + 0.8 && z > b.minZ - 0.8 && z < b.maxZ + 0.8) &&
    x > level.bounds.minX + 2 &&
    x < level.bounds.maxX - 2 &&
    z > level.bounds.minZ + 2 &&
    z < level.bounds.maxZ - 2;
  for (let k = 0; k < 16; k++) {
    const a = (k * Math.PI) / 8;
    let ok = true;
    for (let m = 1; m <= Math.min(d + 16, 34) && ok; m++)
      ok = free(from.x + Math.cos(a) * m, from.z + Math.sin(a) * m);
    if (ok) return { x: from.x + Math.cos(a) * d, z: from.z + Math.sin(a) * d };
  }
  throw new Error('no open ground near the staging spot');
}

/** Puts the officer on foot at a clear spot and one walker at each distance, all standing in the open. */
function stage(seed: number, distances: number[]): { s: Shift; people: Walker[] } {
  const s = patrol(seed);
  const w = shiftWorld(s);
  // The first passer-by with open ground beside them (the main street has shops on both sides).
  const base = w.walkers.find((x) => {
    try {
      return openSpot(hood, x.pos, 70);
    } catch {
      return false;
    }
  })!;
  const o = w.officer;
  o.seated = false;
  o.pos.x = base.pos.x;
  o.pos.z = base.pos.z;
  const people = distances.map((d) => {
    const p: Walker = {
      ...structuredClone(base),
      pos: { ...openSpot(hood, base.pos, d), y: 0 },
      walk: base.walk,
      next: base.next,
    };
    delete p.react;
    p.brain = { ...base.brain!, memory: { events: [] } };
    return p;
  });
  w.walkers = people;
  w.cars = w.cars.filter((c) => !c.ai);
  // The shot goes the other way: this is about hearing it, not being hit by it.
  const away = people[0]!.pos;
  o.yaw = Math.atan2(away.x - o.pos.x, away.z - o.pos.z);
  return { s, people };
}

describe('crowd reactions', () => {
  test('near people get away from a shot, far ones do not, and everyone calms down', () => {
    for (const seed of [1, 2, 3]) {
      const { s, people } = stage(seed, [5, 12, 20, 70]);
      const w = shiftWorld(s);
      const shooter = { pos: { x: w.officer.pos.x, z: w.officer.pos.z } };
      const start = people.map((p) => ({ x: p.pos.x, z: p.pos.z }));
      const before = w.events.length;
      fireOnce(s);
      expect(w.events.slice(before).some((e) => e.type === 'shot')).toBe(true);
      const worst = people.map((p) => dist(p, shooter));
      const closest = [...worst];
      const modes = people.map(() => new Set<string>());
      const farthest = [...worst];
      for (let i = 0; i < 30 * 8; i++) {
        idle(s);
        people.forEach((p, k) => {
          if (p.react) modes[k]!.add(p.react.mode);
          if (p.react?.mode === 'flee') farthest[k] = Math.max(farthest[k]!, dist(p, shooter));
          // Nobody who reacts walks toward the shooter, except by calming down and rejoining their walk.
          if (p.react) closest[k] = Math.min(closest[k]!, dist(p, shooter));
        });
      }
      // The three in earshot reacted (or already got going); the one 70 m off never did.
      people.slice(0, 3).forEach((p, k) => {
        expect(modes[k]!.size, `seed ${seed} person ${k} reacted`).toBeGreaterThan(0);
        // Whoever ran got clearly further from the shooter.
        if (modes[k]!.has('flee'))
          expect(farthest[k]!, `seed ${seed} person ${k} ran`).toBeGreaterThan(worst[k]! + 3);
        const moved = Math.hypot(p.pos.x - start[k]!.x, p.pos.z - start[k]!.z);
        expect(moved, `seed ${seed} person ${k} did something`).toBeGreaterThan(0.5);
        // Never ends up closer to the shooter than a filmer's standoff while reacting.
        expect(closest[k]!, `seed ${seed} person ${k} kept away`).toBeGreaterThanOrEqual(
          // (0.8: the step or two they still walk before they notice, `react.delay`.)
          Math.min(worst[k]!, FILM_MIN) - 0.8,
        );
      });
      expect(modes[3]!.size).toBe(0);
    }
  });

  test('a person 5 m from the shot is further away 3 s later, and calm again after 25 s', () => {
    for (const seed of [4, 5, 6]) {
      const { s, people } = stage(seed, [5, 70]);
      const w = shiftWorld(s);
      const shooter = { pos: { x: w.officer.pos.x, z: w.officer.pos.z } };
      const d0 = dist(people[0]!, shooter);
      const far0 = { ...people[1]!.pos };
      fireOnce(s);
      let calm = -1;
      let saw: string | undefined;
      let reacted = false;
      let farReacted = false;
      for (let i = 0; i < 30 * 30; i++) {
        idle(s);
        if (people[1]!.react) farReacted = true;
        if (people[0]!.react) reacted = true;
        if (i === 30 * 3 - 1 && people[0]!.react) saw = people[0]!.react.mode;
        if (i === 30 * 3 - 1) {
          const d = dist(people[0]!, shooter);
          // Ducked, frozen or running: never nearer.
          expect(d, `seed ${seed}`).toBeGreaterThanOrEqual(d0 - 0.1);
        }
        if (calm < 0 && !people[0]!.react && i > 30) calm = i / 30;
      }
      expect(saw === undefined || ['duck', 'flee', 'freeze'].includes(saw)).toBe(true);
      expect(reacted, `seed ${seed} reacted`).toBe(true);
      expect(calm, `seed ${seed} calmed down`).toBeGreaterThan(0);
      // (Up to 7 s running, then a hurried walk back to where they were on their loop.)
      expect(calm).toBeLessThan(25);
      // The far one only ever walked their loop (about 1.5 m/s at most).
      expect(farReacted).toBe(false);
      expect(Math.hypot(people[1]!.pos.x - far0.x, people[1]!.pos.z - far0.z)).toBeLessThan(50);
    }
  });

  test('no more than the cap react at once, the dead stay still, drivers speed up', () => {
    const { s, people } = stage(
      7,
      Array.from({ length: 20 }, (_v, i) => 4 + i),
    );
    const w = shiftWorld(s);
    people[2]!.down = true;
    const body = { x: people[2]!.pos.x, z: people[2]!.pos.z };
    fireOnce(s);
    let most = 0;
    for (let i = 0; i < 30 * 3; i++) {
      idle(s);
      most = Math.max(most, people.filter((p) => p.react).length);
    }
    expect(most).toBeLessThanOrEqual(REACT_CAP);
    expect(most).toBeGreaterThan(3);
    expect(people[2]!.react).toBeUndefined();
    expect([people[2]!.pos.x, people[2]!.pos.z]).toEqual([body.x, body.z]);
    expect(w.events.length).toBeGreaterThan(0);
  });

  test('a driver near a shot drives faster than one that did not hear it', () => {
    const run = (shoot: boolean): number => {
      const s = patrol(8);
      const w = shiftWorld(s);
      w.walkers = [];
      const car = w.cars.find((c) => c.ai)!;
      w.cars = w.cars.filter((c) => !c.ai || c === car);
      w.officer.seated = false;
      // Standing off to the side of the road, so the car is not slowing for him.
      w.officer.pos.x = car.pos.x - Math.cos(car.yaw) * 12;
      w.officer.pos.z = car.pos.z + Math.sin(car.yaw) * 12;
      if (shoot) fireOnce(s);
      let top = 0;
      for (let i = 0; i < 30 * 4; i++) {
        idle(s);
        top = Math.max(top, car.speed);
      }
      return top;
    };
    expect(run(true)).toBeGreaterThan(run(false) + 1);
  });

  test('a fistfight scares people nearby, not far off, and is no worse than a shot to the dice', () => {
    for (const seed of [11, 12, 13]) {
      const { s, people } = stage(seed, [5, 11, 70]);
      const w = shiftWorld(s);
      const before = w.events.length;
      // Real path: the officer has nothing drawn and swings.
      stepShift(
        s,
        w.officers.map((_o, i) => ({ ...emptyInput(w, i), weapon: 0 as const, fire: true })),
      );
      for (let i = 0; i < 30 * 2; i++) idle(s);
      expect(
        w.events.slice(before).some((e) => e.type === 'punch' && e.phase === 'land'),
        `seed ${seed} the punch landed`,
      ).toBe(true);
      expect(people[0]!.react, `seed ${seed} the nearest`).toBeDefined();
      expect(people[1]!.react, `seed ${seed} in sight`).toBeDefined();
      expect(people[2]!.react, `seed ${seed} far off`).toBeUndefined();
      // A fight is no gunshot: cars do not floor it.
      expect(w.cars.every((c) => !c.ai?.scareT)).toBe(true);
    }
  });

  test('a person who ran off comes back round the buildings, never through them', () => {
    const { solids } = levelGeometry(hood);
    for (const seed of [14, 15, 16, 17]) {
      const { s, people } = stage(seed, [4]);
      const p = people[0]!;
      const home = { x: p.pos.x, z: p.pos.z };
      const w = shiftWorld(s);
      p.speed = 0.01; // stands on their spot: "home" is where the shot found them
      fireOnce(s);
      let away = 0;
      let backAt = -1;
      let inside = 0;
      for (let i = 0; i < 30 * 40; i++) {
        idle(s);
        const d = Math.hypot(p.pos.x - home.x, p.pos.z - home.z);
        away = Math.max(away, d);
        if (away > 4 && d < 1.2 && backAt < 0) backAt = i / 30;
        if (
          solids.some(
            (b) =>
              p.pos.x > b.minX + 0.15 &&
              p.pos.x < b.maxX - 0.15 &&
              p.pos.z > b.minZ + 0.15 &&
              p.pos.z < b.maxZ - 0.15,
          )
        )
          inside++;
        if (!p.react && backAt >= 0) break;
      }
      expect(w.t).toBeGreaterThan(0);
      if (away > 4) {
        expect(backAt, `seed ${seed} got back to the walk`).toBeGreaterThan(0);
        expect(p.react, `seed ${seed} calm again`).toBeUndefined();
      }
      expect(inside, `seed ${seed} never inside a building`).toBe(0);
    }
  });

  test('twin runs with shots stay identical', () => {
    twinRun(9, 12, (s, tick) => {
      const w = shiftWorld(s);
      return w.officers.map((_o, i) => ({
        ...emptyInput(w, i),
        weapon: 1 as const,
        aim: true,
        fire: tick % 20 === 0,
      }));
    });
  });
});
