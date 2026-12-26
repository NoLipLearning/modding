import { describe, expect, test } from 'vitest';
import {
  addShiftOfficer,
  emptyInput,
  stepShift,
  offStreet,
  restoreShift,
  shiftSnapshot,
  shiftWorld,
  stationAt,
  stopHint,
  type Walker,
} from '../src/index';
import { CATALOG } from '../test/content';
import { cuff, faceTo, freeWalkers, hood, roam, run, step, stop, tap, tase } from './roam';

describe('free roam: stop and cuff anyone', () => {
  test('stopped, let go, thirty different people', () => {
    let ran = 0;
    let n = 0;
    for (const seed of [1, 2]) {
      const s = roam(seed);
      run(s, 1);
      for (const w of freeWalkers(s).slice(0, 15)) {
        if (w.down || w.stop) continue;
        faceTo(s, w);
        tap(s);
        const got = (w as Walker).stop;
        expect(got, `seed ${seed}`).toBeDefined();
        n++;
        if (got?.phase === 'ran') {
          ran++;
          stop(s, w);
        }
        expect((w as Walker).stop?.phase).toBe('held');
        faceTo(s, w);
        tap(s);
        expect(w.stop).toBeUndefined();
      }
    }
    expect(n).toBeGreaterThan(24);
    // Some run. Most don't.
    expect(ran).toBeGreaterThan(1);
    expect(ran).toBeLessThan(n / 2);
  });

  test('a runner who is not caught gets away, and gives up running', () => {
    const s = roam(4);
    run(s, 1);
    for (const w of freeWalkers(s)) {
      faceTo(s, w);
      tap(s);
      if (w.stop?.phase !== 'ran') continue;
      const from = { ...w.pos };
      run(s, 5);
      if (!w.down) expect(Math.hypot(w.pos.x - from.x, w.pos.z - from.z)).toBeGreaterThan(6);
      run(s, 25);
      expect(w.stop).toBeUndefined();
      return;
    }
    throw new Error('nobody ran');
  });

  test('cuffed, walked to the car, driven to the station, and back on the street later', () => {
    const s = roam(5);
    run(s, 1);
    const pw = shiftWorld(s);
    const o = pw.officers[0]!;
    const car = pw.cars.find((c) => c.police && !c.ai)!;
    // Well away from the station, where they would be dropped off at once.
    car.pos.x = stationAt(s).x + 60;
    // Three in a row: two fit in the back.
    const three = freeWalkers(s).slice(0, 3);
    for (const [i, w] of three.entries()) {
      stop(s, w);
      cuff(s, w);
      expect(w.stop?.phase, `person ${i}`).toBe('cuffed');
      // Beside the car, the way they would be after following you there.
      w.pos.x = car.pos.x + 2.2;
      w.pos.z = car.pos.z;
      o.pos.x = car.pos.x + 3.6;
      o.pos.z = car.pos.z;
      o.yaw = Math.PI / 2;
      run(s, 0.3);
      expect(stopHint(pw)).toContain(i < 2 ? 'in the back' : 'follow you');
      tap(s);
      expect(w.stop?.phase, `person ${i}`).toBe(i < 2 ? 'riding' : 'cuffed');
    }
    // They ride along with the car.
    const home = stationAt(s);
    car.pos.x = home.x + 60;
    car.pos.z = home.z;
    run(s, 0.2);
    for (const w of three.slice(0, 2)) {
      expect(offStreet(w)).toBe(true);
      expect(Math.hypot(w.pos.x - car.pos.x, w.pos.z - car.pos.z)).toBeLessThan(2);
    }
    car.pos.x = home.x;
    o.pos.x = home.x + 3;
    o.pos.z = home.z;
    run(s, 3);
    expect(three.slice(0, 2).map((w) => w.stop?.phase)).toEqual(['booked', 'booked']);
    expect(pw.booked).toBe(2);
    run(s, 95);
    for (const w of three.slice(0, 2)) expect(w.stop).toBeUndefined();
  });

  test('two officers on the same pair of cuffs, and a runner the taser stopped', () => {
    const s = roam(6);
    addShiftOfficer(s, 'Partner');
    run(s, 1);
    const w = freeWalkers(s)[0]!;
    stop(s, w);
    faceTo(s, w);
    const pw = shiftWorld(s);
    const [a, b] = pw.officers;
    b!.seated = false;
    Object.assign(b!.pos, { x: a!.pos.x + 0.3, z: a!.pos.z });
    b!.yaw = 0;
    for (let i = 0; i < 110; i++)
      stepShift(s, [
        { ...emptyInput(pw, 0), interact: i < 52 },
        { ...emptyInput(pw, 1), interact: i > 15 && i < 100 },
      ]);
    expect(w.stop?.phase).toBe('cuffed');
    const r = freeWalkers(s).find((x) => !x.stop)!;
    r.stop = { phase: 'ran', by: 0, since: s.t, mood: 'hands', from: { ...r.pos } };
    expect(tase(s, r)).toBe(true);
    cuff(s, r);
    expect(r.stop?.phase).toBe('cuffed');
  });

  test('somebody in cuffs keeps up with you', () => {
    const s = roam(6);
    run(s, 1);
    const w = freeWalkers(s)[0]!;
    stop(s, w);
    cuff(s, w);
    const o = shiftWorld(s).officers[0]!;
    o.pos.x = w.pos.x;
    o.pos.z = w.pos.z + 6;
    run(s, 6);
    expect(Math.hypot(w.pos.x - o.pos.x, w.pos.z - o.pos.z)).toBeLessThan(2.5);
    faceTo(s, w);
    run(s, 1.8, { interact: true });
    expect(w.stop).toBeUndefined();
  });

  test('it works on the people at work and the ones a taser put down', () => {
    // A night with men at work on the road (not every one has them).
    let seed = 7;
    let s = roam(seed);
    while (!shiftWorld(s).walkers.some((w) => w.job !== undefined)) s = roam(++seed);
    run(s, 1);
    const pw = shiftWorld(s);
    const done: string[] = [];
    for (const w of pw.walkers.filter(
      (x) => (x.post && !x.post.id.startsWith('inmate')) || x.job !== undefined,
    )) {
      faceTo(s, w, 0.6);
      tap(s);
      if (!w.stop) continue;
      cuff(s, w);
      expect(w.stop?.phase, w.post?.id ?? 'worker').toBe('cuffed');
      done.push(w.post?.id ?? 'worker');
    }
    expect(done.length).toBeGreaterThan(3);
    expect(done).toContain('worker');
    let tased = 0;
    for (const w of freeWalkers(s).slice(0, 6)) {
      if (!tase(s, w)) continue;
      faceTo(s, w, 1);
      run(s, 1.8, { interact: true });
      step(s);
      expect(w.stop?.phase).toBe('cuffed');
      run(s, 14);
      expect(!!w.down).toBe(false);
      expect(w.stop?.phase).toBe('cuffed');
      tased++;
    }
    expect(tased).toBeGreaterThan(2);
  });
});

describe('free roam: co-op', () => {
  test('a copy rebuilt from a snapshot in the middle of an arrest stays the same', () => {
    const s = roam(8);
    run(s, 1);
    const w = freeWalkers(s)[0]!;
    stop(s, w);
    cuff(s, w);
    const copy = restoreShift(hood, CATALOG.incidents, JSON.parse(JSON.stringify(shiftSnapshot(s))) as never);
    for (let i = 0; i < 300; i++) {
      const extra = { move: { x: 0, z: i < 90 ? 1 : 0 }, interact: i > 200 && i < 260 };
      step(s, extra);
      step(copy, extra);
    }
    expect(JSON.stringify(shiftWorld(copy).walkers)).toBe(JSON.stringify(shiftWorld(s).walkers));
  });

  test('the street starts its lines over without two lists becoming one', () => {
    const s = roam(8);
    run(s, 1);
    s.street = { last: -99, said: Array.from({ length: 61 }, (_x, i) => `line ${i}`), met: [], heard: {} };
    run(s, 0.1);
    expect(s.street.said.length).toBeLessThan(5);
    expect(s.street.said).not.toBe(s.street.met);
  });
});
