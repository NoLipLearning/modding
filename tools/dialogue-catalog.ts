/** Enumerate script combinations outside the game. No speech model or network dependency. */
import { writeFileSync } from 'node:fs';
import { lineKey } from '../packages/shared/src/index';
import { TRAITS } from '../packages/sim/src/brain';
import { continuations, fullTopics } from '../packages/sim/src/dialogue/checkin';
import {
  bodies,
  canLead,
  fitsReply,
  inquiries,
  questions,
  repair,
  smallTalk,
  styles,
} from '../packages/sim/src/dialogue/personal';
export function* additions() {
  for (const [action, pair] of Object.entries(questions))
    yield { topic: 'Officer', role: 'officer', action, style: 'plain', text: pair[1], owner: 'officer' };
  for (const [action, lines] of Object.entries(repair))
    for (const text of lines)
      yield { topic: 'Recall', role: 'driver', action, style: 'plain', text, owner: 'shared' };
  for (const style of TRAITS)
    for (const [action, lines] of Object.entries(smallTalk[style]))
      for (const text of lines)
        yield { topic: 'Chat', role: 'driver', action, style, text, owner: 'general' };
  const labels = new Map(
    Object.entries(fullTopics).flatMap(([role, topics]) => topics.map((t) => [t.label, role] as const)),
  );
  for (const t of continuations) labels.set(t.label, t.personality);
  for (const [topic, owner] of labels)
    for (const action of inquiries) {
      for (const text of bodies[topic]![action]) {
        const row = { topic, role: 'driver', action, owner };
        yield { ...row, style: 'plain', text };
        for (const style of TRAITS)
          if (canLead(topic, style)) {
            for (const opener of styles[action][style])
              if (fitsReply(opener, text)) yield { ...row, style, text: opener + ' ' + text };
          }
      }
    }
}
if (process.argv[1]?.endsWith('dialogue-catalog.ts')) {
  const path = process.argv[2] ?? 'dialogue-catalog.json';
  const rows = Array.from(additions(), (r) => ({ ...r, key: lineKey(r.text) }));
  const ids = new Set(rows.map((r) => r.role + '/' + r.key));
  const texts = new Set(rows.map((r) => r.text));
  console.log({ entries: rows.length, keys: ids.size, uniqueText: texts.size });
  if (ids.size !== rows.length) {
    const seen = new Set<string>();
    for (const row of rows) {
      if (seen.has(row.key)) console.error(row.key, row.text);
      seen.add(row.key);
    }
    throw Error('Repeated line keys');
  }
  writeFileSync(path, JSON.stringify(rows));
}
