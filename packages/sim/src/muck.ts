import { dist2d, type MuckKind, type SimEvent, type Vec3 } from '@ci/shared';
import { crewSize, onDuty } from './crew';
import type { Officer, World } from './types';

/**
 * Something all over an officer's bodycam (`splat` on a scene's step, docs/scenes.md): the dye pack of a bank,
 * a cloud of powdered sugar. Whoever stood too close can hardly see. A partner wipes it off with the use key
 * at once; alone it clears by itself, a little sooner, so nobody is ever stuck behind it.
 */
export const MUCK = { wears: 16, alone: 7, clears: 3, reach: 1.7 } as const;

export type Muck = { what: MuckKind; at: number };

/** How long it stays on by itself. */
const lasts = (w: World): number => (crewSize(w) > 1 ? MUCK.wears : MUCK.alone);

/** Every officer within `range` metres of it gets it on the lens. */
export function splat(world: World, what: MuckKind, at: Vec3, range: number): void {
  world.officers.forEach((o, oi) => {
    if (o.ai || o.away || !o.alive || o.seated || dist2d(o.pos, at) > range) return;
    o.muck = { what, at: world.t };
    world.events.push({ t: world.t, type: 'splat', what, for: lasts(world), ...(oi > 0 ? { oi } : {}) });
  });
}

/** Clears by itself, once a tick. */
export function updateMuck(world: World): void {
  for (const o of world.officers) if (o.muck && world.t - o.muck.at >= lasts(world)) delete o.muck;
}

/** The partner in front of this officer who can't see for the stuff. */
export function muckyMate(w: World): Officer | undefined {
  if (!w.officer.alive) return undefined;
  return onDuty(w).find((o) => o !== w.officer && o.muck && dist2d(o.pos, w.officer.pos) < MUCK.reach);
}

/** The use key: a sleeve over their lens. */
export function wipeMate(world: World): boolean {
  const o = muckyMate(world);
  if (!o) return false;
  delete o.muck;
  const oi = world.officers.indexOf(world.officer);
  world.events.push({
    t: world.t,
    type: 'wiped',
    who: world.officers.indexOf(o),
    ...(oi > 0 ? { oi } : {}),
  });
  return true;
}

export type LensMuck = { what: MuckKind; k: number };
/** What is on the lens of officer `me` at `t`, 1 all over to 0 gone, read from what happened (play and video alike). */
export function muckAt(events: readonly SimEvent[], me: number, t: number): LensMuck | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.t > t) continue;
    if (t - e.t > MUCK.wears) return null;
    if (e.type === 'wiped' && e.who === me) {
      // The sleeve goes over it: gone in a moment.
      const was = muckAt(events.slice(0, i), me, e.t);
      const k = 1 - (t - e.t) / 0.35;
      return was && k > 0 ? { what: was.what, k: was.k * k } : null;
    }
    if (e.type === 'splat' && (e.oi ?? 0) === me) {
      const left = e.for - (t - e.t);
      return left > 0 ? { what: e.what, k: Math.min(1, left / MUCK.clears) } : null;
    }
  }
  return null;
}
