import { describe, expect, test } from 'vitest';
import { pose } from '../src/skeleton';
import { seedOf, staggerPose, surge, twitchPose, weave } from '../src/unsteady';
import { damageDriver } from '../src/combat';
import { createWorld, emptyInput, runAct, step } from '../src/index';
import { CATALOG } from './content';
import { makeWorld, runUntil } from './helpers';
import type { World } from '../src/index';

/** Thirty people, twenty seconds each: long enough for every tic to come round many times. */
const PEOPLE = Array.from({ length: 30 }, (_, i) => seedOf(`person-${i}`));
const TICKS = Array.from({ length: 600 }, (_, i) => i / 30);
const STAND = pose({});
const posed = (f: (out: number[]) => void) => {
  const out = STAND.slice();
  f(out);
  return out;
};

describe('people who are barely on their feet', () => {
  test('the same person at the same time is always the same, and two people differ', () => {
    const one = (seed: number, t: number) =>
      posed((o) => (staggerPose(o, seed, t, 1), twitchPose(o, seed, t, 1)));
    for (const seed of PEOPLE) expect(one(seed, 7.3)).toEqual(one(seed, 7.3));
    expect(one(PEOPLE[0]!, 7.3)).not.toEqual(one(PEOPLE[1]!, 7.3));
  });

  test('nothing bends too far or jumps, and nothing at all happens at 0', () => {
    for (const seed of PEOPLE) {
      expect(posed((o) => twitchPose(o, seed, 3, 0))).toEqual(STAND);
      let last: number[] | null = null;
      for (const t of TICKS) {
        const p = posed((o) => (staggerPose(o, seed, t, 1), twitchPose(o, seed, t, 1)));
        expect(p.every(Number.isFinite)).toBe(true);
        expect(Math.max(...p.map(Math.abs))).toBeLessThan(2.6);
        if (last) expect(Math.max(...p.map((v, i) => Math.abs(v - last![i]!)))).toBeLessThan(1.6);
        last = p;
      }
    }
  });

  test('everyone twitches: often when it is bad, seldom when it is mild', () => {
    /** How much of the time some part of them is in the middle of a jerk. */
    const jerks = (seed: number, amt: number) => {
      let n = 0;
      for (const t of TICKS) {
        const p = posed((o) => twitchPose(o, seed, t, amt));
        if (p.some((v, i) => Math.abs(v - STAND[i]!) > 0.25)) n++;
      }
      return n / TICKS.length;
    };
    const mean = (amt: number) => PEOPLE.reduce((n, s) => n + jerks(s, amt), 0) / PEOPLE.length;
    for (const s of PEOPLE) expect(jerks(s, 1)).toBeGreaterThan(0.25);
    expect(mean(1)).toBeGreaterThan(mean(0.3) * 2.5);
  });

  test('they get there about as soon as anybody, and about straight', () => {
    for (const seed of PEOPLE) {
      const paces = TICKS.map((t) => surge(seed, t, 1));
      expect(Math.min(...paces)).toBeGreaterThan(0.1);
      expect(paces.reduce((a, b) => a + b) / paces.length).toBeGreaterThan(0.75);
      expect(paces.reduce((a, b) => a + b) / paces.length).toBeLessThan(1.35);
      const off = TICKS.map((t) => weave(seed, t, 1)).reduce((a, b) => a + b) / TICKS.length;
      expect(Math.abs(off)).toBeLessThan(0.3);
    }
  });
});

describe('in an ordinary call', () => {
  /** Running from you, thirty times over: with a bullet in the leg, or without. */
  test('a suspect who runs with a bullet in the leg staggers; one who is fine does not', () => {
    let lurching = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const hurt = seed % 3 > 0;
      const w = makeWorld({ driverMode: 'flee', seed });
      w.officer.hp = 1e6;
      w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
      w.driver.exitAt = 0;
      expect(runUntil(w, (x) => x.driver.state === 'standing', 6)).toBe(true);
      w.driver.hp = 1e4;
      if (hurt) damageDriver(w, 'leg', { part: 10, dir: { x: 0, y: 0, z: 1 } });
      w.driver.ragdoll = null;
      delete w.driver.fight;
      w.driver.flinch = 0;
      w.driver.state = 'flee';
      w.driver.t = 0;
      for (let i = 0; i < 60; i++) {
        step(w, emptyInput(w));
        expect(w.driver.pose.every(Number.isFinite)).toBe(true);
        // Some of them go down with it.
        if (w.driver.state !== 'flee' || !w.driver.stride) continue;
        if (hurt) lurching++;
        expect((w.driver.stride.loose ?? 0) > 0, `seed ${seed}`).toBe(hurt);
      }
    }
    expect(lurching).toBeGreaterThan(200);
  });

  /** The suspect sent over to the officer by a scene, whatever state he is in. */
  const sent = (over: Partial<World['driver']>, act: object, shot = true) => {
    const w = makeWorld({ driverMode: 'flee', seed: 1 });
    w.officer.hp = 1e6;
    w.officer.pos = { x: -2.6, y: 0, z: 14 };
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 6)).toBe(true);
    w.driver.hp = 1e4;
    if (shot) damageDriver(w, 'leg', { part: 10, dir: { x: 0, y: 0, z: 1 } });
    w.driver.ragdoll = null;
    delete w.driver.fight;
    w.driver.flinch = 0;
    Object.assign(w.driver, over);
    runAct(w, { who: 'driver', do: 'walk', to: 'officer', ...act } as never);
    return w;
  };
  /** Every tick of the next `n` in which he is on the move. */
  const walk = (w: World, over: Partial<World['driver']>, n: number, each: () => void) => {
    let going = 0;
    for (let i = 0; i < n; i++) {
      step(w, emptyInput(w));
      Object.assign(w.driver, over);
      if (!w.driver.stride) continue;
      going++;
      each();
    }
    expect(going).toBeGreaterThan(n / 3);
  };

  test('a bad leg never pulls hands out of cuffs, off a knife or down from a surrender', () => {
    for (const over of [
      { state: 'cuffed' },
      { state: 'standing', knifeOut: true },
      { state: 'standing', gunOut: true },
    ] as Partial<World['driver']>[]) {
      const w = sent(over, {});
      walk(w, over, 60, () => expect(w.driver.stride!.loose, JSON.stringify(over)).toBeUndefined());
    }
    // Not even when the scene asks for it: the cuffs win.
    const cuffed = { state: 'cuffed' } as const;
    const w = sent(cuffed, { stagger: 1 });
    walk(w, cuffed, 60, () => expect(w.driver.stride!.loose).toBeUndefined());
  });

  test('a mild twitch leaves the arms swinging as they walk', () => {
    const w = sent({}, { twitch: 0.3 }, false);
    walk(w, {}, 60, () => expect(w.driver.stride!.held).toBeUndefined());
  });

  test('the arms never snap in and out of a stagger, however slowly they go', () => {
    const w = sent({}, { pace: 0.65, stagger: 0.8 }, false);
    let last = w.driver.pose.slice();
    let most = 0;
    let starts = 0;
    let going = false;
    for (let i = 0; i < 300; i++) {
      step(w, emptyInput(w));
      const p = w.driver.pose;
      // Once he is there and settled he is his own man again (and runs for it).
      if (!w.driver.stage?.walk && !w.driver.sway) break;
      for (const k of [6, 7, 9, 10]) most = Math.max(most, Math.abs(p[k]! - last[k]!));
      if (!!w.driver.stride !== going) starts++;
      going = !!w.driver.stride;
      last = p.slice();
    }
    expect(starts).toBeGreaterThan(0);
    expect(most).toBeLessThan(0.45);
  });
});

describe('the ordinary calls with somebody who cannot keep still', () => {
  /** The furthest any joint moves in one tick, in the first eight seconds with nobody near him. */
  const jolt = (id: string, still: boolean) => {
    const incident = CATALOG.incidents.find((i) => i.id === id)!;
    const w = createWorld(CATALOG.levels[incident.level]!, incident, { seed: 2, driverMode: 'comply' });
    let far = 0;
    let last: number[] | null = null;
    for (let i = 0; i < 240; i++) {
      step(w, emptyInput(w));
      if (still && w.driver.stage) w.driver.stage.twitch = 0;
      const p = w.driver.pose.slice();
      expect(p.every(Number.isFinite)).toBe(true);
      if (last && i > 60) far = Math.max(far, ...p.map((v, k) => Math.abs(v - last![k]!)));
      last = p;
    }
    return { far, twitch: w.driver.stage?.twitch };
  };
  test.each(['grill-incident', 'gamer-welfare', 'gas-station-armed'])(
    '%s: he twitches from the start',
    (id) => {
      const on = jolt(id, false);
      expect(on.twitch).toBeGreaterThan(0.2);
      expect(on.far).toBeGreaterThan(jolt(id, true).far * 1.5);
    },
  );
});
