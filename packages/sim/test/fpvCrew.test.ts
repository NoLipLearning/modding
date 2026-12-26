import { describe, expect, it } from 'vitest';
import {
  emptyInput,
  fpvOf,
  removeOfficer,
  setOfficerAway,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { fpvFrame } from '../src/fpv';
import { crewCall, droneOf, pilotBot } from './fpvPilots';

const tick = (w: World, how: (k: number) => PlayerInput = (k) => emptyInput(w, k)) =>
  stepAll(
    w,
    w.officers.map((_, k) => how(k)),
  );
const toFly = (w: World) => {
  while (w.fpv!.phase !== 'fly') tick(w);
};
/** Seconds of flying until it is over. */
const chase = (seed: number, n: number, nets: boolean): number => {
  const w = crewCall(seed, n);
  toFly(w);
  const from = w.t;
  while (w.fpv!.phase === 'fly') tick(w, (k) => pilotBot(w, k, nets));
  return w.t - from;
};

describe('the drone call with more than one officer', () => {
  it('gives everybody their own drone, and their keys fly that one and not their legs', () => {
    const w = crewCall(1, 4);
    const stood = w.officers.map((o) => ({ ...o.pos }));
    toFly(w);
    expect(w.fpv!.wing).toHaveLength(3);
    const from = [0, 1, 2, 3].map((k) => ({ ...droneOf(w, k).pos }));
    // Officer 3 climbs, officer 4 sinks, the others hang still.
    for (let i = 0; i < 20; i++)
      tick(w, (k) => ({ ...emptyInput(w, k), yaw: w.fpv!.yaw, jump: k === 2, aim: k === 3 }));
    const up = [0, 1, 2, 3].map((k) => droneOf(w, k).pos.y - from[k]!.y);
    expect(up[2]!).toBeGreaterThan(0.7);
    expect(up[3]!).toBeLessThan(-0.7);
    expect(Math.abs(up[1]!)).toBeLessThan(0.3);
    w.officers.forEach((o, k) => expect(Math.hypot(o.pos.x - stood[k]!.x, o.pos.z - stood[k]!.z)).toBe(0));
    // Each sees out of their own, and all of them the same chase.
    const frame = fpvFrame(w)!;
    [0, 1, 2, 3].forEach((k) => expect(fpvOf(frame, k)!.pos.y).toBeCloseTo(droneOf(w, k).pos.y, 2));
    expect(fpvOf(frame, 3)!.bags).toEqual(frame.bags);
  });

  it('is not over in a second: nobody starts with a net then, alone you still have one', () => {
    for (const [n, nets] of [
      [1, 1],
      [2, 0],
      [4, 0],
    ] as const) {
      const w = crewCall(2, n);
      toFly(w);
      for (let k = 0; k < n; k++) expect(droneOf(w, k).ammo, `${n} officers`).toBe(nets);
    }
  });

  it('gets harder with more of them: fuller bags, and it takes longer though more are after them', () => {
    const full = [1, 2, 3, 4].map((n) => {
      const w = crewCall(3, n);
      toFly(w);
      return w.fpv!.full;
    });
    expect(full).toEqual([8, 12, 16, 20]);
    const mean = (n: number) => [1, 2, 3, 4].reduce((sum, seed) => sum + chase(seed, n, false), 0) / 4;
    const [one, two, four] = [mean(1), mean(2), mean(4)];
    expect(two).toBeGreaterThan(one * 1.2);
    expect(four).toBeGreaterThan(two);
  });

  it('they run apart for a while when there is more than one drone, never from one', () => {
    for (const n of [1, 3]) {
      const w = crewCall(4, n);
      toFly(w);
      let far = 0;
      for (let i = 0; i < 30 * 30 && w.fpv!.phase === 'fly'; i++) {
        tick(w);
        if (w.fpv!.apart) far = Math.max(far, Math.hypot(w.driver.pos.x - w.extras[0]!.pos.x, w.driver.pos.z - w.extras[0]!.pos.z)); // prettier-ignore
      }
      if (n === 1) expect(far).toBe(0);
      else expect(far).toBeGreaterThan(10);
    }
  });

  it('two drones that meet head on are both gone, and one that brushes another flies on', () => {
    for (const [speed, dead] of [
      [8, true],
      [2, false],
    ] as const) {
      const w = crewCall(5, 2);
      toFly(w);
      const [a, b] = [w.fpv!, w.fpv!.wing[0]!];
      Object.assign(a, { pos: { x: 0, y: 9, z: -20 }, vel: { x: speed, y: 0, z: 0 } });
      Object.assign(b, { pos: { x: 0.7, y: 9, z: -20 }, vel: { x: -speed, y: 0, z: 0 } });
      for (let i = 0; i < 6; i++) tick(w);
      const hit = w.events.filter((e) => e.type === 'fpvBump' && e.by === 'drone');
      expect(hit).toHaveLength(1);
      expect([!!w.fpv!.spareAt, !!w.fpv!.wing[0]!.spareAt], `at ${speed} m/s`).toEqual([dead, dead]);
      expect(w.fpv!.lost).toBe(dead ? 2 : 0);
    }
  });

  it('goes on without somebody who drops out or leaves, the host too', () => {
    const w = crewCall(6, 3);
    toFly(w);
    setOfficerAway(w, 0, true);
    for (let i = 0; i < 90; i++) tick(w, (k) => pilotBot(w, k));
    const frame = fpvFrame(w)!;
    expect([frame.off, frame.wing![0]!.off]).toEqual([true, undefined]);
    const last = { ...w.fpv!.wing[1]!.pos };
    removeOfficer(w, 1);
    expect(w.fpv!.wing).toHaveLength(1);
    expect(w.fpv!.wing[0]!.pos).toEqual(last);
    while (w.fpv!.phase !== 'done' && w.t < 220) tick(w, (k) => pilotBot(w, k, true));
    expect(w.fpv!.phase).toBe('done');
    expect([w.driver.state, w.extras[0]!.state]).toEqual(['hands_up', 'hands_up']);
  });

  it('answers what she said about splitting up, not something else', () => {
    for (const seed of [3, 4, 5]) {
      const w = crewCall(seed, 2);
      toFly(w);
      const { driver, extra1 } = w.incident.fpv!.split;
      const told: string[] = [];
      for (let i = 0; i < 30 * 20; i++) tick(w);
      for (const e of w.events) if (e.type === 'speak' && e.who !== 'officer') told.push(e.text);
      const at = driver.findIndex((t) => told.includes(t));
      expect(at).toBeGreaterThanOrEqual(0);
      expect(extra1.filter((t) => told.includes(t))).toEqual([extra1[at]]);
    }
  });
});
