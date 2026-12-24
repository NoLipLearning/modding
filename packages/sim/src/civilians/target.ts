import { dist2d } from '@ci/shared';
import { eyeOf } from '../player';
import { above, lineOfSight } from '../raycast';
import { seesSuspect } from '../sight';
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
    if (!lineOfSight(world, eye, above(world, c.pos, 1.3))) continue;
    best = { kind: 'civilian', civ: c };
    bestA = a;
  }
  return best;
}

/** How far off the bodycam's centre the suspect can be and still count as "in front of you". */
const VIEW_CONE = 0.6;
const VIEW_RANGE = 18;

/**
 * Whether someone you could talk to is in front of you right now: a bystander you're facing, or the
 * suspect within range, near the centre of the view and not hidden behind a wall. The HUD only offers
 * lines then, so nothing pops up while you face an empty lot.
 */
export function someoneInView(world: World): boolean {
  if (commandTarget(world).kind === 'civilian') return true;
  const d = world.driver;
  if (d.escaped) return false;
  const o = world.officer;
  if (dist2d(d.pos, o.pos) > VIEW_RANGE) return false;
  const eye = eyeOf(o);
  const dx = d.pos.x - eye.x;
  const dz = d.pos.z - eye.z;
  const l = Math.hypot(dx, dz);
  if (l > 2) {
    const dot = (dx * -Math.sin(o.yaw) + dz * -Math.cos(o.yaw)) / l;
    if (Math.acos(Math.max(-1, Math.min(1, dot))) > VIEW_CONE) return false;
  }
  // Through car glass counts. So does lying behind a counter in the same open room: a voice carries over it
  // (nothing points at them there, the outline and the word KNIFE ask `seesSuspect` themselves).
  return seesSuspect(world, d) || lineOfSight(world, eye, above(world, d.pos, 1.55));
}
