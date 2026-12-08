/**
 * Plan 13 step 12, the danger table: `npm run danger` (or `npm run danger -- --runs 10`).
 * The careful rookie and the rampage bot (shoots the suspect on sight) play every everyday call on
 * the same seeds. It prints how often the officer went down and how long the call took. The aim:
 * careful play downed about 1 call in 15, rampage about 1 in 5, and rampage still the faster.
 *
 *   --runs N     seeds per call (default 3)
 *   --only LIST  only these call ids, comma separated
 */
import { balanceCall, seedsFrom, type BalanceResult, type BotStyle } from '@ci/sim';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const runs = Number(opt('runs') ?? 3);
const only = opt('only')?.split(',');
const { catalog } = loadContent();
const incidents = catalog.incidents.filter(
  (i) => !i.tutorial && i.site?.kind !== 'crashSite' && (!only || only.includes(i.id)),
);
const styles: BotStyle[] = ['careful', 'rampage'];
const all: BalanceResult[] = [];
const t0 = Date.now();
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);

console.log(
  `${'call'.padEnd(28)} ${'careful down'.padStart(12)} ${'rampage down'.padStart(12)} ${'careful s'.padStart(9)} ${'rampage s'.padStart(9)}`,
);
for (const inc of incidents) {
  const level = catalog.levels[inc.level];
  if (!level) continue;
  const seeds = seedsFrom(hash(inc.id), runs);
  const row = styles.map((style) => {
    const rs = seeds.map((seed) => balanceCall(level, inc, { seed, style }));
    all.push(...rs);
    return { down: rs.filter((r) => r.downed).length, secs: avg(rs.map((r) => r.secs)) };
  });
  console.log(
    `${inc.id.padEnd(28)} ${`${row[0]!.down}/${runs}`.padStart(12)} ${`${row[1]!.down}/${runs}`.padStart(12)} ${row[0]!.secs.toFixed(0).padStart(9)} ${row[1]!.secs.toFixed(0).padStart(9)}`,
  );
}
for (const style of styles) {
  const pool = all.filter((r) => r.style === style);
  const down = pool.filter((r) => r.downed).length;
  console.log(
    `\n${style}: downed ${down}/${pool.length} (1 in ${down ? (pool.length / down).toFixed(1) : '-'}), average ${avg(pool.map((r) => r.secs)).toFixed(0)} s, score ${avg(pool.map((r) => r.raw)).toFixed(0)}`,
  );
}
console.log(`\n${all.length} calls in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
