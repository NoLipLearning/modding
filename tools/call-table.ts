/**
 * The call table (plan W11): every call played by the chaos bot, measured.
 *
 *   npx tsx tools/call-table.ts [--runs 12] [--out FILE.md] [--json FILE]
 *
 * Columns: how many different endings the runs reached, how often a run got stuck (never ended),
 * when the first person spoke (the first thing to react to), the longest silence, and the grades.
 * Runs cycle the suspect through comply, flee, fight and random so the endings get a fair chance.
 * Rows are sorted worst first by a simple score, and the bottom five are marked.
 */
import { writeFileSync } from 'node:fs';
import { TIMES_OF_DAY } from '@ci/shared';
import { chaosCall, seedsFrom, type ChaosResult, type DriverMode } from '@ci/sim';
import { loadContent } from '../packages/server/src/content';

const args = process.argv.slice(2);
const opt = (name: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const runs = Number(opt('runs') ?? 12);
const only = opt('only')?.split(',');
const MODES: DriverMode[] = ['comply', 'flee', 'fight', 'random'];

const { catalog } = loadContent();
const incidents = catalog.incidents.filter((i) => !i.tutorial && (!only || only.includes(i.id)));
type Row = {
  call: string;
  caseCall: boolean;
  endings: number;
  outcomes: string[];
  stuck: number;
  firstTalk: number | null;
  quietest: number;
  grades: string;
  score: number;
};
const rows: Row[] = [];
const all: ChaosResult[] = [];
const median = (xs: number[]) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
};

for (const incident of incidents) {
  const level = catalog.levels[incident.level];
  if (!level) continue;
  const times = incident.when ?? TIMES_OF_DAY;
  const mine = seedsFrom(1207 ^ (incident.id.length * 7919), runs).map((seed, k) =>
    chaosCall(level, incident, {
      seed,
      time: times[k % times.length]!,
      driverMode: MODES[k % MODES.length]!,
      maxSeconds: 5 * 60,
    }),
  );
  all.push(...mine);
  const outcomes = [...new Set(mine.flatMap((r) => (r.outcome ? [r.outcome] : [])))].sort();
  const stuck = mine.filter((r) => !r.ended).length / mine.length;
  const firstTalk = median(mine.flatMap((r) => (r.firstTalk != null ? [Math.round(r.firstTalk)] : [])));
  const quietest = median(mine.map((r) => r.quietest ?? 0)) ?? 0;
  const g = new Map<string, number>();
  for (const r of mine) g.set(r.grade ?? '-', (g.get(r.grade ?? '-') ?? 0) + 1);
  // Lower is worse: few endings, stuck runs, a slow start and long silences all cost.
  const score =
    Math.min(outcomes.length, 5) * 20 -
    stuck * 60 -
    Math.max(0, (firstTalk ?? 60) - 10) -
    Math.max(0, quietest - 45) / 2;
  const row: Row = {
    call: incident.id,
    caseCall: !!incident.case,
    endings: outcomes.length,
    outcomes,
    stuck,
    firstTalk,
    quietest,
    grades: [...g].map(([k, n]) => `${k}${n}`).join(' '),
    score: Math.round(score),
  };
  rows.push(row);
  console.log(
    `${row.call.padEnd(26)} endings ${row.endings} · stuck ${Math.round(stuck * 100)}% · first talk ${firstTalk ?? '-'}s · longest quiet ${quietest}s · ${row.grades}`,
  );
}

rows.sort((a, b) => a.score - b.score);
const md = [
  `# Call table (${runs} bot runs per call, ${new Date().toISOString().slice(0, 10)})`,
  '',
  '| | Call | Endings | Stuck | First talk (s) | Longest quiet (s) | Grades | Score |',
  '|---|---|---|---|---|---|---|---|',
  ...rows.map(
    (r, i) =>
      `| ${i < 5 ? 'bottom 5' : ''} | ${r.call}${r.caseCall ? ' (case)' : ''} | ${r.endings}: ${r.outcomes.join(', ')} | ${Math.round(r.stuck * 100)}% | ${r.firstTalk ?? '-'} | ${r.quietest} | ${r.grades} | ${r.score} |`,
  ),
].join('\n');
const out = opt('out');
if (out) writeFileSync(out, `${md}\n`);
const json = opt('json');
if (json) writeFileSync(json, JSON.stringify({ rows, runs: all }, null, 1));
console.log(
  `\nBottom five: ${rows
    .slice(0, 5)
    .map((r) => r.call)
    .join(', ')}`,
);
