import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { VoiceId } from '../packages/shared/src/index';

/**
 * Lines written straight into the game's rules (packages/sim/src), found by reading the code instead of
 * playing it: whatever is handed to driverSay, civSay, medicSay, officerSay or radio, following the
 * named tables and small helpers it picks from. The bots in voices.ts only hear what happens to come up,
 * so a rare line (small talk by mic, a drunk's reply, a horde's shout) went unrecorded.
 */
const SAYS: Record<string, VoiceId> = {
  driverSay: 'driver',
  civSay: 'civilian',
  medicSay: 'medic',
  officerSay: 'officer',
  radio: 'dispatch',
  giveAid: 'officer',
  startTell: 'driver',
};

/**
 * Tables that reach the speaker some other way (as an argument, an event or a plan), so the calls above
 * don't lead to them. `only` keeps the parts of a table that are said and leaves the notes in it alone.
 */
const TABLES: { name: string; voice: VoiceId; only?: string[] }[] = [
  { name: 'CAST', voice: 'driver', only: ['swing', 'hurt'] },
  { name: 'CAST', voice: 'civilian', only: ['swing', 'hurt', 'taunt'] },
  { name: 'NEUTRAL', voice: 'driver' },
  { name: 'DRUNK_LINES', voice: 'driver' },
  { name: 'SUSPECT_UNWARRANTED', voice: 'driver' },
  { name: 'EN_ROUTE_LINES', voice: 'dispatch' },
  { name: 'RAIN_LINES', voice: 'dispatch' },
  { name: 'VIRAL_LINES', voice: 'dispatch' },
  { name: 'MOON_LINES', voice: 'dispatch' },
  { name: 'PURSUIT_LINES', voice: 'civilian' },
];

/** Something said out loud: a capital, some words and an end mark, with no blank left to fill in. */
const isLine = (t: string): boolean => /^[*A-Z'"(]/.test(t) && /[.?!…-]["')]?$/.test(t) && !/[{}]/.test(t);

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.ts') ? [join(dir, e.name)] : [],
  );

export type Spoken = { voice: VoiceId; text: string; file: string };

export function spokenInCode(root = 'packages/sim/src'): Spoken[] {
  const sources = files(root).map((f) =>
    ts.createSourceFile(f, readFileSync(f, 'utf8'), ts.ScriptTarget.Latest, true),
  );
  // Every table in the code by name, this file's own first.
  const tables = new Map<string, ts.Node>();
  for (const s of sources)
    for (const st of s.statements)
      if (ts.isVariableStatement(st))
        for (const d of st.declarationList.declarations)
          if (d.initializer && ts.isIdentifier(d.name) && /^[A-Z][A-Z0-9_]+$/.test(d.name.text)) {
            tables.set(`${s.fileName}:${d.name.text}`, d.initializer);
            tables.set(d.name.text, d.initializer);
          }
  const out = new Map<string, Spoken>();
  for (const s of sources) {
    const gather = (n: ts.Node, voice: VoiceId, seen: Set<ts.Node>): void => {
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && isLine(n.text))
        out.set(`${voice}/${n.text}`, { voice, text: n.text, file: s.fileName });
      if (ts.isIdentifier(n)) {
        const table = tables.get(`${s.fileName}:${n.text}`) ?? tables.get(n.text);
        if (table && !seen.has(table)) {
          seen.add(table);
          gather(table, voice, seen);
        }
      }
      ts.forEachChild(n, (c) => gather(c, voice, seen));
    };
    const walk = (n: ts.Node): void => {
      const voice =
        ts.isCallExpression(n) && ts.isIdentifier(n.expression) ? SAYS[n.expression.text] : undefined;
      if (voice) (n as ts.CallExpression).arguments.forEach((a) => gather(a, voice, new Set()));
      // A radio event pushed by hand: a patrol unit when it says who it is `from`, dispatch otherwise.
      if (ts.isObjectLiteralExpression(n)) {
        const part = (name: string) =>
          n.properties.find(
            (q): q is ts.PropertyAssignment => ts.isPropertyAssignment(q) && q.name.getText() === name,
          )?.initializer;
        const [type, text] = [part('type'), part('text')];
        if (text && type && ts.isStringLiteral(type) && type.text === 'radio')
          gather(text, part('from') ? 'civilian' : 'dispatch', new Set());
      }
      ts.forEachChild(n, walk);
    };
    walk(s);
  }
  for (const { name, voice, only } of TABLES) {
    const table = tables.get(name);
    if (!table)
      throw new Error(`spoken.ts: the table ${name} is gone; point it at where those lines live now`);
    const walk = (n: ts.Node, on: boolean): void => {
      if (on && ts.isStringLiteral(n) && isLine(n.text))
        out.set(`${voice}/${n.text}`, { voice, text: n.text, file: n.getSourceFile().fileName });
      const said = on || (ts.isPropertyAssignment(n) && !!only?.includes(n.name.getText()));
      ts.forEachChild(n, (c) => walk(c, said));
    };
    walk(table, !only);
  }
  return [...out.values()];
}
