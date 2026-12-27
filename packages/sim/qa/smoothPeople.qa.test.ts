import { describe, expect, test } from 'vitest';
import { wrapAngle } from '@ci/shared';
import { chaosBot, createWorld, emptyInput, step, type World } from '../src';
import { WINDED_S, dropPerson } from '../src/bodies';
import { createRagdoll, P, TICK } from '../src/ragdoll/body';
import { hitBody, styleOf } from '../src/ragdoll/control';
import { stepRagdoll } from '../src/ragdoll/solver';
import { ragdollSkeleton } from '../src/ragdoll/skeleton';
import { easeShown } from '../src/shown';
import { forwardKinematics, POSES } from '../src/skeleton';
import { CATALOG } from '../test/content';

/**
 * Animation test (Eric, Dec 26: "make everything in the game more fluid"). What the watchdog in tools/motion
 * found in nearly every call, each with its own check: people snapping round in one tick, standing up from flat
 * on the ground in half a second, elbows bent inside out, and both arms yanked behind the back at once.
 */
const call = (id: string, seed = 3): World => {
  const inc = { ...CATALOG.incidents.find((c) => c.id === id)!, scenes: undefined };
  return createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'comply', twists: 'none' });
};
const run = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
};

describe('people move at a pace people can', () => {
  test('put the other way round in one tick, nobody is seen to snap round', () => {
    const w = call('birch-produce');
    run(w, 1);
    const c = w.civilians.find((x) => x.state !== 'gone')!;
    const i = w.civilians.indexOf(c);
    let last = w.frames.at(-1)!.civilians![i]!.yaw;
    c.yaw = wrapAngle(c.yaw + 3);
    let fastest = 0;
    for (let n = 0; n < 30; n++) {
      step(w, emptyInput(w));
      const now = w.frames.at(-1)!.civilians![i]!.yaw;
      fastest = Math.max(fastest, Math.abs(wrapAngle(now - last)) * 30);
      last = now;
    }
    expect(fastest).toBeGreaterThan(3);
    expect(fastest).toBeLessThan(10);
    // And they do get there.
    expect(Math.abs(wrapAngle(last - c.yaw))).toBeLessThan(0.05);
  });

  test('a bystander gets up over a second, by way of one knee, on the spot', () => {
    const w = call('bar-fight');
    run(w, 1);
    const c = w.civilians.find((x) => x.state !== 'gone')!;
    const i = w.civilians.indexOf(c);
    c.state = 'down';
    dropPerson(w, c.id, 'beanbag', { up: true });
    run(w, WINDED_S);
    for (let n = 0; n < 150 && w.bodies?.[c.id]; n++) step(w, emptyInput(w));
    expect(w.bodies?.[c.id]).toBeUndefined();
    // Whatever they do next (here: walk off to the way out), it waits until they are up.
    c.state = 'idle';
    c.scared = false;
    const at = { ...c.pos };
    const up: number[] = [];
    for (let n = 0; n < 45; n++) {
      const f = w.frames.at(-1)!.civilians![i]!;
      up.push(f.pose[0]!);
      if (n < 36) expect(Math.hypot(f.pos.x - at.x, f.pos.z - at.z)).toBeLessThan(0.1);
      step(w, emptyInput(w));
    }
    // Still low half a second in, and never up faster than somebody can push.
    expect(up[15]).toBeLessThan(0.75);
    for (let n = 1; n < up.length; n++) expect(up[n]! - up[n - 1]!).toBeLessThan(0.06);
  });
});

describe('people have weight', () => {
  const walker = (path: (n: number) => number) => {
    const w = call('birch-produce');
    run(w, 1);
    const c = w.civilians.find((x) => x.state !== 'gone')!;
    const i = w.civilians.indexOf(c);
    const z = c.pos.z;
    const seen: number[] = [];
    for (let n = 0; n < 60; n++) {
      step(w, emptyInput(w));
      // Where the rules have them, whatever else is going on: only what is recorded is looked at here.
      const f = structuredClone(w.frames.at(-1)!);
      f.civilians![i]!.pos = { ...c.pos, z: z + path(n) };
      if (n === 0) delete w.shown![c.id];
      else w.shown![c.id] = kept!;
      easeShown(w, f);
      kept = { ...w.shown![c.id]! };
      seen.push(f.civilians![i]!.pos.z - z);
    }
    return seen;
  };
  let kept: NonNullable<World['shown']>[string] | undefined;

  test('two who push each other to and fro over one spot are not seen to shake', () => {
    const seen = walker((n) => (n % 2 ? 0.1 : 0)).slice(5);
    expect(Math.max(...seen) - Math.min(...seen)).toBeLessThan(0.02);
  });

  test('turned back at a run, they stop and push off again, and are soon where they should be', () => {
    const back = (n: number) => (4 / 30) * (n < 30 ? n : 60 - n);
    const seen = walker(back);
    const v = seen.map((z, n) => (n ? (z - seen[n - 1]!) * 30 : 0));
    // Never from full speed one way to full speed the other way in one go.
    for (let n = 2; n < v.length; n++) if (v[n]! < -0.1) expect(v[n - 1]! - v[n]!).toBeLessThan(4.8);
    expect(Math.min(...v.slice(31, 34))).toBeGreaterThan(-3);
    expect(Math.abs(seen[50]! - back(50))).toBeLessThan(0.02);
    seen.forEach((z, n) => expect(Math.abs(z - back(n))).toBeLessThan(0.42));
  });

  test('the medics do not tremble in the hallway of a domestic', () => {
    const inc = CATALOG.incidents.find((c) => c.id === 'domestic-3b')!;
    const w = createWorld(CATALOG.levels[inc.level]!, inc, {
      seed: 2,
      time: 'day',
      driverMode: 'random',
      twists: 'random',
    });
    const bot = chaosBot(2);
    let shakes = 0;
    const was = new Map<number, { x: number; z: number; dx: number; dz: number }>();
    for (let n = 0; n < 45 * 30 && !w.mission.ended; n++) {
      step(w, bot(w, 0));
      w.frames.at(-1)?.ems?.medics.forEach((m, k) => {
        const b = was.get(k) ?? { ...m.pos, dx: 0, dz: 0 };
        const [dx, dz] = [m.pos.x - b.x, m.pos.z - b.z];
        if ((dx * b.dx + dz * b.dz) * 900 < -1) shakes++;
        was.set(k, { x: m.pos.x, z: m.pos.z, dx, dz });
      });
    }
    expect(shakes).toBeLessThan(12);
  });
});

describe('limp arms', () => {
  const falls = [1, 2, 3, 4, 5, 6].map((seed) => {
    const w = call('bar-fight', seed);
    const at = () => forwardKinematics(POSES.idle, { x: 0, y: 0, z: 0 }, 0);
    const rd = createRagdoll(at(), at(), styleOf(w));
    hitBody(w, rd, 'beanbag', { x: Math.sin(seed), y: 0, z: Math.cos(seed) });
    return { w, rd };
  });
  const bounds = { minX: -50, maxX: 50, minZ: -50, maxZ: 50 };

  test('an elbow never bends inside out', () => {
    for (const { w, rd } of falls)
      for (let n = 0; n < 60; n++) {
        stepRagdoll(rd, TICK, n * TICK, [], bounds, w.rngFx);
        const s = ragdollSkeleton(rd);
        for (const [up, el] of [
          [s.shoulderL, s.elbowL],
          [s.shoulderR, s.elbowR],
        ] as const) {
          // The forearm goes to the front of the upper arm (its own z), or hangs straight.
          const front = -(up.R[2] * el.R[1] + up.R[5] * el.R[4] + up.R[8] * el.R[7]);
          expect(front).toBeGreaterThan(-0.2);
        }
      }
  });

  test('hands told behind the back are brought there, not yanked', () => {
    for (const { w, rd } of falls) {
      rd.handsBehind = true;
      rd.sleeping = false;
      let fastest = 0;
      for (let n = 0; n < 60; n++) {
        const was = Float64Array.from(rd.pos);
        stepRagdoll(rd, TICK, 2 + n * TICK, [], bounds, w.rngFx);
        for (const h of [P.handL, P.handR]) {
          const by = (k: number) => rd.pos[h * 3 + k]! - was[h * 3 + k]!;
          fastest = Math.max(fastest, Math.hypot(by(0), by(1), by(2)) / TICK);
        }
      }
      expect(fastest).toBeLessThan(6);
      // And there they are.
      const gap = [0, 1, 2].map((k) => rd.pos[P.handL * 3 + k]! - rd.pos[P.handR * 3 + k]!);
      expect(Math.hypot(...gap)).toBeLessThan(0.25);
    }
  });
});
