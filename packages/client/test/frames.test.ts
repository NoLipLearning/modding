import { IncidentSchema, loadLevel } from '@ci/shared';
import {
  createWorld,
  emptyInput,
  POSES,
  step,
  strideAmount,
  strideRate,
  swing,
  type Frame,
  type Stride,
} from '@ci/sim';
import { describe, expect, test } from 'vitest';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { frameAt } from '../src/video/frames';

/** Between two frames of a recording, even a tenth of a second apart, legs go round with their stride. */

const GAP = 0.1;
const PI2 = 2 * Math.PI;
const world = () =>
  createWorld(
    loadLevel(levelJson),
    { ...IncidentSchema.parse(incidentJson), scenes: undefined },
    {
      seed: 1,
      driverMode: 'flee',
    },
  );
const template = (() => {
  const w = world();
  for (let i = 0; i < 6; i++) step(w, emptyInput(w));
  return w.frames[0]!;
})();

type Body = { pose: number[]; stride?: Stride };
const body = (base: readonly number[], stride?: Stride): Body => {
  const pose = base.slice();
  if (stride) swing(pose, stride);
  return { pose, ...(stride ? { stride } : {}) };
};
/** Two frames a gap apart with everybody (suspect, second suspect, civilian) posed as `a`, then `b`. */
function pair(a: Body, b: Body): Frame[] {
  return [a, b].map((x, i) => {
    const { stride: _, ...bare } = template.driver;
    const driver = { ...bare, ...x };
    const civ = { pos: { x: 0, y: 0, z: 0 }, yaw: 0, phone: false, gone: false, ...x };
    return { ...template, t: i * GAP, driver, extras: [driver], civilians: [civ] } as Frame;
  });
}
const everyone = (f: Frame): Body[] => [f.driver, f.extras![0]!, f.civilians![0]!];
const close = (a: readonly number[], b: readonly number[], off: number) =>
  a.forEach((v, i) => expect(Math.abs(v - b[i]!), `angle ${i}`).toBeLessThan(off));

describe('legs between two frames of a recording', () => {
  test.each([1.4, 4.5, 6])('at %f m/s they are where the stride has got to', (v) => {
    const amt = strideAmount(v);
    const turn = strideRate(v) * GAP;
    for (let from = 0; from < PI2; from += 0.4) {
      const frames = pair(
        body(POSES.run, { phase: from, amt }),
        body(POSES.run, { phase: from + turn, amt }),
      );
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        const phase = from + turn * k;
        const want = body(POSES.run, { phase, amt });
        for (const got of everyone(frameAt(frames, k * GAP)!)) {
          close(got.pose, want.pose, 1e-9);
          expect(got.stride!.phase).toBeCloseTo(phase, 9);
          expect(got.stride!.amt).toBeCloseTo(amt, 9);
        }
      }
    }
  });

  test('the rest of the pose still goes straight across, and frames without a stride are as before', () => {
    const frames = pair(body(POSES.idle), body(POSES.handsUp));
    const half = POSES.idle.map((x, i) => (x + POSES.handsUp[i]!) / 2);
    for (const got of everyone(frameAt(frames, GAP / 2)!)) {
      close(got.pose, half, 1e-9);
      expect(got.stride).toBeUndefined();
    }
  });

  test('setting off and stopping, the swing grows and dies away without a snap', () => {
    const s: Stride = { phase: 1.3, amt: 0.8 };
    for (const [a, b] of [
      [body(POSES.idle), body(POSES.idle, s)],
      [body(POSES.idle, s), body(POSES.idle)],
    ] as const) {
      const frames = pair(a, b);
      for (const [i, end] of [a, b].entries())
        for (const got of everyone(frameAt(frames, i * GAP)!)) close(got.pose, end.pose, 1e-9);
      const mid = body(POSES.idle, { ...s, amt: 0.4 });
      for (const got of everyone(frameAt(frames, GAP / 2)!)) close(got.pose, mid.pose, 1e-9);
    }
  });

  test('a real runner: what the recording shows between frames is what the sim did', () => {
    const w = world();
    w.driver.exitAt = 0;
    for (let i = 0; i < 30 * 6 && w.driver.state !== 'standing'; i++) step(w, emptyInput(w));
    w.driver.state = 'flee';
    w.driver.t = 0;
    const did: { t: number; pose: number[] }[] = [];
    for (let i = 0; i < 30 * 4; i++) {
      step(w, emptyInput(w));
      if (w.driver.state === 'flee' && i > 45) did.push({ t: w.t, pose: w.driver.pose.slice() });
    }
    // One frame in three: a gap of a tenth of a second.
    const kept = w.frames.filter((_, i) => i % 3 === 0);
    const last = kept.at(-1)!.t;
    const seen = did.filter((d) => d.t < last);
    expect(seen.length).toBeGreaterThan(40);
    let worst = 0;
    for (const d of seen) {
      const p = frameAt(kept, d.t)!.driver.pose;
      for (const i of [12, 13, 14, 15]) worst = Math.max(worst, Math.abs(p[i]! - d.pose[i]!));
    }
    // Straight across, the hips were a good 0.2 out and the knees more.
    expect(worst).toBeLessThan(0.06);
  });
});

test('the rammer going into a patrol car reaches the picture, and goes on ageing between two frames', () => {
  const w = world();
  for (let i = 0; i < 3; i++) step(w, emptyInput(w));
  const [a, b] = w.frames.slice(-2) as [Frame, Frame];
  a.ram = { x: 1, z: 2, age: 0.5, car: 0 };
  const f = frameAt([a, b], (a.t + b.t) / 2)!;
  expect(f.ram).toMatchObject({ x: 1, z: 2, car: 0 });
  expect(f.ram!.age).toBeCloseTo(0.5 + (b.t - a.t) / 2);
});
