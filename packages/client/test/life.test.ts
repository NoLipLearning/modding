import { BODY_SCALE, POSES, RIG } from '@ci/sim';
import { describe, expect, test } from 'vitest';
import { createLife } from '../src/render/life';

/** Drives one body from a raised-arm pose to a lowered one, stepping `dt` seconds per frame. */
function swingArms(dt: number): number {
  const life = createLife(1);
  const up = Array.from({ length: 20 }, () => 0);
  const down = up.map((_, i) => (i >= 6 && i <= 11 ? -1.5 : 0));
  const f = (t: number) => ({ t, x: 0, z: 0, yaw: 0, lookAt: null });
  life.apply(up, f(0));
  let worst = 0;
  for (let t = dt; t < 3; t += dt) {
    const out = life.apply(down, f(t));
    for (let i = 6; i <= 11; i++) worst = Math.max(worst, Math.abs(out[i]!));
  }
  return worst;
}

test('arms ease to a new pose without overshooting, even when a frame covers a lot of time', () => {
  // 60 fps live play, the replay at 4x, and a slow frame at 4x.
  for (const dt of [1 / 60, 4 / 60, 0.25]) expect(swingArms(dt)).toBeLessThanOrEqual(1.5 + 0.06);
});

const POSE = Array.from({ length: 16 }, (_, i) => (i === 0 ? 1 : 0));
const at = (t: number) => ({ t, x: 0, z: 0, yaw: 0, lookAt: null });

/** Runs a body standing still from 0 to `until`, with a hit at 1 s if `hit`. */
function run(until: number, hit: boolean): readonly number[] {
  const life = createLife(1);
  if (hit) life.hit(1, 1, 0, -1);
  let out: readonly number[] = POSE;
  for (let t = 0; t <= until + 1e-9; t += 1 / 60) out = [...life.apply(POSE, at(t))];
  return out;
}

describe('hit wobble', () => {
  test('a shot from the front knocks the chest back, then it settles', () => {
    const calm = run(1.06, false);
    const hit = run(1.06, true);
    // Pushed toward -z while facing +z: the chest bends back.
    expect(hit[2]! - calm[2]!).toBeLessThan(-0.1);
    const later = run(3, true);
    const laterCalm = run(3, false);
    for (let i = 0; i < 16; i++) expect(later[i]).toBeCloseTo(laterCalm[i]!, 6);
  });

  test('the same hit twice (a replay seek) counts once, and a hit still to come does nothing', () => {
    const once = createLife(1);
    once.hit(1, 1, 0, -1);
    const twice = createLife(1);
    twice.hit(1, 1, 0, -1);
    twice.hit(1, 1, 0, -1);
    for (let t = 0; t <= 1.1; t += 1 / 60) {
      const a = [...once.apply(POSE, at(t))];
      const b = [...twice.apply(POSE, at(t))];
      expect(b).toEqual(a);
      if (t < 1) expect(a[2]).toBeCloseTo(run(t, false)[2]!, 9);
    }
  });
});

describe('walking with busy hands', () => {
  test('armsHeld keeps the arms on the gun or gurney while the legs still walk', () => {
    const pose = new Array(16).fill(0);
    pose[0] = 1;
    const run = (armsHeld: boolean) => {
      const l = createLife(1);
      let maxArm = 0;
      let maxLeg = 0;
      for (let i = 0; i <= 60; i++) {
        const out = l.apply(pose, { t: i / 30, x: i * 0.1, z: 0, yaw: 0, lookAt: null, armsHeld });
        maxArm = Math.max(maxArm, Math.abs(out[6]!));
        maxLeg = Math.max(maxLeg, Math.abs(out[12]!));
      }
      return { maxArm, maxLeg };
    };
    const free = run(false);
    const held = run(true);
    expect(free.maxArm).toBeGreaterThan(0.2);
    expect(held.maxArm).toBeLessThan(0.05);
    expect(held.maxLeg).toBeGreaterThan(0.2);
  });
});

test.each([30, 60, 120])('planted foot stays within 2 cm at %i fps', (fps) => {
  for (const speed of [1, 1.55, 2]) {
    const life = createLife(1);
    let start: number | undefined;
    let worst = 0;
    let contacts = 0;
    for (let i = 0; i <= 4 * fps; i++) {
      const t = i / fps;
      const z = t * speed;
      const p = life.apply(POSES.idle, { ...at(t), z });
      const hip = p[12]!;
      const knee = p[13]!;
      if (t < 1 || knee > 0.09 || Math.abs(hip) > 0.35 * Math.min(1, (speed - 0.35) / 1.2)) {
        start = undefined;
        continue;
      }
      const foot = z - BODY_SCALE * (RIG.thigh * Math.sin(hip) + RIG.shin * Math.sin(hip + knee));
      if (start === undefined) contacts++;
      start ??= foot;
      worst = Math.max(worst, Math.abs(foot - start));
    }
    expect(contacts).toBeGreaterThanOrEqual(3);
    expect(worst).toBeLessThan(0.02);
  }
});

describe('talking', () => {
  /** How far the head gets on a quick nod of `size`, and how late (seconds) it is at the bottom. */
  const nod = (size: number) => {
    const life = createLife(1);
    let [low, when] = [0, 0];
    for (let t = 0; t < 2; t += 1 / 60) {
      const dip = t > 1 && t < 1.4 ? size * Math.sin(((t - 1) / 0.4) * Math.PI) : 0;
      const out = life.apply(
        POSE.map((v, i) => (i === 4 ? dip : v)),
        at(t),
      );
      if (out[4]! > low) [low, when] = [out[4]!, t];
    }
    return { low, late: when - 1.2 };
  };

  test('a quick nod is seen, and on time', () => {
    const { low, late } = nod(0.34);
    expect(low).toBeGreaterThan(0.34 * 0.75);
    expect(low).toBeLessThan(0.34 * 1.2);
    expect(late).toBeLessThan(0.1);
  });

  test('the head dips when the voice gets loud, and rests when it stops', () => {
    const run = (voice: (t: number) => number) => {
      const life = createLife(1);
      const heads: number[] = [];
      for (let t = 0; t < 4; t += 1 / 60) heads.push(life.apply(POSE, { ...at(t), voice: voice(t) })[4]!);
      return heads;
    };
    const quiet = run(() => 0);
    const said = run((t) => (t > 1 && t < 1.25 ? 3 : 0));
    expect(Math.max(...said.map((v, i) => v - quiet[i]!))).toBeGreaterThan(0.08);
    expect(said.at(-1)!).toBeCloseTo(quiet.at(-1)!, 2);
  });
});
