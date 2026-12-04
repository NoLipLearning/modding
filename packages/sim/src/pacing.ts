import type { Incident, Level } from '@ci/shared';

/**
 * Shift pacing (places-and-calls plan, step P8): never the same kind of call twice running, and
 * spread over the town: a district not yet visited this shift first, never the one just left while
 * another is free, and never the same place twice running. Each rule only narrows the choice when
 * something is left, so a small pool still gets a call.
 */

/** What a call was, for pacing: its kind (what dispatch calls it), where in town, and which place. */
export type PacedCall = { kind: string; district?: string; siteId: string };

/** The kind of call an incident is, as dispatch names it ("Noise complaint, Elm Street" is a noise complaint). */
export const callKind = (inc: Incident): string => inc.title.split(',')[0]!.trim();

/** The district a site is in, if the level says. */
export const districtOf = (level: Level, siteId: string): string | undefined =>
  level.sites?.find((s) => s.id === siteId)?.district;

export function paceOptions<T extends { inc: Incident; siteId: string }>(
  level: Level,
  earlier: readonly PacedCall[],
  options: T[],
): T[] {
  let pool = options;
  const narrow = (keep: (o: T) => boolean) => {
    const next = pool.filter(keep);
    if (next.length) pool = next;
  };
  const last = earlier.at(-1);
  if (!last) return pool;
  narrow((o) => callKind(o.inc) !== last.kind);
  narrow((o) => o.siteId !== last.siteId);
  const seen = new Set(earlier.map((c) => c.district).filter(Boolean));
  narrow((o) => {
    const d = districtOf(level, o.siteId);
    return !d || !seen.has(d);
  });
  narrow((o) => {
    const d = districtOf(level, o.siteId);
    return !d || d !== last.district;
  });
  return pool;
}
