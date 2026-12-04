/**
 * The content table (places-and-calls plan, step P1): one row per call, measured against the depth
 * rules, so it is easy to see which calls are thin.
 *
 *   npm run content                 print the table
 *   npm run content -- --out FILE   also write it as Markdown to FILE
 *
 * Columns: the call it builds on, the place kind, the times it runs, its twists, the endings the
 * review can name, the moods its suspect can be in, lines with no voice clip, and lines it took from
 * the call it builds on (a "leaked" line the new call did not write itself).
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildCatalog, callDepth, DEPTH_BAR, lineKey, type CallDepth } from '../packages/shared/src/index';

const folder = (name: string): unknown[] =>
  readdirSync(join('content', name))
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(join('content', name, f), 'utf8')) as unknown);

const incidentFiles = folder('incidents');
const catalog = buildCatalog(folder('levels'), incidentFiles);
const bases = new Map<string, string>();
// Walk-ons (content/incidents/walk-ons.json) can join any call; their lines aren't the call's own.
const walkOnIds = new Set<string>();
for (const raw of incidentFiles) {
  const r = raw as { id?: string; base?: unknown; walkOns?: { id: string }[] };
  if (r.id && typeof r.base === 'string') bases.set(r.id, r.base);
  for (const w of r.walkOns ?? []) walkOnIds.add(w.id);
}

// Voice clips on disk, by line key (any voice).
const idx = 'packages/client/public/voice/index.json';
const clipKeys = new Set(
  existsSync(idx)
    ? Object.keys((JSON.parse(readFileSync(idx, 'utf8')) as { clips: Record<string, string> }).clips).map(
        (k) => k.slice(k.indexOf('/') + 1),
      )
    : [],
);

type Row = CallDepth & { unvoiced: string[]; leaked: string[] };
const depth = new Map<string, CallDepth>();
for (const inc of catalog.incidents)
  depth.set(
    inc.id,
    callDepth({
      ...inc,
      base: bases.get(inc.id),
      civilians: inc.civilians?.filter((c) => !walkOnIds.has(c.id)),
    }),
  );

const rows: Row[] = [];
for (const inc of catalog.incidents) {
  if (inc.tutorial) continue;
  const d = depth.get(inc.id)!;
  const unvoiced = [...new Set(d.lines)].filter((l) => !l.includes('{') && !clipKeys.has(lineKey(l)));
  const baseLines = d.base ? new Set(depth.get(d.base)?.lines ?? []) : new Set<string>();
  const leaked = [...new Set(d.lines)].filter((l) => baseLines.has(l));
  rows.push({ ...d, unvoiced, leaked });
}

const cell = (s: string) => s.replace(/\|/g, '/');
const out: string[] = [
  '# Content table',
  '',
  `Made by \`npm run content\` on ${new Date().toISOString().slice(0, 10)}. One row per call (the ride-along is left out).`,
  '',
  `The depth bar: at least ${DEPTH_BAR.endings} endings the review names differently, at least ${DEPTH_BAR.twists} twists, all ${DEPTH_BAR.moods} moods possible, no line said twice in one call. Endings for ordinary calls are worked out from the call's data (who can run, fight, be talked down or need a medic), so they are an estimate; case endings are the case file's own.`,
  '',
  '| Call | Builds on | Place | When | Twists | Endings | Moods | Lines | No clip | From base | Under the bar |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
];
for (const r of rows)
  out.push(
    `| ${cell(r.title)}${r.isCase ? ' (case)' : ''} | ${r.base ?? ''} | ${r.site} | ${r.when.join(', ') || 'any'} | ${r.twists.length}: ${r.twists.join(', ')} | ${r.endings.length}: ${cell(r.endings.join(', '))} | ${r.moods.length === 4 ? 'all 4' : r.moods.join(', ')} | ${new Set(r.lines).size} | ${r.unvoiced.length} | ${r.leaked.length} | ${r.under.join('; ') || 'meets it'} |`,
  );
const under = rows.filter((r) => r.under.length);
out.push('', `**${under.length} of ${rows.length} calls are under the bar.**`, '');
for (const r of under) out.push(`- ${r.title}: ${r.under.join('; ')}`);
const leaky = rows.filter((r) => r.leaked.length);
if (leaky.length) {
  out.push('', '## Lines taken from the base call', '');
  for (const r of leaky)
    out.push(`- ${r.title} (from ${r.base}): ${r.leaked.map((l) => `"${l}"`).join(', ')}`);
}
const repeats = rows.filter((r) => r.repeats.length);
if (repeats.length) {
  out.push('', '## Lines said twice in one call', '');
  for (const r of repeats) out.push(`- ${r.title}: ${r.repeats.map((l) => `"${l}"`).join(', ')}`);
}
const unvoiced = rows.filter((r) => r.unvoiced.length);
if (unvoiced.length) {
  out.push('', '## Lines with no voice clip yet', '');
  for (const r of unvoiced) out.push(`- ${r.title}: ${r.unvoiced.length}`);
}
const md = `${out.join('\n')}\n`;
console.log(md);
const at = process.argv.indexOf('--out');
if (at > 0 && process.argv[at + 1]) writeFileSync(process.argv[at + 1]!, md);
