import { describe, expect, test } from 'vitest';
import { pose } from '../src/skeleton';
import { seedOf, staggerPose, surge, twitchPose, weave } from '../src/unsteady';
import { damageDriver } from '../src/combat';
import { emptyInput, step } from '../src/index';
import { makeWorld, runUntil } from './helpers';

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
});
