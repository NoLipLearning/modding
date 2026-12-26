import { describe, expect, test } from 'vitest';
import {
  createShift,
  emptyInput,
  kerbsides,
  shiftWorld,
  stateHash,
  stepShift,
  type Shift,
} from '../src/index';
import { MESS, moveMess, slippery } from '../src/mess';
import { carBlocked } from '../src/vehicle';
import { CATALOG } from '../test/content';

/** One mess sets off the next (Eric, Dec 25): a hydrant, water, a skid, fruit; or the other way round. */
const hood = CATALOG.levels.neighborhood!;
const stands = kerbsides(hood).filter((k) => k.kind === 'stand');
const mate = (s: { x: number; z: number }) =>
  kerbsides(hood)
    .filter((k) => k.kind === 'hydrant')
    .sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0]!;

function patrol(seed: number): Shift {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day' });
  s.nextCallAt = 1e9;
  s.nextOnViewAt = 1e9;
  return s;
}
const step = (s: Shift, move = 0) =>
  void stepShift(
    s,
    shiftWorld(s).officers.map((_o, i) => ({
      ...emptyInput(shiftWorld(s), i),
      move: { x: 0, z: i ? 0 : move },
    })),
  );
/** Our car hits it: put down a little way off and driven straight at it. */
function ram(s: Shift, at: { x: number; z: number; yaw: number }): void {
  const w = s.patrol;
  const car = w.cars.find((c) => !c.ai)!;
  car.pos = { x: at.x + Math.sin(at.yaw) * 7, y: 0, z: at.z + Math.cos(at.yaw) * 7 };
  car.yaw = at.yaw + Math.PI;
  car.speed = 6;
  car.seats[0] = 0;
  w.officers[0]!.seated = true;
  for (let i = 0; i < 60 && !w.mess; i++) step(s, 1);
  expect(w.mess?.ours).toBe(true);
  // Off home, out of everybody's way.
  car.pos = { x: 20, y: 0, z: -24 };
  car.speed = 0;
}
const what = (s: Shift) => (s.patrol.mess?.knocked ?? []).map((k) => k.kind);

describe('one mess sets off the next', () => {
  test('there are two places for it, with the hydrant and the stand on opposite sides of the road', () => {
    expect(stands.length).toBe(2);
    for (const st of stands) {
      const h = mate(st);
      expect(Math.hypot(h.x - st.x, h.z - st.z)).toBeLessThan(20);
      expect(Math.cos(h.yaw - st.yaw)).toBeLessThan(-0.99);
      // Nor does a call put anybody there.
      for (const site of hood.sites ?? [])
        for (const [k, p] of Object.entries(site.points ?? {}))
          expect(Math.hypot(p.x - st.x, p.z - st.z), `${site.id} ${k}`).toBeGreaterThan(1.8);
      // Nothing that was there before stands in the stand.
      for (const p of hood.props)
        if (p.pos !== undefined && !(p.pos.x === st.x && p.pos.z === st.z))
          expect(Math.hypot(p.pos.x - st.x, p.pos.z - st.z), JSON.stringify(p.params)).toBeGreaterThan(1.2);
    }
  });

  /** The next car along, on its way past: which route, which leg, and where on it. */
  const NEXT = [
    { stand: 0, first: 'hydrant', route: 'loop-west', next: 3, x: -3, z: 6, yaw: 0 },
    { stand: 0, first: 'stand', route: 'loop-north', next: 3, x: 3, z: 57, yaw: Math.PI },
    { stand: 1, first: 'hydrant', route: 'loop-north', next: 1, x: -58, z: 2, yaw: 0 },
    { stand: 1, first: 'stand', route: 'loop-west', next: 1, x: -54, z: 53, yaw: Math.PI },
  ] as const;
  for (const n of NEXT)
    test(`place ${n.stand}, starting with the ${n.first}: the next car slides into the other, and drives on`, () => {
      const st = stands[n.stand]!;
      let chains = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const s = patrol(seed);
        const w = s.patrol;
        const next = w.cars.find((c) => c.ai)!;
        // (Out of the way until there is something to slide on.)
        next.pos = { x: 200, y: 0, z: 200 };
        w.cars = w.cars.filter((c) => !c.ai);
        ram(s, n.first === 'hydrant' ? mate(st) : st);
        for (let i = 0; i < 30 * 8; i++) step(s);
        next.pos = { x: n.x, y: 0, z: n.z };
        next.yaw = n.yaw;
        next.speed = 7;
        next.ai = { route: n.route, next: n.next, mode: 'drive', violator: false, behindT: 0 };
        w.cars.push(next);
        let over: { x: number; z: number } | undefined;
        let went = 0;
        for (let i = 0; i < 30 * 28; i++) {
          step(s);
          if (next.slide) {
            expect(carBlocked(w, next), `seed ${seed}: slid into something solid`).toBe(false);
            over = { ...next.pos };
          } else if (over) went = Math.max(went, Math.hypot(next.pos.x - over.x, next.pos.z - over.z));
        }
        if (what(s).length === 2) chains++;
        if (over) expect(went, `seed ${seed}: still there`).toBeGreaterThan(10);
        expect(w.officers.every((o) => o.alive)).toBe(true);
      }
      expect(chains).toBeGreaterThanOrEqual(5);
    }, 40_000);

  test('it is over after a while: water off, road dry, and no more than a few cars ever slide', () => {
    const s = patrol(4);
    const w = s.patrol;
    ram(s, mate(stands[0]!));
    for (let i = 0; i < 30 * 160; i++) step(s);
    expect(w.mess!.slid.length).toBeGreaterThan(0);
    expect(w.mess!.slid.length).toBeLessThanOrEqual(MESS.slides);
    for (let x = -6; x <= 6; x++) for (let z = 15; z < 45; z++) expect(slippery(w, { x, z })).toBe(false);
  });

  test('some shifts a driver who is not looking starts it, where you can see it', () => {
    let begun = 0;
    let not = 0;
    // Eight shifts at most, and no more once both are seen: some that start it, and one that does not.
    for (let seed = 1; seed <= 8 && (begun < 2 || !not); seed++) {
      const s = patrol(seed);
      const w = s.patrol;
      // Stood on the pavement across from it.
      for (const o of w.officers) o.pos = { x: 9.6, y: 0, z: 36 };
      for (let i = 0; i < 30 * 240 && !w.mess?.knocked.length; i++) step(s);
      if (w.mess?.knocked.length) begun++;
      else not++;
      expect(w.mess?.ours).toBeUndefined();
    }
    expect(begun).toBeGreaterThanOrEqual(2);
    expect(not).toBeGreaterThanOrEqual(1);
  }, 40_000);

  test('our own car loses its grip on it, and gets it back', () => {
    const drive = (wet: boolean) => {
      const s = patrol(5);
      const w = s.patrol;
      w.cars = w.cars.filter((c) => !c.ai);
      if (wet) {
        ram(s, mate(stands[0]!));
        for (let i = 0; i < 30 * 9; i++) step(s);
      }
      const car = w.cars[0]!;
      car.seats[0] = 0;
      w.officers[0]!.seated = true;
      car.pos = { x: 0, y: 0, z: 38 };
      car.yaw = Math.PI;
      car.speed = 12;
      let most = 0;
      for (let i = 0; i < 45; i++) {
        stepShift(s, [{ ...emptyInput(w, 0), move: { x: i < 20 ? 0.5 : 0, z: 0.3 } }]);
        most = Math.max(most, Math.abs(car.drift ?? 0));
      }
      for (let i = 0; i < 60; i++) step(s);
      return { most, left: car.drift };
    };
    expect(drive(false).most).toBe(0);
    const wet = drive(true);
    expect(wet.most).toBeGreaterThan(0.12);
    expect(wet.left).toBeUndefined();
  });

  test('the same every time, and the mess is there on the call after it', () => {
    const run = () => {
      const s = patrol(3);
      ram(s, mate(stands[0]!));
      for (let i = 0; i < 30 * 40; i++) step(s);
      return s;
    };
    const [a, b] = [run(), run()];
    expect(stateHash(a.patrol)).toBe(stateHash(b.patrol));
    expect(a.patrol.frames.at(-1)!.mess?.length).toBe(a.patrol.mess!.knocked.length);
    // The next call is in the same town.
    const was = a.patrol.mess!.knocked[0]!;
    const age = a.patrol.t - was.at;
    const call = { ...b.patrol, mess: undefined, t: 3 } as typeof b.patrol;
    moveMess(b.patrol, call);
    expect(3 - call.mess!.knocked[0]!.at).toBeCloseTo(age);
  });

  test('nobody walks through a stand', () => {
    const s = patrol(2);
    const w = s.patrol;
    const st = stands[0]!;
    w.officers[0]!.pos = { x: st.x + 2, y: 0, z: st.z };
    w.officers[0]!.yaw = Math.PI / 2;
    for (let i = 0; i < 90; i++)
      stepShift(s, [{ ...emptyInput(w, 0), yaw: Math.PI / 2, move: { x: 0, z: 1 } }]);
    expect(w.officers[0]!.pos.x).toBeGreaterThan(st.x + 0.4);
  });
});
