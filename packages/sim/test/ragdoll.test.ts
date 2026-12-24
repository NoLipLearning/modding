import { describe, expect, test } from 'vitest';
import { RagdollStylesSchema, type Aabb2, type Box, type RagdollStyle } from '@ci/shared';
import stylesJson from '../../../content/physics/ragdoll.json';
import {
  BONES,
  CONSTRAINTS,
  DEFAULT_RAGDOLL_STYLE,
  P,
  PARTICLE_COUNT,
  PARTICLE_RADIUS,
  POSES,
  applyImpulse,
  createRagdoll,
  createRng,
  forwardKinematics,
  hitVolumes,
  ragdollSkeleton,
  stepRagdoll,
  type JointName,
  type Ragdoll,
} from '../src/index';

const STYLES = RagdollStylesSchema.parse(stylesJson);
const DT = 1 / 30;
const WIDE: Aabb2 = { minX: -40, maxX: 40, minZ: -40, maxZ: 40 };
const origin = { x: 0, y: 0, z: 0 };

function standing(style: RagdollStyle = STYLES.floppy, yaw = 0): Ragdoll {
  const s = forwardKinematics(POSES.idle, origin, yaw);
  return createRagdoll(s, s, style);
}
const at = (rd: Ragdoll, i: number) => ({ x: rd.pos[i * 3]!, y: rd.pos[i * 3 + 1]!, z: rd.pos[i * 3 + 2]! });
const dist = (rd: Ragdoll, a: number, b: number) => {
  const p = at(rd, a);
  const q = at(rd, b);
  return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
};
function run(
  rd: Ragdoll,
  seconds: number,
  opts: { colliders?: Box[]; bounds?: Aabb2; t0?: number; each?: (t: number) => void } = {},
) {
  const rng = createRng(1);
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) {
    const t = (opts.t0 ?? 0) + i * DT;
    stepRagdoll(rd, DT, t, opts.colliders ?? [], opts.bounds ?? WIDE, rng);
    opts.each?.(t + DT);
  }
}

describe('ragdoll creation', () => {
  test('at creation, ragdollSkeleton hit volumes equal FK hit volumes within 1e-6', () => {
    const fk = forwardKinematics(POSES.idle, origin, 0);
    const a = hitVolumes(fk);
    const b = hitVolumes(ragdollSkeleton(createRagdoll(fk, fk, STYLES.floppy)));
    a.forEach((v, i) => {
      for (const k of ['a', 'b'] as const)
        for (const c of ['x', 'y', 'z'] as const) expect(Math.abs(v[k][c] - b[i]![k][c])).toBeLessThan(1e-6);
    });
  });

  test('at creation every joint position and rotation equals FK (except root), also at non-zero yaw', () => {
    const fk = forwardKinematics(POSES.idle, { x: 2, y: 0, z: -1 }, 0.7);
    const rs = ragdollSkeleton(createRagdoll(fk, fk, STYLES.floppy));
    for (const name of Object.keys(fk) as JointName[]) {
      if (name === 'root') continue;
      for (const c of ['x', 'y', 'z'] as const)
        expect(Math.abs(fk[name].p[c] - rs[name].p[c]), `${name}.p.${c}`).toBeLessThan(1e-6);
      fk[name].R.forEach((v, i) =>
        expect(Math.abs(v - rs[name].R[i]!), `${name}.R[${i}]`).toBeLessThan(1e-6),
      );
    }
  });

  test('DEFAULT_RAGDOLL_STYLE equals ragdoll.json floppy', () => {
    expect(DEFAULT_RAGDOLL_STYLE).toEqual(STYLES.floppy);
  });
});

describe('ragdoll physics', () => {
  test('falls and stays above ground', () => {
    const rd = standing();
    run(rd, 4);
    for (let i = 0; i < PARTICLE_COUNT; i++)
      expect(at(rd, i).y).toBeGreaterThanOrEqual(PARTICLE_RADIUS[i]! - 1e-6);
  });

  test('bone lengths stay within 3% of rest after an 8 m/s hit', () => {
    const rd = standing();
    const rest = BONES.map(([a, b]) => dist(rd, a, b));
    applyImpulse(rd, P.pelvis, { x: 1, y: 0, z: 0 }, 8);
    run(rd, 4, {
      each: () =>
        BONES.forEach(([a, b], i) => expect(Math.abs(dist(rd, a, b) / rest[i]! - 1)).toBeLessThan(0.03)),
    });
  });

  test('settles and stops moving', () => {
    const rd = standing();
    let slept = -1;
    run(rd, 6, { each: (t) => slept < 0 && rd.sleeping && (slept = t) });
    expect(rd.sleeping).toBe(true);
    expect(rd.settledOnce).toBe(true);
    const before = Array.from(rd.pos);
    run(rd, 1, { t0: 6 });
    expect(Array.from(rd.pos)).toEqual(before);
  });

  test('never produces NaN under repeated random hits', () => {
    const rd = standing(STYLES.ridiculous);
    const rng = createRng(9);
    for (let i = 0; i < 600; i++) {
      if (i % 10 === 0)
        applyImpulse(
          rd,
          Math.floor(rng.next() * PARTICLE_COUNT),
          { x: rng.range(-1, 1), y: rng.range(-1, 1), z: rng.range(-1, 1) },
          rng.range(0, 20),
        );
      stepRagdoll(rd, DT, i * DT, [], WIDE, rng);
    }
    rd.pos.forEach((v) => expect(Number.isFinite(v)).toBe(true));
  });

  test('is deterministic', () => {
    const a = standing();
    const b = standing();
    for (const rd of [a, b]) {
      applyImpulse(rd, P.neck, { x: 0.6, y: 0.2, z: 0.8 }, 5);
      run(rd, 3);
    }
    expect(Array.from(a.pos)).toEqual(Array.from(b.pos));
  });

  test('a shot pushes the body along the shot direction', () => {
    const rd = standing();
    const x0 = at(rd, P.pelvis).x;
    applyImpulse(rd, P.neck, { x: 1, y: 0, z: 0 }, 6);
    run(rd, 1);
    expect(at(rd, P.pelvis).x - x0).toBeGreaterThan(0.3);
  });

  test('travel grows with style: realistic < floppy < ridiculous', () => {
    // Pushed every way round: how one fall lands is luck.
    const travel = (s: RagdollStyle) => {
      let far = 0;
      for (let i = 0; i < 12; i++) {
        const [x, z] = [Math.cos((i * Math.PI) / 6), Math.sin((i * Math.PI) / 6)];
        const rd = standing(s);
        applyImpulse(rd, P.neck, { x, y: 0, z }, 4 * s.impulse);
        run(rd, 3);
        far += at(rd, P.pelvis).x * x + at(rd, P.pelvis).z * z;
      }
      return far;
    };
    const r = travel(STYLES.realistic);
    const f = travel(STYLES.floppy);
    const x = travel(STYLES.ridiculous);
    expect(r).toBeLessThan(f);
    expect(f).toBeLessThan(x);
  });

  test('starts overlapping a box → resolves with speed under the cap', () => {
    const rd = standing();
    const pelvis = at(rd, P.pelvis);
    // box face 0.3 m past the pelvis: pelvis starts 0.3 m inside the box
    const box: Box = {
      center: { x: pelvis.x - 0.3 - 0.9, y: 0.6, z: 0 },
      half: { x: 0.9, y: 0.6, z: 2 },
      tag: 'car',
    };
    box.center.x = pelvis.x + 0.9 - 0.3;
    const last = Array.from(rd.pos);
    run(rd, 1, {
      colliders: [box],
      each: () => {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const d = Math.hypot(
            rd.pos[i * 3]! - last[i * 3]!,
            rd.pos[i * 3 + 1]! - last[i * 3 + 1]!,
            rd.pos[i * 3 + 2]! - last[i * 3 + 2]!,
          );
          expect(d / DT).toBeLessThanOrEqual(STYLES.floppy.maxSpeed + 1e-9);
        }
        last.splice(0, last.length, ...rd.pos);
      },
    });
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const p = at(rd, i);
      const inside =
        Math.abs(p.x - box.center.x) < box.half.x - 1e-6 &&
        Math.abs(p.y - box.center.y) < box.half.y - 1e-6 &&
        Math.abs(p.z - box.center.z) < box.half.z - 1e-6;
      expect(inside, `particle ${i}`).toBe(false);
    }
  });

  test('a body eased out of a box leaves it slowly (push-out adds no launch speed)', () => {
    const rd = standing();
    const pelvis = at(rd, P.pelvis);
    const box: Box = {
      center: { x: pelvis.x + 0.9 - 0.3, y: 0.6, z: 0 },
      half: { x: 0.9, y: 0.6, z: 2 },
      tag: 'car',
    };
    let maxHorizontal = 0;
    const last = Array.from(rd.pos);
    run(rd, 1.5, {
      colliders: [box],
      each: () => {
        for (let i = 0; i < PARTICLE_COUNT; i++)
          maxHorizontal = Math.max(
            maxHorizontal,
            Math.hypot(rd.pos[i * 3]! - last[i * 3]!, rd.pos[i * 3 + 2]! - last[i * 3 + 2]!) / DT,
          );
        last.splice(0, last.length, ...rd.pos);
      },
    });
    expect(maxHorizontal).toBeLessThan(4);
  });

  test('huge impulse near the bounds edge stays inside bounds', () => {
    const rd = standing(STYLES.ridiculous);
    const b: Aabb2 = { minX: -3, maxX: 3, minZ: -3, maxZ: 3 };
    for (let i = 0; i < PARTICLE_COUNT; i++) applyImpulse(rd, i, { x: 1, y: 0.2, z: 0.4 }, 50);
    run(rd, 3, {
      bounds: b,
      each: () => {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
          const p = at(rd, i);
          expect(p.x).toBeGreaterThanOrEqual(b.minX - 1e-9);
          expect(p.x).toBeLessThanOrEqual(b.maxX + 1e-9);
          expect(p.z).toBeGreaterThanOrEqual(b.minZ - 1e-9);
          expect(p.z).toBeLessThanOrEqual(b.maxZ + 1e-9);
        }
      },
    });
  });

  test('stiff phase holds every constraint within 3% while it topples', () => {
    const rd = standing();
    rd.stiffUntil = 1;
    applyImpulse(rd, P.head, { x: 0, y: 0, z: 1 }, 1.5);
    const startHead = at(rd, P.head);
    run(rd, 0.95, {
      each: () =>
        CONSTRAINTS.forEach((c, i) => {
          // The soft rest-pose limits are not part of the rigid plank.
          if (c.kind === 'tuck') return;
          expect(Math.abs(dist(rd, c.a, c.b) / rd.rest[i]! - 1), `${c.kind} ${c.a}-${c.b}`).toBeLessThan(
            0.03,
          );
        }),
    });
    expect(Math.abs(at(rd, P.head).z - startHead.z)).toBeGreaterThan(0.2);
  });

  test('a wounded arm goes fully loose while the other still holds its limit', () => {
    const fold = (limp: boolean) => {
      const rd = standing();
      if (limp) rd.limp[P.elbowL] = rd.limp[P.handL] = 1;
      // Fold the arm right up: put the hand and elbow almost on the shoulder.
      for (const [p, off] of [
        [P.handL, 0.06],
        [P.elbowL, 0.03],
      ] as const)
        for (const arr of [rd.pos, rd.prev]) {
          arr[p * 3] = arr[P.shoulderL * 3]! + off;
          arr[p * 3 + 1] = arr[P.shoulderL * 3 + 1]!;
          arr[p * 3 + 2] = arr[P.shoulderL * 3 + 2]!;
        }
      run(rd, 1 / 30);
      const least = dist(rd, P.handL, P.shoulderL);
      return least;
    };
    const held = fold(false);
    const loose = fold(true);
    expect(loose).toBeLessThan(held * 0.8);
    expect(held).toBeGreaterThan(0.15);
  });

  test('a body comes to rest with its arms and legs in, not spread like a star', () => {
    for (const push of [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 0, z: 1 },
      { x: -0.7, y: 0, z: -0.7 },
    ]) {
      const rd = standing();
      // Arms flung straight out sideways as it goes over.
      applyImpulse(rd, P.handL, { x: 1, y: 0.3, z: 0 }, 5);
      applyImpulse(rd, P.handR, { x: -1, y: 0.3, z: 0 }, 5);
      applyImpulse(rd, P.neck, push, 4);
      run(rd, 8);
      const arm = dist(rd, P.handL, P.elbowL) + dist(rd, P.elbowL, P.shoulderL);
      const reach = arm + dist(rd, P.shoulderL, P.neck) + dist(rd, P.neck, P.pelvis);
      expect(dist(rd, P.handL, P.pelvis)).toBeLessThan(reach * 0.72);
      expect(dist(rd, P.handR, P.pelvis)).toBeLessThan(reach * 0.72);
    }
  });

  // The big-headed body rolls for about 6 s before it sleeps (the old one took 3), so more of these
  // ticks do real work: about 30 ms on a laptop, near 60 on a shared CI runner.
  test('300 ticks take under 100 ms', () => {
    // A shared machine can stall for a moment, so the best of five counts: slow code is slow each time.
    let best = Infinity;
    for (let i = 0; i < 5 && best >= 100; i++) {
      const rd = standing();
      applyImpulse(rd, P.neck, { x: 1, y: 0, z: 0 }, 6);
      const box: Box = { center: { x: 2, y: 0.6, z: 0 }, half: { x: 0.9, y: 0.6, z: 2.3 }, tag: 'car' };
      const t0 = performance.now();
      run(rd, 10, { colliders: [box] });
      best = Math.min(best, performance.now() - t0);
    }
    expect(best).toBeLessThan(100);
  });
});
