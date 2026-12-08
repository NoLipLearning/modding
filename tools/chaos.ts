/**
 * The chaos bot over every call: `npm run chaos` (or `npm run chaos -- --runs 200`).
 * Plays each call type and each case `runs` times with random inputs and no screen, plus a few
 * whole patrol shifts, then prints what went wrong. Exits 1 when anything did (crashes, numbers
 * that aren't numbers, impossible reviews, desyncs). Calls that never end are listed but don't fail
 * the run unless `--strict` is given: random inputs can't always finish a call.
 *
 *   --runs N       runs per call (default 20)
 *   --shifts N     whole patrol shifts (default 3)
 *   --only ID      just this call
 *   --seed N       first seed (default: today's date, so each night tries new ones)
 *   --json FILE    also write the full results there
 *   --strict       calls that never end fail the run too
 */
import { writeFileSync } from 'node:fs';
import { TIMES_OF_DAY } from '@ci/shared';
import { CHAOS_WARNINGS, chaosCall, chaosShift, seedsFrom, type ChaosResult } from '@ci/sim';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const runs = Number(opt('runs') ?? 20);
const shifts = Number(opt('shifts') ?? 3);
const only = opt('only');
const today = new Date();
const seed0 = Number(
  opt('seed') ?? today.getUTCFullYear() * 10000 + (today.getUTCMonth() + 1) * 100 + today.getUTCDate(),
);
const strict = args.includes('--strict');

const { catalog } = loadContent();
const incidents = catalog.incidents.filter((i) => !only || i.id === only);
const results: ChaosResult[] = [];
const t0 = Date.now();

for (const incident of incidents) {
  const level = catalog.levels[incident.level];
  if (!level) {
    console.log(`! ${incident.id}: no level "${incident.level}"`);
    continue;
  }
  const seeds = seedsFrom(seed0 ^ hash(incident.id), runs);
  // Each call runs at every time of day it allows, in turn.
  const times = incident.when ?? TIMES_OF_DAY;
  const mine = seeds.map((seed, k) =>
    chaosCall(level, incident, { seed, time: times[k % times.length]!, checkDeterminism: k % 5 === 0 }),
  );
  results.push(...mine);
  const ended = mine.filter((r) => r.ended).length;
  const bad = mine.reduce((n, r) => n + r.problems.filter((p) => !CHAOS_WARNINGS.includes(p.kind)).length, 0);
  const grades = tally(mine.map((r) => r.grade ?? '-'));
  console.log(
    `${bad ? '✗' : '✓'} ${incident.id.padEnd(28)} ${ended}/${runs} ended · grades ${grades}${bad ? ` · ${bad} problems` : ''}`,
  );
}
if (!only) {
  const patrol = catalog.levels.neighborhood;
  if (patrol)
    for (const seed of seedsFrom(seed0 ^ 0x5417, shifts)) {
      const r = chaosShift(patrol, catalog.incidents, { seed, checkDeterminism: true });
      results.push(r);
      const bad = r.problems.filter((p) => !CHAOS_WARNINGS.includes(p.kind)).length;
      console.log(
        `${bad ? '✗' : '✓'} ${r.call.padEnd(28)} seed ${seed} · ${r.ended ? 'ended' : 'did not end'} after ${Math.round(r.seconds / 60)} min${bad ? ` · ${bad} problems` : ''}`,
      );
    }
}

const problems = results.flatMap((r) => r.problems);
const failing = problems.filter((p) => strict || !CHAOS_WARNINGS.includes(p.kind));
console.log(`\n${results.length} runs in ${Math.round((Date.now() - t0) / 1000)} s, first seed ${seed0}.`);
const groups = new Map<string, typeof problems>();
for (const p of problems) {
  const k = `${p.kind} · ${p.call} · ${p.detail.slice(0, 120)}`;
  groups.set(k, [...(groups.get(k) ?? []), p]);
}
if (groups.size) {
  console.log('\nProblems (re-run one with --only <call> --seed <seed> --runs 1):');
  for (const [k, ps] of groups)
    console.log(`  ${ps.length}× ${k}\n      e.g. seed ${ps[0]!.seed} at ${ps[0]!.at} s`);
} else console.log('No problems.');
const json = opt('json');
if (json) writeFileSync(json, JSON.stringify({ seed0, results }, null, 1));
process.exit(failing.length ? 1 : 0);

function tally(xs: string[]): string {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m.entries()].map(([k, v]) => `${k}${v}`).join(' ');
}
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
