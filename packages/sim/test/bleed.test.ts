import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  AID_BLEED,
  aidSecondsLeft,
  bleedOutSeconds,
  BLEED_OUT_MIN,
  BLEED_PER_WOUND,
  computeReview,
  damageDriver,
  dripSpacing,
  stateHash,
  toRecording,
} from '../src/index';
import { updateBleed } from '../src/bleed';
import { makeWorld, run, runUntil } from './helpers';

type Drip = Extract<SimEvent, { type: 'drip' }>;
const drips = (w: { events: SimEvent[] }) => w.events.filter((e): e is Drip => e.type === 'drip');

/** A standing suspect, shot once in the arm, then walked along a line by hand. */
function woundedWalk(seed: number, metres: number, shots = 1) {
  const w = makeWorld({ seed });
  w.driver.exitAt = 0;
  run(w, 4);
  w.driver.hp = 1000;
  for (let i = 0; i < shots; i++) damageDriver(w, 'arm', { part: 4, dir: { x: 0, y: 0, z: 1 } });
  w.driver.beatAt = 9999;
  const x0 = w.driver.pos.x;
  for (let m = 0; m < metres * 20; m++) {
    w.driver.pos.x = x0 + m * 0.05;
    updateBleed(w);
  }
  return w;
}

describe('the wound record and the blood trail', () => {
  test('a hit is recorded on the part that was hit and starts the bleeding', () => {
    const w = makeWorld({ seed: 3 });
    w.driver.hp = 1000;
    expect(w.driver.bleed).toBe(0);
    damageDriver(w, 'leg', { part: 8, dir: { x: 0, y: 0, z: 1 } });
    expect(w.driver.wounds[8]).toBeGreaterThan(0);
    expect(w.driver.wounds.filter((x) => x > 0)).toHaveLength(1);
    expect(w.driver.bleed).toBeCloseTo(BLEED_PER_WOUND.leg);
    damageDriver(w, 'torso', { part: 1, dir: { x: 0, y: 0, z: 1 } });
    expect(w.driver.bleed).toBeCloseTo(BLEED_PER_WOUND.leg + BLEED_PER_WOUND.torso);
  });

  test('nobody who is not wounded leaves a trail', () => {
    const w = makeWorld({ seed: 3 });
    run(w, 30);
    expect(drips(w)).toEqual([]);
  });

  test('a wounded person on the move drops blood about every metre, closer together when bleeding more', () => {
    const one = drips(woundedWalk(5, 12));
    const gap = dripSpacing(BLEED_PER_WOUND.arm);
    expect(one.length).toBeGreaterThanOrEqual(Math.floor(12 / gap) - 1);
    expect(one.length).toBeLessThanOrEqual(Math.ceil(12 / gap) + 1);
    // The drops follow the path, in order.
    for (let i = 1; i < one.length; i++) expect(one[i]!.pos.x).toBeGreaterThan(one[i - 1]!.pos.x - 0.35);
    const three = drips(woundedWalk(5, 12, 3));
    expect(three.length).toBeGreaterThan(one.length * 1.5);
  });

  test('standing still adds nothing to the trail', () => {
    const w = woundedWalk(5, 3);
    const n = drips(w).length;
    for (let i = 0; i < 300; i++) updateBleed(w);
    expect(drips(w).length).toBe(n);
  });

  test('the same call leaves the same trail (both co-op players and the replay agree)', () => {
    const a = woundedWalk(9, 8, 2);
    const b = woundedWalk(9, 8, 2);
    expect(drips(a)).toEqual(drips(b));
    expect(stateHash(a)).toBe(stateHash(b));
  });

  test('a real runner who is shot in the arm leaves a trail behind him', () => {
    const w = makeWorld({ seed: 4, driverMode: 'flee' });
    w.driver.exitAt = 0;
    run(w, 4);
    w.driver.beatAt = 999;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    run(w, 1.5);
    expect(w.driver.state).toBe('flee');
    w.driver.hp = 1000;
    damageDriver(w, 'arm', { part: 4, dir: { x: 0, y: 0, z: 1 } });
    const from = { ...w.driver.pos };
    run(w, 4);
    const ran = Math.hypot(w.driver.pos.x - from.x, w.driver.pos.z - from.z);
    expect(ran).toBeGreaterThan(5);
    expect(drips(w).length).toBeGreaterThanOrEqual(Math.floor(ran / dripSpacing(w.driver.bleed)) - 1);
  });

  test('first aid slows the bleeding', () => {
    expect(AID_BLEED).toBeLessThan(0.5);
  });
});

describe('the aid clock', () => {
  /** A suspect shot down (alive) with `hits` torso wounds, the officer standing over him. */
  function downed(hits: number, seed = 6) {
    const w = makeWorld({ seed });
    w.driver.exitAt = 0;
    run(w, 4);
    w.driver.beatAt = 9999;
    w.driver.hp = 49 + hits * w.equipment.pistol.damage.torso;
    for (let i = 0; i < hits; i++) damageDriver(w, 'torso', { part: 1, dir: { x: 0, y: 0, z: 1 } });
    // Dec 19: a pistol round does not drop him on the spot; he staggers a moment first.
    expect(runUntil(w, (x) => x.driver.state === 'down', 6)).toBe(true);
    expect(w.driver.hp).toBeGreaterThan(0);
    run(w, 3);
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    return w;
  }
  const bledAt = (w: ReturnType<typeof downed>) => w.events.find((e) => e.type === 'bledOut')?.t;

  test('with no aid a badly wounded suspect dies in about the tuned time, sooner the more he bleeds', () => {
    const one = downed(1);
    const t1 = one.t;
    run(one, bleedOutSeconds(one.driver.bleed) + 5);
    expect(bledAt(one)! - t1).toBeGreaterThan(bleedOutSeconds(BLEED_PER_WOUND.torso) - 8);
    expect(bledAt(one)! - t1).toBeLessThan(bleedOutSeconds(BLEED_PER_WOUND.torso) + 2);
    const three = downed(3);
    const t3 = three.t;
    run(three, 120);
    expect(bledAt(three)! - t3).toBeLessThan(bledAt(one)! - t1);
    // Never less than the floor: there is always time to get there.
    expect(bledAt(three)! - t3).toBeGreaterThan(BLEED_OUT_MIN - 8);
  });

  test('with first aid he does not, and the review says which happened', () => {
    const w = downed(2);
    run(w, 10);
    expect(aidSecondsLeft(w.driver)).toBeGreaterThan(20);
    run(w, 1 / 30, { aid: true });
    expect(w.driver.aided).toBe(true);
    const aid = w.events.find((e) => e.type === 'aid');
    expect(aid && 'left' in aid && aid.left).toBeGreaterThan(20);
    run(w, 200);
    expect(bledAt(w)).toBeUndefined();
    expect(w.driver.hp).toBeGreaterThan(0);
    const saved = computeReview(toRecording(w))
      .items.map((i) => i[0])
      .join(' | ');
    expect(saved).toMatch(/First aid stopped the bleeding with \d+ seconds to spare/);

    const lost = downed(2);
    run(lost, 200);
    const text = computeReview(toRecording(lost))
      .items.map((i) => i[0])
      .join(' | ');
    expect(text).toMatch(/bled out after \d+ seconds on the ground with no first aid/);
  });
});
