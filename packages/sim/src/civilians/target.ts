import { dist2d } from '@ci/shared';
import { eyeOf } from '../player';
import { lineOfSight } from '../raycast';
import type { Civilian, World } from '../types';
import { civActive } from './ai';

/** Widest angle off the bodycam's centre a person can be and still be the one you're talking to. */
const AIM_CONE = 0.35;
const RANGE = 15;

export type Target = { kind: 'driver' } | { kind: 'civilian'; civ: Civilian };

/**
 * Who an order goes to: the person nearest the centre of the bodycam view that the officer can see
 * (within a narrow cone). Anyone else, or nobody in view, means the suspect.
 */
export function commandTarget(world: World): Target {
  const o = world.officer;
  const eye = eyeOf(o);
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  const angleTo = (p: { x: number; z: number }) => {
    const dx = p.x - eye.x;
    const dz = p.z - eye.z;
    const l = Math.hypot(dx, dz);
    return l < 1e-6 ? 0 : Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / l)));
  };
  let best: Target = { kind: 'driver' };
  const d = world.driver;
  let bestA = d.escaped ? Infinity : angleTo(d.pos);
  for (const c of world.civilians) {
    if (!civActive(c) || dist2d(c.pos, o.pos) > RANGE) continue;
    const a = angleTo(c.pos);
    if (a > AIM_CONE || a >= bestA) continue;
    if (!lineOfSight(world, eye, { x: c.pos.x, y: 1.3, z: c.pos.z })) continue;
    best = { kind: 'civilian', civ: c };
    bestA = a;
  }
  return best;
}
