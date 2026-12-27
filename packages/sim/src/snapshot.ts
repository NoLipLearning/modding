import { dressSite, siteLevel, type Incident, type Level } from '@ci/shared';
import { hordeIncident } from './horde';
import { createRng } from './rng';
import type { World } from './types';

/**
 * A JSON-safe copy of the whole sim state: what a host would send to a joining player, or keep
 * to rewind. Level, incident and equipment are content, named by id, not copied. Frames (the
 * recording) are left out unless asked for.
 */
export type Snapshot = {
  version: 1;
  levelId: string;
  incidentId: string;
  /** The level site the call runs at (absent when the level has none). */
  siteId?: string;
  rng: number;
  rngFx: number;
  state: string;
};

const SKIP = new Set(['level', 'site', 'incident', 'rng', 'rngFx', 'officer']);

export function snapshot(world: World, opts: { frames?: boolean } = {}): Snapshot {
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(world)) if (!SKIP.has(k)) rest[k] = v;
  if (!opts.frames) rest.frames = [];
  const state = JSON.stringify(rest, (_k, v: unknown) =>
    v instanceof Float64Array
      ? { __f64: Array.from(v) }
      : v instanceof Uint8Array
        ? { __u8: Array.from(v) }
        : v,
  );
  return {
    version: 1,
    levelId: world.level.id,
    incidentId: world.incident.id,
    ...(world.site ? { siteId: world.site.id } : {}),
    rng: world.rng.state(),
    rngFx: world.rngFx.state(),
    state,
  };
}

/** Rebuilds a world from a snapshot; stepping it with the same inputs gives the same results. */
export function restore(level: Level, incident: Incident, snap: Snapshot): World {
  if (snap.version !== 1) throw new Error(`unknown snapshot version ${String(snap.version)}`);
  if (snap.levelId !== level.id || snap.incidentId !== incident.id)
    throw new Error(`snapshot is for ${snap.levelId}/${snap.incidentId}`);
  const rest = JSON.parse(snap.state, (_k, v: unknown) => {
    const f = v as { __f64?: number[]; __u8?: number[] } | null;
    if (f && typeof f === 'object' && Array.isArray(f.__u8)) return Uint8Array.from(f.__u8);
    return f && typeof f === 'object' && Array.isArray(f.__f64) ? Float64Array.from(f.__f64) : v;
  }) as Omit<World, 'level' | 'site' | 'incident' | 'rng' | 'rngFx'>;
  const made = rest.opts.siteDef;
  const plain = snap.siteId
    ? ((level.sites ?? []).find((s) => s.id === snap.siteId) ?? (made?.id === snap.siteId ? made : undefined))
    : null;
  if (plain === undefined) throw new Error(`level ${level.id} has no site "${snap.siteId}"`);
  const site = rest.opts.patrol ? plain : dressSite(level, plain, incident);
  const rng = createRng(0);
  rng.setState(snap.rng);
  const rngFx = createRng(0);
  rngFx.setState(snap.rngFx);
  // `officer` and `officers[0]` are one object in a live world; JSON copies them apart.
  const officers = rest.officers?.length ? rest.officers : [rest.officer];
  // So are where a medic goes and what their way with the stretcher was looked up for (emsCrew.ts, `withCot`): apart, they
  // look for another way, and whoever just came back into the call is out of step with the server.
  for (const m of rest.ems?.medics ?? [])
    if (m.cot && m.goal && JSON.stringify(m.cot.goal) === JSON.stringify(m.goal)) m.cot.goal = m.goal;
  return {
    ...rest,
    cars: rest.cars ?? [],
    walkers: rest.walkers ?? [],
    officer: officers[0]!,
    officers,
    level: siteLevel(level, site),
    site,
    // Plan 13: a horde run's bystanders are the rioter pool, not the call's own.
    incident: rest.opts.horde ? hordeIncident(incident) : incident,
    rng,
    rngFx,
  };
}
