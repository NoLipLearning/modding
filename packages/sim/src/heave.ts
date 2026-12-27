import { dist2d, type SceneChoice, type Vec3 } from '@ci/shared';
import { crewSize, onDuty } from './crew';
import type { World } from './types';

/**
 * It takes the whole crew (`together` on a scene's choice, docs/scenes.md): each officer has to take hold (F), and
 * it happens once they all have. Alone it is an ordinary choice. Nothing can get stuck on a friend who is
 * elsewhere: after `wait` it is done by whoever has hold.
 */
/** `rest`: this long after it, the key throws nobody on the floor (s). */
export const HEAVE = { wait: 14, reach: 3, edge: 0.9, slack: 0.5, rest: 2.5 } as const;

export type Heave = {
  /** Which choice (where it leads, so the same one in the next part of the talk counts too). */
  next: string;
  on: number[];
  since: number;
  /** What the person says about the last hand that landed, until there is a gap for it. */
  owed?: string;
};

export const needsAll = (w: World, c: SceneChoice): boolean =>
  !!c.together && crewSize(w) > 1 && onDuty(w).length > 1;

/** Those who still have hold: on duty and near enough. */
function holding(w: World, at: Spot): number[] {
  const on = onDuty(w).map((o) => w.officers.indexOf(o));
  return w.scene!.heave!.on.filter((i) => on.includes(i) && dist2d(w.officers[i]!.pos, at) < reach(at));
}

/** Where it is, and half as wide as it is for a piece that says so (a lawn full of flamingos). */
export type Spot = Vec3 & { r?: number };
export function wide(w: World, c: SceneChoice): { r?: number } {
  const p = w.incident.stage?.pieces?.find((x) => x.id === c.at)?.params;
  return typeof p?.w === 'number' && typeof p.d === 'number' ? { r: Math.min(p.w, p.d) / 2 } : {};
}
const reach = (at: Spot): number => Math.max(HEAVE.reach, (at.r ?? 0) + HEAVE.edge + HEAVE.slack);

/** An officer takes hold. True when that was the last one it needed. */
export function takeHold(w: World, c: SceneChoice, by: number, at: Spot): boolean {
  const s = w.scene!;
  if (s.heave?.next !== c.next) s.heave = { next: c.next, on: [], since: w.t };
  const h = s.heave!;
  h.on = holding(w, at);
  if (!h.on.length) h.since = w.t;
  if (h.on.includes(by) || dist2d(w.officers[by]!.pos, at) >= reach(at)) return false;
  h.on.push(by);
  const of = onDuty(w).length;
  w.events.push({
    t: w.t,
    type: 'heave',
    n: h.on.length,
    of,
    at: { x: at.x, z: at.z, ...(at.r ? { r: at.r } : {}) },
    ...(by > 0 ? { oi: by } : {}),
  });
  const line = c.together![h.on.length - 2];
  if (line) h.owed = line;
  return h.on.length >= of;
}

/** Everybody let go, they are still waiting, or it is done with the hands there are. */
export function heaveNow(w: World, at: Spot): 'none' | 'wait' | 'go' {
  const h = w.scene?.heave;
  if (!h) return 'none';
  h.on = holding(w, at);
  if (!h.on.length) {
    delete w.scene!.heave;
    return 'none';
  }
  return w.t - h.since > HEAVE.wait || h.on.length >= onDuty(w).length ? 'go' : 'wait';
}
