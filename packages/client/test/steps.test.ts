import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { forwardKinematics, POSES } from '@ci/sim';
import { createHumanView } from '../src/render/humanView';

/** Feet on the ground (render/steps.ts), measured on the body people see: where the soles of the shoes are. */

const look = { skin: 0xc68642, top: 0x336699, bottom: 0x222233, hair: 0x111111 };
/** Under the heel, the ball and the toes, along the shoe (rig units from the shin's middle). */
const SOLE = [-0.07, 0.17, 0.25];
/** A point of the sole this near the floor is standing on it. */
const TOUCH = 0.006;
/** How deep a step may press into the floor. */
const SUNK = 0.03;

type Move = { v?: [number, number]; turn?: number; pose?: readonly number[]; armsHeld?: boolean };
type Shot = {
  t: number;
  root: THREE.Vector3;
  yaw: number;
  /** Heel, ball and toe of the left foot, then of the right. */
  soles: THREE.Vector3[][];
  joints: THREE.Vector3[];
  knees: number[];
};

/** Someone who does one thing after another, and what their legs looked like in every frame. */
function walkAbout(fps: number, plan: readonly [seconds: number, Move][]): Shot[][] {
  const h = createHumanView(look, new THREE.Scene());
  let [x, z, yaw, t] = [0, 0, 0, 0];
  const dt = 1 / fps;
  return plan.map(([seconds, m]) => {
    const out: Shot[] = [];
    for (let i = 0; i < Math.round(seconds * fps); i++) {
      t += dt;
      yaw += (m.turn ?? 0) * dt;
      const [side, ahead] = m.v ?? [0, 0];
      x += (side * Math.cos(yaw) + ahead * Math.sin(yaw)) * dt;
      z += (ahead * Math.cos(yaw) - side * Math.sin(yaw)) * dt;
      h.root.position.set(x, 0, z);
      h.root.rotation.set(0, yaw, 0);
      h.applyLivePose(m.pose ?? POSES.idle, {
        t,
        x,
        z,
        yaw,
        lookAt: null,
        ...(m.armsHeld ? { armsHeld: true } : {}),
      });
      h.update(t);
      h.root.updateMatrixWorld(true);
      const soles = (['kneeL', 'kneeR'] as const).map((name, leg) => {
        // The shin with its shoe: skinned, and the foot has a bone of its own.
        const mesh = h.pivots[name]!.children.find(
          (c): c is THREE.Mesh =>
            c instanceof THREE.Mesh &&
            !!c.geometry.attributes.color &&
            c.geometry.attributes.position.count > 200,
        )!;
        return SOLE.map((along) => {
          const p = new THREE.Vector3(0, -0.501, along / mesh.scale.z);
          if (mesh instanceof THREE.SkinnedMesh) p.applyMatrix4(mesh.skeleton.bones[leg + 1]!.matrixWorld);
          return p.applyMatrix4(mesh.matrixWorld);
        });
      });
      const joints = (['hipL', 'kneeL', 'hipR', 'kneeR'] as const).map((n) =>
        h.pivots[n]!.getWorldPosition(new THREE.Vector3()),
      );
      const knees = [h.pivots.kneeL!.rotation.x, h.pivots.kneeR!.rotation.x];
      out.push({ t, root: h.root.position.clone(), yaw, soles, joints, knees });
    }
    return out;
  });
}

/**
 * For every time a part of a sole was down on the floor: how far it got from where it stood. The first
 * `landing` frames are the foot still arriving, so they don't count.
 */
function contacts(shots: readonly Shot[], parts: readonly number[], landing: number): number[] {
  const slides: number[] = [];
  for (const leg of [0, 1])
    for (const part of parts) {
      let from: THREE.Vector3 | null = null;
      let worst = 0;
      let frames = 0;
      const end = () => {
        if (from) slides.push(worst);
        from = null;
        frames = 0;
        worst = 0;
      };
      for (const s of shots) {
        const p = s.soles[leg]![part]!;
        if (p.y > TOUCH) end();
        else if (++frames > landing) {
          from ??= p;
          worst = Math.max(worst, Math.hypot(p.x - from.x, p.z - from.z));
        }
      }
      end();
    }
  return slides;
}
const lowest = (shots: readonly Shot[]) => Math.min(...shots.flatMap((s) => s.soles.flat().map((p) => p.y)));
/** The share of the time at least one foot is on the floor. */
const grounded = (shots: readonly Shot[]) =>
  shots.filter((s) => s.soles.flat().some((p) => p.y < TOUCH)).length / shots.length;
/** The furthest any hip, knee or sole went in one frame, on top of what the whole body did. */
function jump(shots: readonly Shot[]): number {
  let most = 0;
  for (let i = 1; i < shots.length; i++) {
    const [a, b] = [shots[i - 1]!, shots[i]!];
    const along = a.root.distanceTo(b.root);
    const was = [...a.soles.flat(), ...a.joints];
    [...b.soles.flat(), ...b.joints].forEach((p, j) => {
      most = Math.max(most, p.distanceTo(was[j]!) - along);
    });
  }
  return most;
}
/** How far each foot (its ankle, roughly) is from its own place beside the middle of the body. */
const astray = (s: Shot) =>
  s.soles.map(([heel, ball], leg) => {
    const mid = heel!.clone().lerp(ball!, 0.35);
    const side = (leg ? -1 : 1) * 0.1;
    const [x, z] = [s.root.x + side * Math.cos(s.yaw), s.root.z - side * Math.sin(s.yaw)];
    return Math.hypot(mid.x - x, mid.z - z);
  });

const HEEL_BALL = [0, 1];
const WHOLE = [0, 1, 2];
/** What they do, the least steps that takes in 5 s, and how much of it has a foot on the floor. */
const MOVES: [string, Move, number, number][] = [
  ['a slow walk', { v: [0, 1] }, 10, 0.98],
  ['a walk', { v: [0, 1.4] }, 12, 0.98],
  ['a quick walk', { v: [0, 2] }, 14, 0.95],
  ['a run', { v: [0, 4.5] }, 16, 0.3],
  ['backing off', { v: [0, -1.2] }, 12, 0.98],
  ['a sidestep', { v: [1.4, 0] }, 12, 0.98],
  ['turning on the spot', { turn: 1.5 }, 10, 0.98],
];

describe.each([30, 60, 120])('feet on the ground at %i fps', (fps) => {
  test.each(MOVES)(
    '%s: a standing foot stays put, out of the floor, and knees bend forwards',
    (name, m, steps, down) => {
      const [, shots] = walkAbout(fps, [
        [1, {}],
        [5, m],
      ]);
      const stood = contacts(shots!, HEEL_BALL, 1);
      const brush = contacts(shots!, WHOLE, 0);
      expect(stood.length).toBeGreaterThanOrEqual(steps);
      expect(grounded(shots!)).toBeGreaterThan(down);
      expect(Math.max(...stood)).toBeLessThan(0.02);
      // Coming down backwards or sideways the toes brush the floor for a frame or two first.
      expect(Math.max(...brush)).toBeLessThan(0.05);
      expect(lowest(shots!)).toBeGreaterThan(-SUNK);
      expect(Math.min(...shots!.flatMap((s) => s.knees))).toBeGreaterThanOrEqual(-0.03);
    },
  );

  test('after stopping, the feet come to rest under the body', () => {
    for (const v of [
      [0, 1.4],
      [0, 4.5],
      [0, -1.2],
      [1.4, 0],
    ] as [number, number][]) {
      const [, , stop] = walkAbout(fps, [
        [1, {}],
        [2.3, { v }],
        [2, {}],
      ]);
      const late = stop!.filter((s) => s.t > stop![0]!.t + 1.2);
      for (const s of late) {
        expect(Math.max(...astray(s))).toBeLessThan(0.12);
        for (const foot of s.soles) expect(Math.abs(Math.min(...foot.map((p) => p.y)))).toBeLessThan(0.01);
      }
      expect(Math.max(...contacts(late, WHOLE, 0))).toBeLessThan(0.005);
    }
  });
});

test('walking with busy hands (a raised gun, a gurney), the legs step as far as ever', () => {
  const reach = (armsHeld: boolean) => {
    const [, shots] = walkAbout(60, [
      [1, {}],
      [3, { v: [0, 1.4], armsHeld }],
    ]);
    const apart = shots!.map((s) => Math.abs(s.soles[0]![0]!.z - s.soles[1]![0]!.z));
    return Math.max(...apart);
  };
  expect(reach(true)).toBeGreaterThan(0.3);
  expect(reach(true)).toBeCloseTo(reach(false), 2);
});

describe('down on the knees and up again', () => {
  const [, down, up] = walkAbout(60, [
    [1, {}],
    [2, { pose: POSES.kneel }],
    [2, {}],
  ]);
  const shots = [...down!, ...up!];

  test('no part of the legs jumps, and no knee goes back to front', () => {
    // They really went down: the knees were on the ground.
    expect(Math.min(...down!.at(-1)!.joints.map((j) => j.y))).toBeLessThan(0.15);
    expect(jump(shots)).toBeLessThan(0.25);
    expect(Math.min(...shots.flatMap((s) => s.knees))).toBeGreaterThanOrEqual(-0.03);
  });

  test('the shoes stay out of the floor', () => {
    // A foot turning over under a knee brushes the floor for a moment (it went 19 cm in before).
    expect(lowest(shots)).toBeGreaterThan(-0.05);
  });
});

describe('going down and getting up', () => {
  const live = (h: ReturnType<typeof createHumanView>, t: number, x = 0) => {
    h.root.position.set(x, 0, 0);
    h.applyLivePose(POSES.idle, { t, x, z: 0, yaw: 0, lookAt: null });
    h.update(t);
  };
  const neck = (h: ReturnType<typeof createHumanView>) => {
    h.root.updateMatrixWorld(true);
    return new THREE.Vector3().setFromMatrixPosition(h.pivots.neck!.matrixWorld);
  };
  const lying = (x: number) => forwardKinematics(POSES.down, { x, y: 0, z: 0 }, 0);

  test('a fall blends from where he stood, and a cut to a body does not', () => {
    const h = createHumanView(look, new THREE.Scene());
    for (let i = 0; i < 30; i++) live(h, i / 60);
    const up = neck(h).y;
    h.applySkeleton(lying(0), 0.5);
    expect(neck(h).y).toBeGreaterThan(up - 0.1);
    h.update(0.5);
    const far = createHumanView(look, new THREE.Scene());
    for (let i = 0; i < 30; i++) live(far, i / 60);
    far.applySkeleton(lying(20), 0.5);
    expect(neck(far).distanceTo(new THREE.Vector3().copy(lying(20).neck.p as THREE.Vector3))).toBeLessThan(
      1e-5,
    );
    const late = createHumanView(look, new THREE.Scene());
    for (let i = 0; i < 30; i++) live(late, i / 60);
    late.applySkeleton(lying(0), 9);
    expect(neck(late).y).toBeCloseTo(lying(0).neck.p.y, 5);
  });

  test('the next call starts its clock again without the last one getting up', () => {
    const h = createHumanView(look, new THREE.Scene());
    for (let i = 0; i < 30; i++) live(h, 99 + i / 60);
    for (let i = 0; i < 30; i++) {
      h.applySkeleton(lying(0), 99.5 + i / 60);
      h.update(99.5 + i / 60);
    }
    for (let t = 0; t < 1; t += 1 / 60) live(h, t);
    const up = neck(h).y;
    for (let t = 99.9; t < 100.6; t += 1 / 60) {
      live(h, t);
      expect(Math.abs(neck(h).y - up)).toBeLessThan(0.05);
    }
  });

  test('sitting down in the car straightens the feet', () => {
    const h = createHumanView(look, new THREE.Scene());
    for (let i = 0; i < 40; i++) live(h, i / 60, i * 0.05);
    const foot = () => {
      const mesh = h.pivots.kneeL!.children.find(
        (c): c is THREE.SkinnedMesh => c instanceof THREE.SkinnedMesh,
      )!;
      return new THREE.Matrix4().copy(mesh.skeleton.bones[1]!.matrixWorld);
    };
    h.applyPose(POSES.sit);
    const e = foot().elements;
    new THREE.Matrix4().identity().elements.forEach((v, i) => expect(e[i]).toBeCloseTo(v, 6));
  });
});

describe('the head rides level', () => {
  /** How far the skull goes up and down and how far it tips. */
  const ride = (v: number) => {
    const h = createHumanView(look, new THREE.Scene());
    const seen = { y: [] as number[], roll: [] as number[] };
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let i = 0; i < 240; i++) {
      const [t, z] = [i / 60, (v * i) / 60];
      h.root.position.set(0, 0, z);
      h.applyLivePose(POSES.idle, { t, x: 0, z, yaw: 0, lookAt: null });
      h.update(t);
      h.root.updateMatrixWorld(true);
      if (i < 120) continue;
      seen.y.push(h.pivots.neck!.getWorldPosition(p).y);
      seen.roll.push(e.setFromQuaternion(h.pivots.neck!.getWorldQuaternion(q), 'YXZ').z);
    }
    const range = (a: number[]) => Math.max(...a) - Math.min(...a);
    return { bob: range(seen.y), roll: range(seen.roll) };
  };
  test.each([0.6, 1, 1.4, 2])('walking at %f m/s', (v) => {
    const { bob, roll } = ride(v);
    expect(bob).toBeLessThan(0.012);
    expect(roll).toBeLessThan(0.02);
  });
  test('and running it goes up and down no more than a runner does', () => {
    expect(ride(4).bob).toBeLessThan(0.055);
  });
});
