import { describe, expect, test } from 'vitest';
import { RagdollStylesSchema, type RagdollStyle, type SimEvent, type Vec3 } from '@ci/shared';
import stylesJson from '../../../content/physics/ragdoll.json';
import {
  P,
  WEAPON_POWER,
  apply,
  canCuff,
  damageDriver,
  computeReview,
  driverSkeleton,
  driverSkeletonFromFrame,
  emptyInput,
  hitVolumes,
  raycast,
  startRagdoll,
  stateHash,
  step,
  toRecording,
  type World,
} from '../src/index';
import { aimAndFire, driverReady, makeWorld, run, runUntil } from './helpers';

const STYLES = RagdollStylesSchema.parse(stylesJson);
type Shot = Extract<SimEvent, { type: 'shot' }>;
const pt = (w: World, i: number): Vec3 => {
  const a = w.driver.ragdoll!.pos;
  return { x: a[i * 3]!, y: a[i * 3 + 1]!, z: a[i * 3 + 2]! };
};
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const len = (a: Vec3) => Math.hypot(a.x, a.y, a.z);

/** Aim the officer at a world point (from the chest camera height). */
function aimAt(w: World, p: Vec3) {
  const o = w.officer;
  const dx = p.x - o.pos.x;
  const dz = p.z - o.pos.z;
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.y - 1.38, Math.hypot(dx, dz)), aim: true };
}
function shootPoint(w: World, p: () => Vec3, times: number) {
  for (let n = 0; n < times; n++) {
    for (let i = 0; i < 6; i++) step(w, { ...emptyInput(w), ...aimAt(w, p()) });
    step(w, { ...emptyInput(w), ...aimAt(w, p()), fire: true });
  }
}
/** Shoot an armed driver in the chest until he is down. */
function shootDown(w: World) {
  w.officer.hp = 1e6;
  for (let i = 0; i < 8 && w.driver.state !== 'down'; i++) aimAndFire(w);
  expect(w.driver.state).toBe('down');
}
/** Officer shots so far that hit the driver. */
const driverHits = (w: World) =>
  w.events.filter((e) => e.type === 'shot' && e.by === 'officer' && e.hit?.kind === 'driver').length;
function tase(w: World) {
  w.officer.hp = 1e6;
  aimAndFire(w, 2);
  expect(w.driver.state).toBe('tased');
}
function distToSeg(p: Vec3, a: Vec3, b: Vec3) {
  const ab = sub(b, a);
  const t = Math.max(
    0,
    Math.min(1, ((p.x - a.x) * ab.x + (p.y - a.y) * ab.y + (p.z - a.z) * ab.z) / (len(ab) ** 2 || 1)),
  );
  return len(sub(p, { x: a.x + ab.x * t, y: a.y + ab.y * t, z: a.z + ab.z * t }));
}

describe('taser', () => {
  test('stiff, then collapses; cuffable once prone', () => {
    const w = driverReady('comply', 'holding');
    tase(w);
    expect(w.driver.ragdoll).not.toBeNull();
    expect(w.driver.ragdolled).toBe(true);
    const rest = len(sub(pt(w, P.neck), pt(w, P.pelvis)));
    const stiffEnd = w.driver.ragdoll!.stiffUntil;
    // Every tick of the stiff phase the torso stays rigid (3%, ruling R11).
    while (w.t < stiffEnd - 1e-9) {
      step(w, emptyInput(w));
      expect(Math.abs(len(sub(pt(w, P.neck), pt(w, P.pelvis))) / rest - 1)).toBeLessThan(0.03);
    }
    run(w, 3 - (stiffEnd - w.t));
    expect(pt(w, P.pelvis).y).toBeLessThan(0.35);
    expect(runUntil(w, (x) => x.driver.state === 'prone', 6)).toBe(true);
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    expect(canCuff(w)).toBe(true);
  });
});

describe('shots', () => {
  test('fatal chest shots knock the upper body along the shot direction', () => {
    const w = driverReady('fight', 'armed');
    shootDown(w);
    const down = w.events.find((e) => e.type === 'down');
    expect(down).toMatchObject({ ragdoll: true });
    const shot = w.events.filter((e): e is Shot => e.type === 'shot' && e.by === 'officer').at(-1)!;
    const dir = { x: shot.dir.x, y: 0, z: shot.dir.z };
    const dl = len(dir);
    const p0 = pt(w, P.neck);
    run(w, 1);
    const d = sub(pt(w, P.neck), p0);
    expect((d.x * dir.x + d.z * dir.z) / dl).toBeGreaterThan(0.25);
  });

  test('shots still hit the fallen body with the right zone', () => {
    const w = driverReady('fight', 'armed');
    shootDown(w);
    run(w, 4);
    const head = pt(w, P.head);
    // From straight above: the fallen body's own side may be blocked by the car.
    const origin = { x: head.x, y: head.y + 2, z: head.z };
    const hit = raycast(w, origin, sub(head, origin), 10);
    expect(hit?.kind === 'driver' && hit.zone).toBe('head');
  });

  test('a wound stays on its body part after the body moves', () => {
    const w = driverReady('fight', 'armed');
    shootDown(w);
    const shot = w.events.filter((e): e is Shot => e.type === 'shot' && e.hit?.kind === 'driver').at(-1)!;
    if (shot.hit?.kind !== 'driver') throw new Error('expected a driver hit');
    const { part, local } = shot.hit;
    run(w, 2);
    const skel = driverSkeleton(w);
    const vol = hitVolumes(skel)[part]!;
    const pivot =
      skel[
        (
          [
            'neck',
            'spine',
            'hips',
            'shoulderL',
            'elbowL',
            'shoulderR',
            'elbowR',
            'hipL',
            'kneeL',
            'hipR',
            'kneeR',
          ] as const
        )[part]!
      ];
    const o = apply(pivot.R, local);
    const p = { x: pivot.p.x + o.x, y: pivot.p.y + o.y, z: pivot.p.z + o.z };
    expect(distToSeg(p, vol.a, vol.b) - vol.r).toBeLessThan(0.12);
  });

  test('ten rapid hits on a fallen body never exceed the speed cap', () => {
    const w = driverReady('fight', 'armed');
    shootDown(w);
    w.officer.ammo = 15;
    w.officer.mags = 9;
    let last = Array.from(w.driver.ragdoll!.pos);
    const cap = w.driver.ragdoll!.style.maxSpeed;
    const hitsBefore = driverHits(w);
    for (let n = 0; n < 10; n++) {
      // 5 ticks: the pistol's fastest rate (one shot per 0.16 s).
      for (let i = 0; i < 5; i++) {
        step(w, { ...emptyInput(w), ...aimAt(w, pt(w, P.pelvis)), fire: i === 4 });
        const now = w.driver.ragdoll!.pos;
        for (let k = 0; k < 15; k++)
          expect(
            Math.hypot(
              now[k * 3]! - last[k * 3]!,
              now[k * 3 + 1]! - last[k * 3 + 1]!,
              now[k * 3 + 2]! - last[k * 3 + 2]!,
            ) * 30,
          ).toBeLessThanOrEqual(cap + 1e-6);
        last = Array.from(now);
      }
    }
    expect(driverHits(w) - hitsBefore).toBeGreaterThanOrEqual(8);
  });

  test('shot while reaching into the car: hands come out of the car smoothly', () => {
    const w = makeWorld({ driverMode: 'fight', personality: 'nervous' });
    w.officer.pos = { x: -2.2, y: 0, z: 3.8 };
    w.officer.hp = 1e6;
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    w.driver.beatAt = w.t;
    runUntil(w, (x) => x.driver.state === 'reaching' && x.driver.t > 0.6, 3);
    shootPoint(
      w,
      () => {
        const n = driverSkeleton(w).neck;
        const o = apply(n.R, { x: 0, y: 0.17, z: 0 });
        return { x: n.p.x + o.x, y: n.p.y + o.y, z: n.p.z + o.z };
      },
      1,
    );
    expect(w.driver.state).toBe('down');
    const cars = w.level.colliders.filter((c) => c.tag === 'car');
    const cap = w.driver.ragdoll!.style.maxSpeed;
    let last = Array.from(w.driver.ragdoll!.pos);
    for (let i = 0; i < 30; i++) {
      step(w, emptyInput(w));
      const now = w.driver.ragdoll!.pos;
      for (let k = 0; k < 15; k++)
        expect(
          Math.hypot(
            now[k * 3]! - last[k * 3]!,
            now[k * 3 + 1]! - last[k * 3 + 1]!,
            now[k * 3 + 2]! - last[k * 3 + 2]!,
          ) * 30,
        ).toBeLessThanOrEqual(cap + 1e-6);
      last = Array.from(now);
    }
    for (let k = 0; k < 15; k++) {
      const p = pt(w, k);
      for (const c of cars)
        expect(
          Math.abs(p.x - c.center.x) < c.half.x - 0.01 &&
            Math.abs(p.y - c.center.y) < c.half.y - 0.01 &&
            Math.abs(p.z - c.center.z) < c.half.z - 0.01,
          `particle ${k} inside car`,
        ).toBe(false);
    }
  });
});

describe('rules', () => {
  test('a tased runner who gives up never gets back up', () => {
    const w = driverReady('flee', 'holding');
    // Tased many times already: no fight left in him (see struggle.test.ts for one who fights on).
    w.driver.tasedCount = 30;
    tase(w);
    runUntil(w, (x) => x.driver.state === 'prone', 7);
    w.officer.pos = { x: w.driver.pos.x + 8, y: 0, z: w.driver.pos.z };
    run(w, 10);
    expect(w.driver.state).toBe('prone');
    expect(w.events.some((e) => e.type === 'flee')).toBe(false);
  });

  test('cuffing a ragdolled driver pulls his hands together behind his back', () => {
    const w = driverReady('comply', 'holding');
    tase(w);
    runUntil(w, (x) => x.driver.state === 'prone', 7);
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    run(w, 1.8, { interact: true });
    expect(w.driver.state).toBe('cuffed');
    run(w, 2);
    const hL = pt(w, P.handL);
    const hR = pt(w, P.handR);
    expect(len(sub(hL, hR))).toBeLessThan(0.25);
    const spine = driverSkeleton(w).spine;
    const z = { x: spine.R[2], y: spine.R[5], z: spine.R[8] };
    const pel = pt(w, P.pelvis);
    for (const h of [hL, hR]) {
      const d = sub(h, pel);
      expect(d.x * z.x + d.y * z.y + d.z * z.z).toBeLessThan(0);
    }
  });

  test('no ragdoll while the driver is in the car', () => {
    const w = makeWorld();
    expect(startRagdoll(w, 'shot')).toBe(false);
    expect(w.driver.ragdoll).toBeNull();
  });

  test('a fatal hit while he climbs out: down without a ragdoll', () => {
    // The damage path alone, for both seated and climbing-out states. (Rounds through the
    // windows, and falling out of the seat after one: `qa/carGlass.qa.test.ts`.)
    for (const state of ['in_car', 'exiting'] as const) {
      const w = makeWorld({ driverMode: 'fight' });
      w.driver.state = state;
      w.driver.hp = 1;
      damageDriver(w, 'torso', { part: 1, dir: { x: 1, y: 0, z: 0 } });
      expect(
        w.events.find((e) => e.type === 'down'),
        state,
      ).toMatchObject({ ragdoll: false });
      expect(w.driver.ragdoll, state).toBeNull();
    }
  });

  test('frames record the particles once ragdolled; skeleton from frame matches the world', () => {
    const w = driverReady('comply', 'holding');
    tase(w);
    run(w, 0.5);
    const f = w.frames.at(-1)!;
    expect(f.driver.ragdoll).toHaveLength(45);
    expect(f.driver.ragdoll).toEqual(Array.from(w.driver.ragdoll!.pos));
    expect(driverSkeletonFromFrame(f.driver).hips.p).toEqual(driverSkeleton(w).hips.p);
  });
});

describe('style changes feel, not outcomes', () => {
  function scenario(kind: 'armed' | 'phone' | 'taser', style: RagdollStyle) {
    const w = driverReady(kind === 'armed' ? 'fight' : 'comply', kind === 'armed' ? 'armed' : 'holding', {
      ragdoll: style,
    });
    if (kind === 'armed') shootDown(w);
    else if (kind === 'phone') {
      w.officer.hp = 1e6;
      aimAndFire(w);
    } else tase(w);
    runUntil(w, (x) => x.driver.state === 'prone' || x.driver.state === 'down', 8);
    run(w, 2); // the wildest style throws the short body high: let it land before walking up
    w.officer.pos = { x: w.driver.pos.x + 1.2, y: 0, z: w.driver.pos.z };
    if (w.driver.state === 'prone') run(w, 1.8, { interact: true });
    step(w, { ...emptyInput(w), aid: true });
    step(w, { ...emptyInput(w), clear: true });
    run(w, 1);
    const r = computeReview(toRecording(w));
    return `${r.outcome}|${r.grade}|${r.score}`;
  }
  for (const kind of ['armed', 'phone', 'taser'] as const)
    test(kind, () => {
      const results = [STYLES.realistic, STYLES.floppy, STYLES.ridiculous].map((s) => scenario(kind, s));
      expect(new Set(results).size, results.join(' ; ')).toBe(1);
    });
});

describe('determinism and drama', () => {
  test('same seed and script give the same state hash with a ragdoll', () => {
    const go = () => {
      const w = driverReady('fight', 'armed');
      shootDown(w);
      run(w, 3);
      return stateHash(w);
    };
    expect(go()).toBe(go());
  });

  test('an over-the-top roll throws the body further', () => {
    const travel = (dramaChance: number) => {
      const w = driverReady('fight', 'armed', { ragdoll: { ...STYLES.floppy, dramaChance } });
      shootDown(w);
      const p0 = pt(w, P.pelvis);
      run(w, 1.5);
      const p1 = pt(w, P.pelvis);
      return Math.hypot(p1.x - p0.x, p1.z - p0.z);
    };
    expect(travel(1)).toBeGreaterThan(travel(0) * 1.3);
  });

  test('weapons carry a power level (pistol 1, rifle 1.6, shotgun 3)', () => {
    expect(WEAPON_POWER).toMatchObject({ pistol: 1, shotgun: 3, rifle: 1.6 });
  });
});
