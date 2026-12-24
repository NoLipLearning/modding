import { appendFileSync } from 'node:fs';
import { PERSONAS, play } from '../packages/sim/qa/personas';
import { buildCatalog } from '@ci/shared';
import { CATALOG, contentFolder } from '../packages/sim/test/content';

/**
 * Awkward players on every call, and whether the review tells the truth about it.
 * `node --import tsx tools/personas.ts [part of persona] [part of call] [out.jsonl] [comply|fight|flee]`
 */
const [who = '', call = '', out, mode = 'comply'] = process.argv.slice(2);
const seen = new Map<string, string[]>();
let n = 0;
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real')).incidents;
for (const inc of [...CATALOG.incidents, ...REAL].filter((i) => !i.tutorial && i.id.includes(call)))
  for (const p of Object.keys(PERSONAS).filter((k) => k.includes(who))) {
    n++;
    const name = `${inc.id} / ${p} / ${mode}`;
    try {
      const r = play(inc, p, { driverMode: mode as 'comply' });
      for (const b of r.bad) seen.set(b, [...(seen.get(b) ?? []), name]);
      const { items, outcome, grade, verdict, truth, ia, objectives } = r.review;
      if (out)
        appendFileSync(
          out,
          JSON.stringify({ name, t: Math.round(r.w.t), end: r.w.mission.endReason, state: r.w.driver.state, hp: Math.round(r.w.driver.hp), outcome, grade, verdict: verdict.text, truth: truth.text, paper: r.paper, ia: ia?.consequence, fates: ia?.fates, objectives: objectives.map((o) => `${o.status}: ${o.text}`), items, bad: r.bad }) + '\n', // prettier-ignore
        );
    } catch (e) {
      const b = `threw ${String(e).split('\n')[0]}`;
      seen.set(b, [...(seen.get(b) ?? []), name]);
    }
  }
console.log(`${n} calls played, ${seen.size} kinds of trouble`);
for (const [b, all] of [...seen].sort((a, c) => c[1].length - a[1].length))
  console.log(`${all.length}x ${b}\n     ${all.slice(0, 3).join('; ')}`);
