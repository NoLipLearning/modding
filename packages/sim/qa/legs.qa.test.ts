import { describe, expect, test } from 'vitest';
import { RagdollStylesSchema, type Aabb2 } from '@ci/shared';
import stylesJson from '../../../content/physics/ragdoll.json';
import {
  P,
  POSES,
  applyImpulse,
  createRagdoll,
  createRng,
  forwardKinematics,
  stepRagdoll,
  type Ragdoll,
} from '../src/index';
import { aimAndFire, driverReady, run } from '../test/helpers';

/**
 * Eric (Dec 18): "the legs folding over themselves glitch is back". Distance limits alone can't tell
 * which way a joint bends, so over half of fallen bodies ended with a knee bent backwards or a thigh
 * swung up behind the back. Every fallen leg is measured here: a knee bends one way, a hip has a front
 * and a back.
 */

const STYLES = RagdollStylesSchema.parse(stylesJson);
const WIDE: Aabb2 = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
type V = { x: number; y: number; z: number };
const at = (pos: Float64Array, i: number): V => ({ x: pos[i * 3]!, y: pos[i * 3 + 1]!, z: pos[i * 3 + 2]! });
const sub = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: V, b: V): V => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x,
});
const unit = (a: V): V => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const DEG = 180 / Math.PI;

/** Knee bend (degrees, negative = backwards) and hip swing (negative = thigh behind the body). */
export function legAngles(pos: Float64Array): { knee: number; hip: number }[] {
  const X = unit(sub(at(pos, P.hipL), at(pos, P.hipR)));
  const Y = unit(sub(at(pos, P.neck), at(pos, P.pelvis)));
  const F = unit(cross(X, Y));
  return (
    [
      [P.hipL, P.kneeL, P.footL],
      [P.hipR, P.kneeR, P.footR],
    ] as const
  ).map(([h, k, f]) => {
    const t = unit(sub(at(pos, k), at(pos, h)));
    const s = unit(sub(at(pos, f), at(pos, k)));
    return {
      knee: Math.atan2(dot(cross(t, s), X), dot(t, s)) * DEG,
      hip: Math.atan2(dot(t, F), -dot(t, Y)) * DEG,
    };
  });
}
const badLeg = (l: { knee: number; hip: number }) => l.knee < -10 || l.hip < -35 || l.hip > 120;

/** Closest distance between segments a0-a1 and b0-b1 (sampled). */
function segGap(pos: Float64Array, a0: number, a1: number, b0: number, b1: number): number {
  let best = Infinity;
  const A0 = at(pos, a0),
    A1 = at(pos, a1),
    B0 = at(pos, b0),
    B1 = at(pos, b1);
  for (let i = 0; i <= 12; i++)
    for (let j = 0; j <= 12; j++) {
      const u = i / 12,
        v = j / 12;
      best = Math.min(
        best,
        Math.hypot(
          A0.x + (A1.x - A0.x) * u - B0.x - (B1.x - B0.x) * v,
          A0.y + (A1.y - A0.y) * u - B0.y - (B1.y - B0.y) * v,
          A0.z + (A1.z - A0.z) * u - B0.z - (B1.z - B0.z) * v,
        ),
      );
    }
  return best;
}

/**
 * Dec 19 (Eric: "bend, but never fold weirdly"): how far a bent knee points to the side of straight
 * ahead (degrees), and how close the two legs' middle lines come (m).
 */
export function kneeTwistAndLegGap(pos: Float64Array): { twist: number; gap: number } {
  const X = unit(sub(at(pos, P.hipL), at(pos, P.hipR)));
  let twist = 0;
  for (const [h, k, f] of [
    [P.hipL, P.kneeL, P.footL],
    [P.hipR, P.kneeR, P.footR],
  ] as const) {
    const t = unit(sub(at(pos, k), at(pos, h)));
    const s = unit(sub(at(pos, f), at(pos, k)));
    if (Math.acos(Math.max(-1, Math.min(1, dot(t, s)))) * DEG < 20) continue;
    const d = unit(sub(at(pos, f), at(pos, h)));
    const c = unit(cross(d, X));
    const e = cross(d, c);
    const o = sub(at(pos, k), at(pos, h));
    twist = Math.max(twist, Math.abs(Math.atan2(dot(o, e), dot(o, c))) * DEG);
  }
  const gap = Math.min(
    segGap(pos, P.hipL, P.kneeL, P.hipR, P.kneeR),
    segGap(pos, P.kneeL, P.footL, P.kneeR, P.footR),
    segGap(pos, P.hipL, P.kneeL, P.kneeR, P.footR),
    segGap(pos, P.kneeL, P.footL, P.hipR, P.kneeR),
  );
  return { twist, gap };
}

describe('fallen legs', () => {
  test('600 random falls: no knee bent backwards, no thigh folded up behind or over the body', () => {
    const rng = createRng(7);
    const parts = [P.head, P.neck, P.pelvis, P.kneeL, P.kneeR, P.footL, P.footR, P.handL, P.shoulderR];
    const bad: string[] = [];
    for (const name of ['realistic', 'floppy', 'ridiculous'] as const) {
      for (let k = 0; k < 200; k++) {
        const s = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, rng.range(0, 6.28));
        const rd: Ragdoll = createRagdoll(s, s, STYLES[name]);
        // A shot leg hangs loose: it still must not bend the wrong way.
        if (k % 3 === 0) rd.limp[P.kneeL] = rd.limp[P.footL] = 1;
        const a = rng.range(0, 6.28);
        applyImpulse(
          rd,
          rng.pick(parts),
          { x: Math.cos(a), y: rng.range(-0.3, 0.6), z: Math.sin(a) },
          rng.range(2, 9),
        );
        applyImpulse(rd, rng.pick(parts), { x: -Math.sin(a), y: 0.3, z: Math.cos(a) }, rng.range(1, 5));
        for (let i = 0; i < 150; i++) stepRagdoll(rd, 1 / 30, i / 30, [], WIDE, rng);
        const tg = kneeTwistAndLegGap(rd.pos);
        if (tg.twist > 45) bad.push(`${name} #${k}: knee points ${tg.twist.toFixed(0)}° sideways`);
        if (tg.gap < 0.08) bad.push(`${name} #${k}: legs pass through each other (${tg.gap.toFixed(2)} m)`);
        for (const l of legAngles(rd.pos))
          if (badLeg(l)) bad.push(`${name} #${k}: knee ${l.knee.toFixed(0)}°, hip ${l.hip.toFixed(0)}°`);
      }
    }
    expect(bad.slice(0, 5), `${bad.length} bad legs`).toEqual([]);
  });

  test('suspects shot down in a real call land with working legs', () => {
    const bad: string[] = [];
    let fallen = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const w = driverReady('fight', 'armed', { seed });
      w.officer.hp = 1e6;
      for (let i = 0; i < 3 && w.driver.state !== 'down'; i++) aimAndFire(w);
      run(w, 4);
      if (!w.driver.ragdoll) continue;
      fallen++;
      for (const l of legAngles(w.driver.ragdoll.pos))
        if (badLeg(l)) bad.push(`seed ${seed}: knee ${l.knee.toFixed(0)}°, hip ${l.hip.toFixed(0)}°`);
    }
    expect(fallen).toBeGreaterThan(6);
    expect(bad).toEqual([]);
  });

  test('where you shoot still decides the fall: a knee shot takes the legs, a head shot the head', () => {
    const move = (part: number) => {
      const s = forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0);
      const rd = createRagdoll(s, s, STYLES.floppy);
      const p0 = Float64Array.from(rd.pos);
      applyImpulse(rd, part, { x: 0, y: 0.2, z: 1 }, 5);
      for (let i = 0; i < 6; i++) stepRagdoll(rd, 1 / 30, i / 30, [], WIDE, createRng(1));
      const d = (i: number) => Math.hypot(rd.pos[i * 3]! - p0[i * 3]!, rd.pos[i * 3 + 2]! - p0[i * 3 + 2]!);
      return { head: d(P.head), feet: (d(P.footL) + d(P.footR)) / 2 };
    };
    const knee = move(P.kneeL);
    const head = move(P.head);
    expect(knee.feet).toBeGreaterThan(knee.head);
    expect(head.head).toBeGreaterThan(head.feet);
  });
});
