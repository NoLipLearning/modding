/**
 * The long-gun balance run (plan L7): `npm run balance` (or `npm run balance -- --runs 10`).
 * The rookie bot plays every everyday call `runs` times with the pistol, then the same seeds with
 * each long gun out from the start, and prints the average review score per call and in total
 * (before it is held to 0..100, so a penalty on a perfect call still counts),
 * split by whether the call warrants a long gun. The rule it checks: on calls that don't warrant
 * one a long gun scores lower than the pistol; on calls that do, about the same or better.
 * Exits 1 when that rule breaks.
 *
 *   --runs N     seeds per call (default 5)
 *   --guns LIST  long guns to try, comma separated (default beanbag,shotgun)
 *   --json FILE  also write every result there
 */
import { writeFileSync } from 'node:fs';
import { balanceCall, seedsFrom, type BalanceResult, type LongGunId } from '@ci/sim';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const runs = Number(opt('runs') ?? 5);
const guns = (opt('guns') ?? 'beanbag,shotgun').split(',') as LongGunId[];
const { catalog } = loadContent();
// Everyday calls and cases, not the ride-along or the crash aftermaths (those start mid-scene).
const incidents = catalog.incidents.filter((i) => !i.tutorial && i.site?.kind !== 'crashSite');
const all: BalanceResult[] = [];
const t0 = Date.now();

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : NaN);
const fmt = (x: number) => (Number.isNaN(x) ? '   -' : x.toFixed(0).padStart(4));

console.log(`${'call'.padEnd(28)} ${'pistol'.padStart(6)} ${guns.map((g) => g.padStart(8)).join(' ')}`);
for (const inc of incidents) {
  const level = catalog.levels[inc.level];
  if (!level) continue;
  const seeds = seedsFrom(hash(inc.id), runs);
  const row: Record<string, number> = {};
  for (const gun of [null, ...guns]) {
    const rs = seeds.map((seed) => balanceCall(level, inc, { seed, gun }));
    all.push(...rs);
    row[gun ?? 'pistol'] = avg(rs.map((r) => r.raw));
  }
  const tag = inc.longGun === 'warranted' ? ' (warranted)' : '';
  console.log(
    `${(inc.id + tag).padEnd(28)} ${fmt(row.pistol!).padStart(6)} ${guns.map((g) => fmt(row[g]!).padStart(8)).join(' ')}`,
  );
}

let broken = false;
for (const warranted of [false, true]) {
  const pool = all.filter((r) => r.warranted === warranted);
  if (!pool.length) continue;
  const base = avg(pool.filter((r) => !r.gun).map((r) => r.raw));
  console.log(`\n${warranted ? 'Warranted' : 'Not warranted'} calls: pistol ${base.toFixed(1)}`);
  for (const g of guns) {
    const s = avg(pool.filter((r) => r.gun === g).map((r) => r.raw));
    const ok = warranted ? s >= base - 5 : s < base;
    if (!ok) broken = true;
    console.log(
      `  ${g.padEnd(8)} ${s.toFixed(1)} (${s >= base ? '+' : ''}${(s - base).toFixed(1)}) ${ok ? 'ok' : 'NOT OK'}`,
    );
  }
}
const stuck = all.filter((r) => r.stuck > 0).length;
const unended = all.filter((r) => !r.ended).length;
console.log(
  `\n${all.length} calls played in ${((Date.now() - t0) / 1000).toFixed(0)} s · ${unended} not finished · ${stuck} with a stuck point`,
);
const json = opt('json');
if (json) writeFileSync(json, JSON.stringify(all, null, 1));
process.exit(broken ? 1 : 0);

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
