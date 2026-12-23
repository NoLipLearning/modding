import { dist2d, type Vec3 } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import {
  BOO_LINES,
  createWorld,
  emptyInput,
  FOOD_LINES,
  stateHash,
  step,
  type Walker,
  type World,
} from '../src';
import { newCar } from '../src/vehicle';
import { canPet } from '../src/k9';
import { updateBolt } from '../src/k9Bolt';
import { canSendDog } from '../src/k9Chase';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** Sergeant Biscuit smells food, and runs from gunfire (Eric's K9 plan). */
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;
const boos = (w: World) => w.events.filter((e) => e.type === 'speak' && BOO_LINES.includes(e.text));

/** Steps the call, checking every tick that he runs on his own feet. */
function run(w: World, secs: number, until: () => boolean = () => false): boolean {
  for (let i = 0; i < secs * 30 && !until(); i++) {
    const was = { ...w.k9!.dog.pos };
    step(w, emptyInput(w));
    expect(dist2d(was, w.k9!.dog.pos)).toBeLessThan(0.4);
  }
  return until();
}
function stop(seed: number, mode: 'comply' | 'flee' = 'comply'): World {
  const w = createWorld(CATALOG.levels['route9']!, callOf('traffic-stop'), {
    seed,
    driverMode: mode,
    twists: 'none',
    k9: true,
  });
  step(w, emptyInput(w));
  return w;
}
/** Any other call, with the dog already there and waiting beside the officer. */
function elsewhere(id: string): World {
  const inc = callOf(id);
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', twists: 'none' });
  step(w, emptyInput(w));
  const at = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z };
  w.k9 = {
    phase: 'result',
    at: 0,
    since: 0,
    dog: { pos: { ...at }, yaw: 0, mode: 'sit' },
    handler: { pos: { ...at }, yaw: 0 },
    path: [],
    home: { ...at },
    hit: false,
    heard: w.events.length,
  };
  return w;
}
/** A round fired from `from`, past `to` and on into nothing. */
function shot(w: World, from: Vec3, to: Vec3, by: 'officer' | 'driver' = 'officer'): void {
  const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
  const n = Math.hypot(d.x, d.y, d.z);
  w.events.push({
    t: w.t,
    type: 'shot',
    by,
    weapon: 'pistol',
    from,
    dir: { x: d.x / n, y: d.y / n, z: d.z / n },
    justified: true,
    reason: '',
    state: w.driver.state,
    hit: null,
  });
}
const past = (w: World, aside: number): Vec3 => ({
  x: w.k9!.dog.pos.x + aside,
  y: 0.45,
  z: w.k9!.dog.pos.z,
});
const eye = (w: World): Vec3 => ({ x: w.k9!.dog.pos.x, y: 1.6, z: w.k9!.dog.pos.z - 6 });

describe('food in the car', () => {
  test('about one clear sniff in four is food: he stands and drools, and it is never an alert', () => {
    let clear = 0;
    let food = 0;
    for (let seed = 1; seed <= 90; seed++) {
      const w = stop(seed);
      expect(run(w, 60, () => w.k9!.phase === 'result')).toBe(true);
      const drools = w.k9!.dog.mode === 'drool';
      const owned = w.events.filter((e) => e.type === 'radio' && FOOD_LINES.includes(e.text)).length;
      if (w.k9!.hit) {
        expect(drools).toBe(false);
        expect(did(w, 'alert')).toBe(1);
        expect(w.k9!.dog.mode).toBe('sit');
        continue;
      }
      clear++;
      expect(did(w, 'alert')).toBe(0);
      expect(did(w, 'clear')).toBe(1);
      expect(drools ? run(w, 10, () => said(w)) : owned === 0, `seed ${seed}`).toBe(true);
      if (drools) food++;
    }
    expect(food / clear).toBeGreaterThan(0.12);
    expect(food / clear).toBeLessThan(0.4);
  });
  const said = (w: World) => w.events.some((e) => e.type === 'radio' && FOOD_LINES.includes(e.text));
});

describe('gunfire', () => {
  test('he bolts, hides by the police car until it is quiet, and then goes on with his visit', () => {
    for (const at of ['approach', 'sniff', 'result', 'leaving'] as const) {
      const w = stop(4);
      expect(
        run(w, 90, () => w.k9!.phase === at),
        at,
      ).toBe(true);
      const from = eye(w);
      shot(w, from, past(w, 5));
      expect(run(w, 12, () => !!w.k9!.bolt?.there)).toBe(true);
      expect(w.k9!.dog.mode).toBe('low');
      const car = w.level.points.patrolCar!;
      expect(dist2d(w.k9!.dog.pos, { x: car.x, y: 0, z: car.z }), at).toBeLessThan(4);
      const lay = { ...w.k9!.dog.pos };
      // More shots keep him there.
      run(w, 6);
      shot(w, from, past(w, 5));
      run(w, 9.5);
      expect(w.k9!.bolt, at).toBeDefined();
      expect(w.k9!.dog.pos).toEqual(lay);
      expect(canPet(w) || canSendDog(w)).toBe(false);
      expect(run(w, 2, () => !w.k9!.bolt)).toBe(true);
      // An unfinished sniff still gets its answer, once, and he goes home.
      expect(run(w, 120, () => w.k9!.phase === 'gone')).toBe(true);
      expect(did(w, 'alert') + did(w, 'clear')).toBe(1);
      expect(boos(w)).toHaveLength(0);
    }
  });

  test('without a police car he runs back to where he started', () => {
    const w = elsewhere('case-mailbox-bandit');
    const home = { ...w.k9!.home };
    w.k9!.dog.pos = { x: home.x - 6, y: 0, z: home.z };
    shot(w, eye(w), past(w, 5), 'driver');
    expect(run(w, 10, () => !!w.k9!.bolt?.there)).toBe(true);
    expect(dist2d(w.k9!.dog.pos, home)).toBeLessThan(0.8);
  });

  test('he runs round the police car, not through it, and hides beside it', () => {
    const w = elsewhere('case-mailbox-bandit');
    const car = newCar('unit', w.officer.pos, 0.4);
    w.cars.push(car);
    const at = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z };
    // Parked by the officer, and shots from every side.
    car.pos = { x: at.x + 4, y: 0, z: at.z };
    for (let turn = 0; turn < 8; turn++) {
      const a = (turn * Math.PI) / 4;
      w.k9 = {
        phase: 'result',
        at: 0,
        since: w.t,
        dog: { pos: { ...at }, yaw: 0, mode: 'sit' },
        handler: { pos: { ...at }, yaw: 0 },
        path: [],
        home: { ...at },
        hit: false,
        heard: w.events.length,
      };
      const from = { x: at.x + Math.sin(a) * 9, y: 1.6, z: at.z + Math.cos(a) * 9 };
      shot(w, from, { x: at.x + 20, y: 9, z: at.z + 20 }, 'driver');
      const sat = () => !!w.k9!.bolt?.there;
      for (let i = 0; i < 300 && !sat(); i++) {
        const was = { ...w.k9!.dog.pos };
        step(w, emptyInput(w));
        const p = w.k9!.dog.pos;
        expect(dist2d(was, p)).toBeLessThan(0.4);
        const [dx, dz] = [p.x - car.pos.x, p.z - car.pos.z];
        const side = Math.abs(dx * Math.cos(car.yaw) - dz * Math.sin(car.yaw));
        const ahead = Math.abs(dx * Math.sin(car.yaw) + dz * Math.cos(car.yaw));
        expect(side < 0.9 && ahead < 2.3, `turn ${turn}`).toBe(false);
      }
      expect(sat(), `turn ${turn}`).toBe(true);
      expect(dist2d(w.k9.dog.pos, car.pos), `turn ${turn}`).toBeLessThan(4);
    }
  });

  test('a shot far away, or a taser, does not move him', () => {
    const w = elsewhere('case-mailbox-bandit');
    const p = w.k9!.dog.pos;
    shot(w, { x: p.x + 45, y: 1.6, z: p.z }, { x: p.x + 60, y: 1.6, z: p.z });
    w.events.push({ t: w.t, type: 'taser', hit: false, a: { ...p }, b: { ...p } });
    step(w, emptyInput(w));
    expect(w.k9!.bolt).toBeUndefined();
  });

  test('a real trigger pull is heard, whoever is acting', () => {
    const w = elsewhere('case-mailbox-bandit');
    w.officer.weapon = 1;
    for (let i = 0; i < 30 && !w.k9!.bolt; i++) step(w, { ...emptyInput(w), aim: true, fire: i % 2 === 0 });
    expect(w.events.some((e) => e.type === 'shot')).toBe(true);
    expect(w.k9!.bolt).toBeDefined();
  });

  test('the man he was holding stays as he is, and every other job is dropped', () => {
    const w = stop(5, 'flee');
    run(w, 60, () => w.k9!.phase === 'result');
    const d = w.driver;
    d.pos = { x: w.officer.pos.x, y: 0, z: w.officer.pos.z + 6 };
    d.state = 'flee';
    d.fledOnce = true;
    d.t = 0;
    expect(run(w, 20, () => did(w, 'grab') > 0)).toBe(true);
    run(w, 1);
    shot(w, eye(w), past(w, 5));
    step(w, emptyInput(w));
    expect(w.k9!.chase).toBeUndefined();
    expect(d.state).toBe('prone');
    expect(d.pantsDown).toBe(true);

    const c = elsewhere('traffic-stop');
    const o = c.officer.pos;
    c.driver.mood = { fear: 0, anger: 0, panic: 0, deception: 0 };
    c.groundGun = { visible: true, pos: { x: o.x + 1, y: 0.01, z: o.z + 5 }, ry: 0, item: 'gun' };
    expect(run(c, 30, () => c.k9!.find?.leg === 'nose')).toBe(true);
    shot(c, eye(c), past(c, 5));
    step(c, emptyInput(c));
    expect(c.k9!.find?.item).toBeUndefined();
    // Quiet again: he goes back and finds it after all.
    expect(run(c, 60, () => did(c, 'alert') > 0)).toBe(true);

    const s = elsewhere('traffic-stop');
    s.driver.state = 'standing';
    s.driver.pos = { x: s.officer.pos.x + 1, y: 0, z: s.officer.pos.z + 3 };
    s.driver.mood = { fear: 80, anger: 0, panic: 80, deception: 0 };
    expect(run(s, 5, () => !!s.k9!.calm)).toBe(true);
    shot(s, eye(s), past(s, 5));
    step(s, emptyInput(s));
    expect(s.k9!.calm).toBeUndefined();
  });

  test('still in the car when it starts: he waits for quiet', () => {
    const w = createWorld(CATALOG.levels['route9']!, callOf('traffic-stop'), {
      seed: 4,
      driverMode: 'comply',
      twists: 'none',
      k9: true,
    });
    step(w, emptyInput(w));
    shot(w, eye(w), past(w, 5));
    run(w, 9);
    expect(w.k9!.phase).toBe('waiting');
    expect(run(w, 5, () => w.k9!.phase === 'approach')).toBe(true);
  });
});

describe('a round that nearly got the dog', () => {
  /** A bystander a few metres off, in plain sight. */
  const watched = () => {
    const w = elsewhere('case-mailbox-bandit');
    const c = w.civilians[0]!;
    c.pos = { x: w.k9!.dog.pos.x - 3, y: 0, z: w.k9!.dog.pos.z };
    return w;
  };
  test('people boo and film it, once a call, and the score does not care', () => {
    const w = watched();
    shot(w, eye(w), past(w, 0.6));
    run(w, 9);
    expect(boos(w)).toHaveLength(1);
    expect(w.civilians.some((c) => c.phoneOut && c.state === 'film')).toBe(true);
    shot(w, eye(w), past(w, 0.2));
    run(w, 9);
    expect(boos(w)).toHaveLength(1);
    expect(did(w, 'alert')).toBe(0);
    expect(w.events.some((e) => e.type === 'civilianHit')).toBe(false);
  });

  test('passers-by say nothing: they turn round and film it', () => {
    const w = watched();
    w.civilians = [];
    const p = w.k9!.dog.pos;
    const by = (m: number): Walker =>
      ({ pos: { x: p.x - m, y: 0, z: p.z }, yaw: 0, phase: 0, down: false }) as unknown as Walker;
    w.walkers = [by(3), by(10), by(12)];
    shot(w, eye(w), past(w, 0.3));
    const { events } = w;
    const n = events.length;
    w.t += 2;
    expect(updateBolt(w)).toBe(true);
    step(w, emptyInput(w));
    w.t += 2;
    updateBolt(w);
    expect(w.walkers.map((x) => x.react?.mode === 'film')).toEqual([false, true, true]);
    expect(events.slice(n).some((e) => e.type === 'speak' && e.who === 'civilian')).toBe(false);
  });

  test('not for a wide one, and not when it was the suspect who fired', () => {
    for (const [aside, by] of [
      [1.6, 'officer'],
      [0.2, 'driver'],
    ] as const) {
      const w = watched();
      shot(w, eye(w), past(w, aside), by);
      run(w, 9);
      expect(w.k9!.bolt).toBeDefined();
      expect(boos(w)).toHaveLength(0);
    }
  });

  test('the same seed plays the same twice, and the dog never rolls the dice of the call', () => {
    const play = () => {
      const w = watched();
      shot(w, eye(w), past(w, 0.3));
      run(w, 25);
      return w;
    };
    const [a, b] = [play(), play()];
    expect(a.k9).toEqual(b.k9);
    expect(stateHash(a)).toBe(stateHash(b));
    // With him there or without him, the call rolls the same numbers.
    const dice = (dog: boolean) => {
      const w = stop(4);
      run(w, 60, () => w.k9!.phase === 'result');
      const from = eye(w);
      const to = past(w, 0.3);
      if (!dog) w.k9 = null;
      shot(w, from, to);
      for (let i = 0; i < 90; i++) step(w, emptyInput(w));
      return w.rng.next();
    };
    expect(dice(true)).toBe(dice(false));
  });
});
