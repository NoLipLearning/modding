import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import {
  aidSecondsLeft,
  emptyInput,
  eyeOf,
  freshGun,
  recordFrame,
  restore,
  snapshot,
  stateHash,
  step,
  type JointName,
  type World,
} from '../src/index';
import { partLost } from '../src/limbs';
import { driverSkeleton, raycast } from '../src/raycast';
import { driverReady, run } from './helpers';

// Trunk and long guns plan, step L8: a close shotgun blast takes off a hand, a forearm or a lower leg.
type Off = Extract<SimEvent, { type: 'limbOff' }>;
const offs = (w: World) => w.events.filter((e): e is Off => e.type === 'limbOff');

/** A suspect with his hands up, the officer `dist` metres off with a long gun up. */
function close(seed: number, dist: number, gun: 'shotgun' | 'rifle' = 'shotgun'): World {
  const w = driverReady('comply', 'holding', { seed });
  w.driver.state = 'hands_up';
  w.driver.phoneOut = false;
  run(w, 1);
  w.officer.longGun = freshGun(gun, w.equipment);
  w.officer.weapon = 4;
  const d = w.driver.pos;
  const o = w.officer.pos;
  const k = dist / Math.hypot(o.x - d.x, o.z - d.z);
  w.officer.pos = { x: d.x + (o.x - d.x) * k, y: 0, z: d.z + (o.z - d.z) * k };
  return w;
}
/** Aims at a point between two joints (`k` of the way from `a` to `b`) and pulls the trigger. */
function fireAt(w: World, a: JointName, b: JointName, k = 0.5, dy = 0): void {
  const aim = () => {
    const s = driverSkeleton(w);
    const e = eyeOf(w.officer);
    const p = {
      x: s[a].p.x + (s[b].p.x - s[a].p.x) * k,
      y: s[a].p.y + (s[b].p.y - s[a].p.y) * k + dy,
      z: s[a].p.z + (s[b].p.z - s[a].p.z) * k,
    };
    const dx = p.x - e.x;
    const dz = p.z - e.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.y - e.y, Math.hypot(dx, dz)) };
  };
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aim(), aim: true, weapon: 4 });
  step(w, { ...emptyInput(w), ...aim(), aim: true, weapon: 4, fire: true });
}

describe('limbs', () => {
  test('a shotgun at 2 metres on the forearm takes the arm off at the elbow, most pulls', () => {
    let took = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = close(seed, 2);
      fireAt(w, 'elbowR', 'handR', 0.35);
      const o = offs(w);
      if (!o.length) continue;
      took++;
      expect(o.length).toBe(1);
      expect(['armR', 'handR']).toContain(o[0]!.limb);
      expect(w.driver.lost?.map((l) => l.limb)).toEqual([o[0]!.limb]);
      // He drops, bleeding as hard as anyone can.
      expect(w.driver.state).toBe('down');
      expect(w.driver.bleed).toBe(4);
    }
    expect(took).toBeGreaterThanOrEqual(7);
  });

  test('a pattern at the wrist takes only the hand', () => {
    const limbs = new Set<string>();
    for (let seed = 1; seed <= 10; seed++) {
      const w = close(seed, 1.5);
      fireAt(w, 'elbowR', 'handR', 0.95);
      for (const o of offs(w)) limbs.add(o.limb);
    }
    expect(limbs.has('handR')).toBe(true);
  });

  test('a lower leg comes off at the knee and he cannot stand on it', () => {
    let took = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const w = close(seed, 2);
      fireAt(w, 'kneeL', 'kneeL', 0, -0.2);
      const o = offs(w);
      if (!o.length) continue;
      took++;
      expect(o[0]!.limb.startsWith('leg')).toBe(true);
      expect(w.driver.state).toBe('down');
      expect(w.driver.legHits).toBeGreaterThanOrEqual(2);
    }
    expect(took).toBeGreaterThanOrEqual(5);
  });

  test('past 4 metres, and with any other gun, nothing comes off', () => {
    for (let seed = 1; seed <= 6; seed++) {
      const far = close(seed, 6);
      fireAt(far, 'elbowR', 'handR', 0.35);
      expect(offs(far).length).toBe(0);
      const rifle = close(seed, 2, 'rifle');
      fireAt(rifle, 'elbowR', 'handR', 0.35);
      expect(offs(rifle).length).toBe(0);
      expect(rifle.driver.lost).toBeUndefined();
    }
  });

  test('the limb is gone for everyone: in the frame, in a snapshot, and to the next round', () => {
    const w = close(1, 2);
    fireAt(w, 'elbowR', 'handR', 0.35);
    const lost = w.driver.lost!;
    expect(lost.length).toBe(1);
    recordFrame(w);
    expect(w.frames.at(-1)!.driver.lost).toEqual(lost);
    // A late joiner gets the same body.
    const copy = restore(w.level, w.incident, snapshot(w));
    expect(copy.driver.lost).toEqual(lost);
    expect(stateHash(copy)).toBe(stateHash(w));
    for (let i = 0; i < 60; i++) {
      step(w, emptyInput(w));
      step(copy, emptyInput(copy));
    }
    expect(stateHash(copy)).toBe(stateHash(w));
    // A forearm that is gone stops nothing.
    if (lost[0]!.limb === 'armR') {
      expect(partLost(w.driver, 6)).toBe(true);
      const s = driverSkeleton(w);
      const mid = {
        x: (s.elbowR.p.x + s.handR.p.x) / 2,
        y: (s.elbowR.p.y + s.handR.p.y) / 2,
        z: (s.elbowR.p.z + s.handR.p.z) / 2,
      };
      const hit = raycast(w, { x: mid.x, y: mid.y + 1, z: mid.z }, { x: 0, y: -1, z: 0 }, 0.99);
      expect(hit?.kind === 'driver' && hit.part === 6).toBe(false);
    }
  });

  test('aid and the ambulance still work on someone missing a limb', () => {
    let seen = 0;
    for (let seed = 1; seed <= 10 && seen < 2; seed++) {
      const w = close(seed, 2);
      fireAt(w, 'elbowR', 'handR', 0.35);
      if (!w.driver.lost || w.driver.hp <= 0) continue;
      seen++;
      run(w, 3);
      expect(aidSecondsLeft(w.driver)).toBeGreaterThan(10);
      // Put the shotgun away (aid takes two hands), walk up and help.
      delete w.officer.longGun;
      w.officer.weapon = 1;
      w.officer.pos = { x: w.driver.pos.x + 0.6, y: 0, z: w.driver.pos.z };
      run(w, 1 / 30, { aid: true });
      expect(w.driver.aided).toBe(true);
      run(w, 120);
      expect(w.driver.hp).toBeGreaterThan(0);
      expect(w.events.some((e) => e.type === 'bledOut')).toBe(false);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
