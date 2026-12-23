/**
 * Reads a call's scenes out as a script, and says what is wrong with them (docs/scenes.md).
 *
 *   npm run scene -- <call id>          every part of each scene, in reading order
 *   npm run scene -- <call id> --all    every way through, from start to finish
 *   npm run scene                       checks the scenes of every call, and lists them
 */
import { readdirSync, readFileSync } from 'node:fs';
import {
  estimateLineSeconds,
  fillText,
  IncidentSchema,
  isSituation,
  isWalkOnPool,
  sceneExits,
  type SceneNode,
  type SceneScript,
  type SceneStep,
} from '../packages/shared/src/index';
import { assembleSituation, SituationSchema } from '../packages/shared/src/generator';

type Raw = Record<string, unknown>;
const load = (folder: string): { file: string; raw: Raw }[] =>
  readdirSync(new URL(`../content/${folder}/`, import.meta.url))
    .filter((f) => f.endsWith('.json'))
    .map((f) => ({
      file: `content/${folder}/${f}`,
      raw: JSON.parse(readFileSync(new URL(`../content/${folder}/${f}`, import.meta.url), 'utf8')) as Raw,
    }));

const files = [...load('incidents'), ...load('real')].filter((x) => !isWalkOnPool(x.raw));
const parse = ({ raw }: { raw: Raw }): ReturnType<typeof IncidentSchema.safeParse> => {
  if (!isSituation(raw)) return IncidentSchema.safeParse(raw);
  const base = parse(files.find((x) => x.raw.id === raw.base)!);
  if (!base.success) return base;
  return IncidentSchema.safeParse(assembleSituation(base.data, SituationSchema.parse(raw)));
};

const cond = (c: string | string[] | undefined) =>
  c === undefined ? '' : `  [if ${[c].flat().join(' and ')}]`;
const words = (say: string | string[]) => [say].flat().join('  /  ');

function stepText(st: SceneStep): string {
  if ('say' in st) {
    const gap =
      st.over !== undefined
        ? `(over the last ${st.over}s) `
        : st.gap === undefined
          ? ''
          : st.gap === 0
            ? '(cuts in) '
            : st.gap >= 1
              ? `(${st.gap}s) `
              : '';
    return `${st.who.toUpperCase().padEnd(10)} ${gap}${words(st.say)}${cond(st.if)}`;
  }
  const what =
    'wait' in st
      ? `${st.wait}s of nothing`
      : Object.entries(st)
          .filter(([k]) => k !== 'if' && k !== 'to')
          .map(([k, v]) =>
            v && typeof v === 'object'
              ? `(${Object.values(v as object)
                  .filter((x) => x !== null)
                  .join(' ')})`
              : `${k}: ${String(v)}`,
          )
          .join(', ');
  return `           - ${what}${cond(st.if)}`;
}
const seconds = (n: SceneNode) =>
  n.steps.reduce(
    (t, st) =>
      t +
      ('say' in st
        ? (st.over !== undefined ? -st.over : (st.gap ?? 0.35)) + estimateLineSeconds([st.say].flat()[0]!)
        : 'wait' in st
          ? st.wait
          : 0),
    0,
  );

function part(n: SceneNode, own = true): string[] {
  const out = [...(own ? [``, `  == ${n.id}`] : []), ...n.steps.map((s) => `  ${stepText(s)}`)];
  if (!own) return out;
  for (const c of n.fork?.choices ?? [])
    out.push(
      `    > ${c.label}${c.cmd ? ` (${c.cmd})` : ''}: ${c.say ? `"${c.say}"` : 'says nothing'} -> ${c.next}${cond(c.if)}`,
    );
  if (n.fork?.silence) out.push(`    > (${n.fork.silence.after}s of silence) -> ${n.fork.silence.next}`);
  if (n.next) out.push(`    -> ${n.next}`);
  for (const b of n.branch ?? []) out.push(`    -> ${b.next}${cond(b.if) || '  [otherwise]'}`);
  if (n.random) out.push(`    -> one of ${n.random.join(', ')}`);
  if (n.end !== undefined) out.push(`    THE CALL ENDS${n.reason ? ` (${n.reason})` : ''}`);
  if (n.done) out.push('    THE SCENE IS OVER, the call goes on');
  return out;
}

/** Every way through, as the parts passed and what was chosen between them. */
function ways(s: SceneScript): { n: SceneNode; by: string }[][] {
  const out: { n: SceneNode; by: string }[][] = [];
  const walk = (id: string, by: string, trail: { n: SceneNode; by: string }[]): void => {
    const n = s.nodes.find((x) => x.id === id)!;
    if (out.length >= 200 || trail.filter((x) => x.n === n).length > 1) return;
    const here = [...trail, { n, by }];
    if (!sceneExits(n).length) return void out.push(here);
    for (const c of n.fork?.choices ?? []) walk(c.next, c.say ? `OFFICER    ${c.say}` : `(${c.label})`, here);
    if (n.fork?.silence) walk(n.fork.silence.next, '(says nothing)', here);
    for (const x of [n.next, ...(n.branch ?? []).map((b) => b.next), ...(n.random ?? [])])
      if (x) walk(x, '', here);
  };
  walk(s.start, '', []);
  return out;
}

const [id, flag] = process.argv.slice(2);
let bad = 0;
for (const f of files) {
  if (id ? f.raw.id !== id : !f.raw.scenes) continue;
  const got = parse(f);
  console.log(`${f.file}  (${String(f.raw.id)})`);
  if (!got.success) {
    bad++;
    for (const i of got.error.issues) console.log(`  WRONG ${i.path.join('.')}: ${i.message}`);
    continue;
  }
  const inc = got.data;
  if (!inc.scenes) console.log('  no scenes');
  for (const s of inc.scenes ?? []) {
    const all = ways(s);
    const times = all.map((w) => w.reduce((t, x) => t + seconds(x.n), 0));
    console.log(
      `  ${s.id}: ${all.length} ways through, ${Math.round(Math.min(...times))} to ${Math.round(Math.max(...times))} seconds${cond(s.if)}`,
    );
    if (!id) continue;
    const lines =
      flag === '--all'
        ? all.flatMap((w, i) => [
            '',
            `  --- way ${i + 1}`,
            ...w.flatMap((x) => [...(x.by ? [`  ${x.by}`] : []), ...part(x.n, false)]),
          ])
        : [
            ...s.nodes.flatMap((n) => part(n)),
            '',
            ...Object.entries(s.orders ?? {}).map(([o, n]) => `  ordered "${o}" -> ${n}`),
            ...(s.away?.lines ?? []).map((l) => `  walked off: ${l}`),
            ...(s.close?.lines ?? []).map((l) => `  too close: ${l}`),
            ...Object.entries(s.broken ?? {}).flatMap(([c, ls]) =>
              ls!.map((l) => `  cut short (${c}): ${l}`),
            ),
          ];
    // {words} are filled with the first of what the call can roll.
    const vars = Object.fromEntries(Object.entries(inc.story?.vars ?? {}).map(([k, v]) => [k, v[0]!]));
    console.log(lines.map((l) => fillText(l, vars)).join('\n'));
  }
}
if (bad) process.exitCode = 1;
