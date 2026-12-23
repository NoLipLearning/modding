import type { World } from '@ci/sim';

/** Whether two copies are of the same call (or both the town between calls): a resync, not a move to somewhere else. */
export const sameScene = (a: World | null, b: World): boolean =>
  !!a && !!a.opts.patrol === !!b.opts.patrol && a.incident.id === b.incident.id && a.seed === b.seed;

/**
 * How many of a world's events are already in the past for somebody who has just come to it. A co-op call
 * under way is joined where it is: every old shot and line at once would be a wall of noise.
 */
export const eventsPast = (w: World, coop: boolean): number => (coop && w.t > 2 ? w.events.length : 0);
