/**
 * Puts what a call says for the first time on the recording list: `npx tsx tools/queue-lines.ts bar-fight`.
 * Reads the call's scenes, its `crew` lines and the lines in the game's own code, and adds each one that has no clip and is on no list yet to
 * content/voices (lines.json, LINES.md, waiting.json) and to the studio's next batch. Safe to run again.
 * The whole listing, replies made up while playing included, is still `npm run voices` (slow).
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildCatalog, IncidentSchema, lineKey } from '../packages/shared/src/index';
import { spokenInCode } from './spoken';
import { contentFolder } from '../packages/sim/test/content';

type Line = { voice: string; key: string; text: string; slots?: string[] };
const read = <T>(p: string): T => JSON.parse(readFileSync(p, 'utf8')) as T;
const write = (p: string, x: unknown, end = '\n') => writeFileSync(p, JSON.stringify(x, null, 1) + end);
const V = 'content/voices/';
const BATCH = 'tools/voice-studio/next-batch.json';

const id = process.argv[2]!;
// A Real Call is named by its id, `real-in-use`, and its file is `content/real/in-use.json`.
const real = `content/real/${id.replace(/^real-/, '')}.json`;
// An ordinary call leaves out what every call has in common, so it is read the way the game reads it.
const inc = existsSync(real)
  ? IncidentSchema.parse(read(real))
  : buildCatalog(contentFolder('levels'), contentFolder('incidents')).incidents.find((i) => i.id === id)!;
const lines = read<Line[]>(`${V}lines.json`);
const waiting = read<string[]>(`${V}waiting.json`);
const clips = JSON.stringify(read(`packages/client/public/voice/index.json`));
const cast = readFileSync('tools/voice-studio/voices.json', 'utf8');
const batch = read<{ lines: { call: string; who: string; k: string; t: string }[] }>(BATCH);
let md = readFileSync(`${V}LINES.md`, 'utf8');

const said: [string, string, boolean?][] = [];
const add = (who: string, words: unknown) => {
  for (const t of [words].flat() as string[])
    if (typeof t === 'string' && !t.includes('{')) said.push([who, t]);
};
for (const s of inc.scenes ?? []) {
  for (const n of s.nodes) {
    for (const st of n.steps) if ('say' in st) add(st.who, st.say);
    for (const c of n.fork?.choices ?? []) {
      if (c.say) add('officer', c.say);
      // What the person says as the second, third and fourth officer take hold (sim `heave.ts`).
      if (c.together) add(s.with ?? 'driver', c.together);
    }
  }
  if (s.away) add(s.with ?? 'driver', s.away.lines);
}
for (const s of inc.crew?.sneaks ?? []) {
  add(s.who, s.caught);
  if (s.gone) add(s.gone.who, s.gone.text);
}

// Lines written in the game's own code are anybody's, so they go under the shared voices.
// (The medics and the fire crew have voices, and a list, of their own.)
if (!existsSync(real))
  for (const l of spokenInCode('packages/sim/src'))
    if (['officer', 'dispatch', 'driver', 'civilian'].includes(l.voice)) said.push([l.voice, l.text, true]);

let fresh = 0;
for (const [who, text, shared] of said) {
  const voice = ['officer', 'dispatch', 'driver'].includes(who)
    ? who
    : /^extra\d$/.test(who)
      ? 'driver'
      : 'civilian';
  // Somebody without a voice of their own talks in the shared one.
  const own = !shared && (voice === 'driver' || (voice === 'civilian' && cast.includes(`"b-${id}-${who}"`)));
  const key = lineKey(text);
  const full = `${voice}/${key}`;
  const slot = own ? `${id}/${who}` : undefined;
  // A Real Call's lines are only on the studio's list: what has a clip, or is on it already, is left alone.
  if (existsSync(real)) {
    const mine = who === 'unit14' ? who : voice === 'driver' ? `s-${id}` : `b-${id}-${who}`;
    const who_ = cast.includes(`"${mine}"`) || batch.lines.some((l) => l.who === mine) ? mine : voice;
    const known = clips.includes(key) || batch.lines.some((l) => l.k === full && l.who === who_);
    if (!known) batch.lines.unshift({ call: id, who: who_, k: full, t: text });
    if (!known) fresh++;
    continue;
  }
  const have = lines.find((l) => l.voice === voice && l.key === key);
  if (have) {
    if (slot && have.slots && !have.slots.includes(slot)) have.slots.push(slot);
  } else {
    fresh++;
    let i = lines.findIndex((l) => l.voice === voice && l.key > key);
    if (i < 0) i = lines.findLastIndex((l) => l.voice === voice) + 1;
    lines.splice(i, 0, { voice, key, text, ...(slot ? { slots: [slot] } : {}) });
    if (!clips.includes(full) && !waiting.includes(full)) waiting.push(full);
    const from = md.indexOf(`## ${voice} (`);
    const next = md.indexOf('\n## ', from + 1);
    const part = md.slice(from, next < 0 ? undefined : next);
    const rows = part.split('\n');
    const first = rows.findIndex((l) => l.startsWith('|---')) + 1;
    let at = rows.findIndex((l, i) => i >= first && l.startsWith('| ') && l.slice(2).split(' |')[0]! > key);
    if (at < 0) at = rows.findLastIndex((l) => l.startsWith('| ')) + 1;
    rows.splice(at, 0, `| ${key} | ${text} |`);
    rows[0] = rows[0]!.replace(/\d+/, (n) => String(Number(n) + 1));
    md = md.slice(0, from) + rows.join('\n') + (next < 0 ? '' : md.slice(next));
  }
  const by = own ? (voice === 'driver' ? `s-${id}` : `b-${id}-${who}`) : voice;
  if (!have && !batch.lines.some((l) => l.k === full && l.who === by))
    batch.lines.unshift({ call: by === voice ? 'shared' : id, who: by, k: full, t: text });
}
write(`${V}lines.json`, lines);
writeFileSync(`${V}LINES.md`, md);
write(BATCH, batch, readFileSync(BATCH, 'utf8').endsWith('\n') ? '\n' : '');
waiting.sort();
writeFileSync(`${V}waiting.json`, JSON.stringify(waiting, null, 2) + '\n');
console.log(`${said.length} lines on ${id}, ${fresh} of them new`);
