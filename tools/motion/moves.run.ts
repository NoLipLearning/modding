import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { test } from 'vitest';
import { ARMS, BEATS, BODIES, GESTURES, MOVES, mulberry } from './moveNames';
import { createWorld, emptyInput, step } from '@ci/sim';
import { actBeat, runAct } from '../../packages/sim/src/stage';
import { CATALOG } from '../../packages/sim/test/content';
import { createWorldViews } from '../../packages/client/src/views';
import { fakeBrowser, watchCall } from './watchdog';

/**
 * Every pose, gesture, small move and big move there is, one after another on one person, as the game draws
 * them: once each from standing, then `PAIRS` changes from any one of them to any other, some cut off half way.
 * For each the fastest any limb went (rad/s) and the hardest a hand was jerked (m/s gained in one picture).
 *   SEED=1 PAIRS=150 OUT=file.json npx vitest run --config tools/motion/vitest.config.ts moves
 */
const env = process.env;
const LIMBS = [
  ['back', 'hips', 'neck'],
  ['upperArmL', 'shoulderL', 'elbowL'],
  ['upperArmR', 'shoulderR', 'elbowR'],
  ['forearmL', 'elbowL', 'handL'],
  ['forearmR', 'elbowR', 'handR'],
  ['thighL', 'hipL', 'kneeL'],
  ['thighR', 'hipR', 'kneeR'],
] as const;

test('moves', async () => {
  fakeBrowser();
  const views = createWorldViews(CATALOG.levels['route9']!, 1);
  await new Promise((r) => setTimeout(r, 300));
  const inc = {
    ...CATALOG.incidents.find((c) => c.id === (env.CALL ?? 'birch-produce'))!,
    scenes: undefined,
    stage: undefined,
  };
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 3, driverMode: 'comply', twists: 'none' });
  const c = w.civilians.find((x) => x.state !== 'gone')!;
  const rng = mulberry(Number(env.SEED ?? 1));
  const all = [
    ...BODIES.map((n) => ['body', n]),
    ...ARMS.map((n) => ['arms', n]),
    ...GESTURES.map((n) => ['gesture', n]),
    ...MOVES.map((n) => ['move', n]),
    ...BEATS.map((n) => ['beat', n]),
  ] as [string, string][];
  type Todo = { from: string; to: [string, string]; secs: number };
  const todo: Todo[] = [];
  const [shard, shards] = (env.SHARD ?? '0/1').split('/').map(Number) as [number, number];
  all.forEach((a, i) => {
    if (i % shards !== shard) return;
    todo.push({ from: 'x', to: ['body', 'stand'], secs: 1 }, { from: 'stand', to: a, secs: 2.2 });
  });
  let was = 'stand';
  for (let i = 0; i < Number(env.PAIRS ?? 150); i++) {
    const a = all[Math.floor(rng() * all.length)]!;
    todo.push({ from: was, to: a, secs: 0.4 + rng() * 1.2 });
    was = a[1];
  }
  const seconds = todo.reduce((a, b) => a + b.secs, 0) + 2;
  const home = { ...c.pos };
  let next = 1.5;
  let now: Todo | null = null;
  type Row = { from: string; to: string; kind: string; limb: number; which: string; jerk: number; at: number; when: number }; // prettier-ignore
  const rows: Row[] = [];
  let row: Row | null = null;
  let began = 0;
  let dirs: THREE.Vector3[] | null = null;
  let hands: THREE.Vector3[] | null = null;
  let vel: THREE.Vector3[] | null = null;
  let last = 0;
  const q = new THREE.Quaternion();
  watchCall({
    call: inc.id,
    world: w,
    views,
    seconds,
    step: (world) => {
      if (world.t >= next && todo.length) {
        now = todo.shift()!;
        next = world.t + now.secs;
        const [kind, name] = now.to;
        if (kind === 'beat') actBeat(world, c.id, { do: name as never });
        else runAct(world, { who: c.id, do: name as never, to: 'officer' } as never);
        began = world.t;
        row = { from: now.from, to: name, kind, limb: 0, which: '', jerk: 0, at: 0, when: Math.round(world.t * 100) / 100 }; // prettier-ignore
        if (now.from !== 'x') rows.push(row);
      }
      c.state = 'idle';
      c.pos.x = home.x;
      c.pos.z = home.z;
      const o = world.officer.pos;
      o.x = home.x + 2;
      o.z = home.z + 2;
      step(world, emptyInput(world));
    },
    onPicture: (f, people) => {
      const s = people.find((x) => x.id === c.id);
      if (!s) return;
      s.h.root.updateMatrixWorld(true);
      const at = (n: string) => s.h.pivots[n as 'hips']!.getWorldPosition(new THREE.Vector3());
      const inv = s.h.root.getWorldQuaternion(q).clone().invert();
      const nd = LIMBS.map(([, a, b]) => at(b).sub(at(a)).normalize().applyQuaternion(inv));
      const nh = ['handL', 'handR'].map(at);
      const dt = f.t - last;
      const nv = hands && dt > 0 ? nh.map((h, i) => h.clone().sub(hands![i]!).divideScalar(dt)) : null;
      if (row && dirs && dt > 0 && dt < 0.05) {
        nd.forEach((d, i) => {
          const v = d.angleTo(dirs![i]!) / dt;
          if (v > row!.limb)
            Object.assign(row!, { limb: Math.round(v * 10) / 10, which: LIMBS[i]![0], at: Math.round((f.t - began) * 100) / 100 }); // prettier-ignore
        });
        if (vel && nv)
          nv.forEach((v, i) => (row!.jerk = Math.max(row!.jerk, Math.round(v.distanceTo(vel![i]!) * 10) / 10))); // prettier-ignore
      }
      [dirs, hands, vel, last] = [nd, nh, nv, f.t];
    },
  });
  writeFileSync(env.OUT ?? 'moves.json', JSON.stringify(rows));
});
