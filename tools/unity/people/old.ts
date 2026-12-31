// The old game's half of the comparison (compare.sh runs it): poses a few people and writes down where every joint went.
import { readFileSync, writeFileSync } from 'node:fs';
import type { Level } from '@ci/shared';
import {
  P,
  POSES,
  applyImpulse,
  createRagdoll,
  createRng,
  forwardKinematics,
  ragdollSkeleton,
  stepRagdoll,
} from '@ci/sim';
import { RagdollStylesSchema } from '@ci/shared';
import * as THREE from 'three';
import { expect, it, vi } from 'vitest';
import styles from '../../../content/physics/ragdoll.json';
import { setWalls } from '../../../packages/client/src/render/offWalls';
import { setTerrain, groundY } from '../../../packages/client/src/render/terrain';
import { createHumanView, type HumanColors } from '../../../packages/client/src/render/humanView';
import { variantFor } from '../../../packages/client/src/render/sculpt/body';
import type { LifeInput } from '../../../packages/client/src/render/life';

const ORDER = [
  'root',
  'hips',
  'spine',
  'neck',
  'shoulderL',
  'elbowL',
  'handL',
  'shoulderR',
  'elbowR',
  'handR',
  'hipL',
  'kneeL',
  'hipR',
  'kneeR',
] as const;
const FOLDS = ['foldArms', 'signing', 'hugSelf', 'call'];
const LOOKS: Partial<HumanColors>[] = [{}, { sex: 'f' }, { build: 'heavy' }, { vest: true }];

it('writes down the old poses', () => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const el = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: el, createElementNS: el });
  const falls = Object.values(RagdollStylesSchema.parse(styles)) as Parameters<typeof createRagdoll>[2][];
  const out: string[] = [];
  const say = (o: object) => void out.push(JSON.stringify(o));
  const level = (name: string) => {
    const l = JSON.parse(readFileSync(`content/levels/${name}.json`, 'utf8')) as Level;
    setTerrain(l);
    setWalls(l);
    say({ op: 'level', name });
  };
  const acts: {
    name: string;
    at?: [number, number];
    go: (t: number, f: LifeInput) => readonly number[] | 'fall';
  }[] = [
    {
      name: 'stand',
      go: (t, f) => (
        (f.lookAt = { x: f.x + Math.sin(t) * 3, z: f.z + 2, y: 1.2 }),
        (f.eyes = 1.4),
        (f.voice = t % 2 > 1 ? 2 : 0),
        POSES.idle
      ),
    },
    {
      name: 'walk',
      go: (t, f) => (
        (f.x += t * 1.3),
        (f.yaw = Math.PI / 2 + Math.sin(t) * 0.4),
        (f.stride = { phase: t * 7, amt: 0.5 }),
        POSES.idle
      ),
    },
    {
      name: 'run and stop',
      go: (t, f) => (
        (f.z += Math.min(t, 1.5) * 4),
        (f.stride = t < 1.5 ? { phase: t * 11, amt: 0.9 } : undefined),
        POSES.idle
      ),
    },
    {
      name: 'limp',
      go: (t, f) => (
        (f.z += t * 0.8),
        (f.limp = 'L'),
        (f.hurtArms = 'R'),
        (f.stride = { phase: t * 5, amt: 0.3, limp: 'L', loose: 0.5 }),
        POSES.idle
      ),
    },
    {
      name: 'acting',
      go: (t, f) => (
        (f.acting = t > 1 ? { take: { at: 1, kind: 'jump' } } : {}),
        (f.voice = 1 + (Math.floor(t * 3) % 3)),
        (f.listener = { since: 0.2, personality: 'karen' }),
        (f.lookAt = { x: f.x, z: f.z + 1.5 }),
        POSES.idle
      ),
    },
    {
      name: 'folded',
      go: (t, f) => ((f.folded = t < 1.5 ? (FOLDS[n % FOLDS.length] as 'signing') : undefined), POSES.idle),
    },
    {
      name: 'tased and spun',
      go: (t, f) => (
        (f.tased = t < 1 ? t : undefined),
        (f.reel = t >= 1 && t < 2.5 ? [t - 1, 1 - (t - 1) / 1.5] : undefined),
        POSES.idle
      ),
    },
    { name: 'aim', go: (t, f) => ((f.armsHeld = true), (f.yaw = t), POSES.offAim ?? POSES.idle) },
    { name: 'fall and rise', go: (t) => (t > 0.5 && t < 2.2 ? 'fall' : POSES.idle) },
    { name: 'kneel', go: (t) => (t < 1 ? POSES.idle : (POSES.kneel ?? POSES.down!)) },
  ];
  // Where to stand: `x`, `z`: by a wall for the last places.
  const places: Record<string, [number, number][]> = JSON.parse(process.env.PLACES ?? '{}') as Record<
    string,
    [number, number][]
  >;
  let n = 0;
  for (const name of Object.keys(places)) {
    level(name);
    for (const [x0, z0] of places[name]!)
      for (const act of acts) {
        const look = {
          skin: 0xd9a27a,
          top: 0x333333,
          bottom: 0x222222,
          hair: 0x111111,
          ...LOOKS[n % LOOKS.length],
        };
        const h = createHumanView(look, new THREE.Group());
        h.gun.visible = false;
        say({ op: 'new', n, name: `${name} ${x0},${z0} ${act.name}`, look: variantFor(look) });
        const base = forwardKinematics(POSES.idle, { x: x0, y: groundY(x0, z0), z: z0 }, 0);
        const rd = createRagdoll(base, base, falls[n % falls.length]!);
        applyImpulse(rd, P.neck, { x: 0.4, y: 0, z: -1 }, 4);
        const rng = createRng(3);
        for (let i = 0; i < 90; i++) {
          const t = i / 30;
          const f: LifeInput = { t, x: x0, z: z0, yaw: 0, lookAt: null };
          const pose = act.go(t, f);
          if (act.name === 'stand' && i === 40) {
            h.jolt(t, 1, 0.6, 0.8, 1, 0.2);
            say({ op: 'jolt', a: [t, 1, 0.6, 0.8, 1, 0.2] });
          }
          let row: object;
          if (pose === 'fall') {
            stepRagdoll(rd, 1 / 30, t, [], { minX: -200, maxX: 200, minZ: -200, maxZ: 200 }, rng);
            const s = ragdollSkeleton(rd);
            row = { op: 'skel', t, s: ORDER.map((j) => [s[j].p.x, s[j].p.y, s[j].p.z, ...s[j].R]) };
            h.applySkeleton(s, t);
          } else {
            h.root.position.set(f.x, groundY(f.x, f.z), f.z);
            h.root.rotation.set(0, f.yaw, 0);
            row = { op: 'live', pose: [...pose], root: [f.x, groundY(f.x, f.z), f.z, f.yaw], f };
            h.applyLivePose(pose, f);
          }
          h.root.updateMatrixWorld(true);
          say({ ...row, to: ORDER.map((j) => [...h.pivots[j]!.matrixWorld.elements]) });
        }
        n++;
      }
  }
  writeFileSync(process.env.OUT!, out.join('\n'));
  expect(n).toBeGreaterThan(0);
});
