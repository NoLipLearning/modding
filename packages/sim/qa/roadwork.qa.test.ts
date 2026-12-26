import { describe, expect, test } from 'vitest';
import { actorFor } from '@ci/shared';
import {
  STREET_LINES,
  STRETCHES,
  WORK_LINES,
  closeStreet,
  createShift,
  emptyInput,
  matchingSites,
  shiftWorld,
  spikePoints,
  startPursuit,
  stateHash,
  stepShift,
  streetSlot,
  type Shift,
} from '../src/index';
import { inWorks, needsWorks, rollRoadwork } from '../src/roadwork';
import { CATALOG } from '../test/content';

/** Eric, Dec 25: a closed street. Now and then a stretch is dug up; the town goes round it. */
const hood = CATALOG.levels.neighborhood!;
const seedOf = (id: string | undefined): number => {
  for (let s = 1; s < 500; s++) if (rollRoadwork(hood, s)?.id === id) return s;
  throw new Error(`no shift closes ${id}`);
};
const patrol = (seed: number, more: object = {}): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day', ...more });
  s.nextCallAt = s.nextOnViewAt = s.nextSightAt = 1e9;
  return s;
};
const run = (s: Shift, seconds: number, press: object = {}): void => {
  for (let i = 0; i < seconds * 30; i++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_o, k) => ({ ...emptyInput(w, k), ...(k ? {} : press) })),
    );
  }
};
/** At the wheel, `far` metres off along the road, pointing at the hole. */
const driveAt = (s: Shift, far: number, speed: number, across = 0) => {
  const w = s.patrol;
  const r = w.roadwork!;
  const car = w.cars.find((c) => !c.ai)!;
  const [sn, cs] = [Math.sin(r.yaw), Math.cos(r.yaw)];
  car.pos = { x: r.x - sn * far + cs * across, y: 0, z: r.z - cs * far - sn * across };
  car.yaw = r.yaw;
  car.speed = speed;
  car.seats = [0, -1];
  w.officers[0]!.seated = true;
  return car;
};
const GAS = { move: { x: 0, z: 1 } };
const BACK = { move: { x: 0, z: -1 } };

describe('a closed street', () => {
  test('about one shift in three has one, each street gets its turn, and never on a first shift', () => {
    const n: Record<string, number> = {};
    for (let i = 1; i <= 300; i++) {
      const id = rollRoadwork(hood, i)?.id ?? 'none';
      n[id] = (n[id] ?? 0) + 1;
    }
    expect(n.none).toBeGreaterThan(170);
    expect(n.none).toBeLessThan(230);
    for (const s of STRETCHES) expect(n[s.id], s.id).toBeGreaterThan(8);
    const seed = seedOf('cedar');
    expect(patrol(seed).patrol.roadwork?.id).toBe('cedar');
    expect(patrol(seed, { firstShift: true }).patrol.roadwork).toBeUndefined();
    expect(patrol(seed, { pursuitRun: true }).patrol.roadwork).toBeUndefined();
  });

  test('no call happens there, and there is always a way round and a chase to be had', () => {
    for (const s of STRETCHES) {
      for (const site of hood.sites ?? [])
        for (const p of Object.values(site.points ?? {}))
          expect(inWorks(s, p as { x: number; z: number }, 3), `${s.id} ${site.id}`).toBe(false);
      for (const t of ['day', 'night'] as const) {
        const open = hood.routes!.filter(
          (r) => (!r.when || r.when.includes(t)) && !needsWorks(s, r.points, true),
        );
        expect(open.length, `${s.id} ${t}`).toBeGreaterThanOrEqual(3);
      }
      expect(spikePoints(hood).filter((p) => !needsWorks(s, p.path)).length).toBeGreaterThanOrEqual(3);
    }
    expect(CATALOG.incidents.some((i) => matchingSites(hood, i).length)).toBe(true);
  });

  test('traffic goes round it', () => {
    for (const s of STRETCHES) {
      const shift = patrol(seedOf(s.id));
      const cars = shift.patrol.cars.filter((c) => c.ai);
      expect(cars.length, s.id).toBeGreaterThanOrEqual(6);
      for (let t = 0; t < 50; t++) {
        run(shift, 1);
        for (const c of cars) expect(inWorks(s, c.pos, 0.5), `${s.id} ${c.id}`).toBe(false);
      }
      expect(shift.patrol.roadwork!.bits.every((b) => !b.tip)).toBe(true);
      // The men are where they were, and have done nothing.
      for (const w of shift.patrol.walkers.filter((x) => x.job !== undefined)) {
        expect(w.down).toBeFalsy();
        expect(inWorks(s, w.pos)).toBe(true);
      }
    }
  });

  test('a chase never comes through it', () => {
    for (const s of STRETCHES)
      for (const point of spikePoints(hood).filter((p) => !needsWorks(s, p.path))) {
        const shift = patrol(3);
        const w = shift.patrol;
        w.roadwork = closeStreet(s);
        startPursuit(w, { point: point.id, seed: 5, countdown: 20 });
        let ran = 0;
        for (let i = 0; i < 90 * 30 && w.pursuit!.phase !== 'over'; i++) {
          run(shift, 1 / 30);
          for (const c of w.cars.filter((x) => x.rail !== undefined)) {
            ran++;
            expect(inWorks(s, c.pos), `${s.id} ${point.id} ${c.id}`).toBe(false);
          }
        }
        expect(ran, point.id).toBeGreaterThan(0);
      }
  });
});

describe('driving into it', () => {
  test('the barriers fly, the car goes in nose first, and backs out again', () => {
    for (const s of STRETCHES) {
      const shift = patrol(seedOf(s.id));
      const car = driveAt(shift, 22, 15);
      run(shift, 2.5, GAS);
      const r = shift.patrol.roadwork!;
      expect(r.bits.filter((b) => b.tip).length, s.id).toBeGreaterThan(0);
      expect(car.pit?.end, s.id).toBe(1);
      expect(car.speed).toBe(0);
      const x = { ...car.pos };
      run(shift, 1, GAS);
      expect(Math.hypot(car.pos.x - x.x, car.pos.z - x.z)).toBeLessThan(0.01);
      run(shift, 2.6, BACK);
      expect(car.pit, s.id).toBeUndefined();
      expect(Math.hypot(car.pos.x - r.x, car.pos.z - r.z)).toBeGreaterThan(4);
      expect(shift.patrol.officers[0]!.alive).toBe(true);
    }
  });

  test('thirty times over: it always comes out, and nothing piles up', () => {
    const shift = patrol(seedOf('alder'));
    const start = shift.patrol.roadwork!.bits.length;
    for (let k = 0; k < 30; k++) {
      const car = driveAt(shift, k % 2 ? 14 : 20, k % 3 ? 14 : 6, (k % 5) * 0.4 - 0.8);
      run(shift, 3, GAS);
      expect(car.pit, `go ${k}`).toBeDefined();
      run(shift, 2, BACK);
      expect(car.pit, `go ${k}`).toBeUndefined();
    }
    expect(shift.patrol.roadwork!.bits.length).toBeLessThanOrEqual(start);
    for (const b of shift.patrol.roadwork!.bits) expect(Number.isFinite(b.x + b.z + b.yaw)).toBe(true);
  });

  test('there is room past the hole for somebody who is looking', () => {
    for (const s of STRETCHES) {
      const shift = patrol(seedOf(s.id));
      shift.patrol.walkers = [];
      const car = driveAt(shift, 20, 9, s.half - 0.6);
      run(shift, 4, GAS);
      expect(car.pit, s.id).toBeUndefined();
      expect(inWorks(s, car.pos), s.id).toBe(false);
    }
  });

  test('nobody on foot ends up in the hole or in a barrier', () => {
    const shift = patrol(seedOf('alder'));
    const w = shift.patrol;
    const r = w.roadwork!;
    const o = w.officers[0]!;
    o.seated = false;
    for (const c of w.cars) c.seats = [-1, -1];
    o.pos = { x: r.x - 7, y: 0, z: r.z + 0.3 };
    // Walking at the hole from beside it.
    o.yaw = -Math.PI / 2;
    for (let i = 0; i < 150; i++) {
      run(shift, 1 / 30, { yaw: o.yaw, ...GAS });
      expect(Math.hypot(o.pos.x - r.x, o.pos.z - r.z)).toBeGreaterThan(2.2);
    }
  });

  test('the men say something about it, once, and tell you how to get out', () => {
    const shift = patrol(seedOf('alder'));
    driveAt(shift, 20, 14);
    run(shift, 12, GAS);
    const said = shift.radio.filter((l) => l.who === 'local').map((l) => l.text);
    expect(said).toContain(WORK_LINES.stoner!.pit);
    expect(said).toContain(WORK_LINES.gymGuy!.stuck);
    expect(new Set(said).size).toBe(said.length);
  });

  test('two players see the same thing', () => {
    const [a, b] = [0, 1].map(() => {
      const s = patrol(seedOf('mill'), { names: ['A', 'B'] });
      driveAt(s, 20, 13, 0.4);
      run(s, 4, GAS);
      run(s, 2, BACK);
      return stateHash(s.patrol);
    });
    expect(a).toBe(b);
  });

  test('what you did to it is still so on the next call, and after it', () => {
    const shift = patrol(seedOf('alder'), {
      incidents: CATALOG.incidents.filter((i) => i.id === 'hedge-feud'),
    });
    driveAt(shift, 20, 13);
    run(shift, 3, GAS);
    run(shift, 2, BACK);
    const bits = shift.patrol.roadwork!.bits;
    expect(bits.some((x) => x.tip)).toBe(true);
    shift.nextCallAt = shift.t;
    run(shift, 1);
    run(shift, 0.1, { acceptCall: true });
    const c = shift.calls.at(-1);
    if (!c) throw new Error('no call came');
    const car = shift.patrol.cars.find((x) => !x.ai)!;
    c.state = 'enRoute';
    car.pos = { ...c.at };
    car.speed = 0;
    shift.patrol.officers[0]!.pos = { ...c.at };
    run(shift, 3);
    expect(shift.call?.roadwork?.bits.filter((x) => x.tip).length).toBe(bits.filter((x) => x.tip).length);
  });
});

test('their lines are short, their own, and in a voice there is', () => {
  const all = Object.entries(WORK_LINES).flatMap(([who, l]) =>
    Object.values(l).map((t) => [who, t] as const),
  );
  const street = new Set(Object.values(STREET_LINES).flatMap((c) => Object.values(c).flat()));
  for (const [, t] of all) {
    expect(t.split(' ').length, t).toBeLessThanOrEqual(12);
    expect(street.has(t)).toBe(false);
  }
  for (const job of [0, 1, 2])
    expect(Object.keys(WORK_LINES).map((w) => 'w-' + w)).toContain(actorFor(streetSlot(12, job)));
});
