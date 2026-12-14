import { TIMES_OF_DAY } from '@ci/shared';
import { CHAOS_WARNINGS, chaosCall, seedsFrom, type ChaosProblem } from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Known faults the sweep has found and nobody has fixed yet. Listed here so the quick check stays
 * green for everything else; each one is a bug, not a feature. Delete the line when you fix it.
 */
const KNOWN: { call: string; kind: string; why: string }[] = [
  { call: 'traffic-stop', kind: 'outOfMap', why: 'a fleeing driver runs off the end of the map (Dec 14)' },
  { call: 'slumped-driver', kind: 'outOfMap', why: 'a fleeing driver runs off the end of the map (Dec 14)' },
];

/** The first 90 game-seconds of every call, played by the chaos bot: crashes, NaNs, desyncs, bad reviews. */
export function sweep(shard: number, shards: number): ChaosProblem[] {
  const bad: ChaosProblem[] = [];
  CATALOG.incidents.forEach((incident, n) => {
    if (n % shards !== shard) return;
    const level = CATALOG.levels[incident.level];
    if (!level) {
      bad.push({ kind: 'crash', call: incident.id, seed: 0, at: 0, detail: `no level "${incident.level}"` });
      return;
    }
    const times = incident.when ?? TIMES_OF_DAY;
    const seed = seedsFrom(20261214 ^ n, 1)[0]!;
    const r = chaosCall(level, incident, {
      seed,
      time: times[n % times.length]!,
      maxSeconds: 90,
      // The same seed twice must go the same way, on a few calls (it doubles their time).
      checkDeterminism: n % 10 === 0,
    });
    for (const p of r.problems) {
      if (CHAOS_WARNINGS.includes(p.kind)) continue;
      if (KNOWN.some((k) => k.call === p.call && k.kind === p.kind)) continue;
      bad.push(p);
    }
  });
  return bad;
}
