// Fills sets.json with the pieces calls and levels put down and how they ask for them, three ways each at most:
// node tools/unity/town/findSets.mjs KIND...   KIND: also the pieces no content uses, as they are without a word.
import { globSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ways = new Map(process.argv.slice(2).map((kind) => [kind, new Map()]));
// These are for whoever places the piece, not for the piece.
const PLACING = ['model', 'gone', 'rides', 'scale'];
const found = (kind, params = {}) => {
  const p = Object.fromEntries(
    Object.entries(params)
      .filter(([k]) => !PLACING.includes(k))
      .sort(),
  );
  if (!ways.has(kind)) ways.set(kind, new Map());
  ways.get(kind).set(JSON.stringify(p), p);
};
const look = (o, name) => {
  if (!o || typeof o !== 'object') return;
  if (o.kind === 'set' && o.params) found(o.params.model, o.params);
  if (name === 'pieces' && typeof o.kind === 'string' && o.at) found(o.kind, o.params);
  for (const [k, v] of Object.entries(o)) look(v, Array.isArray(o) ? name : k);
};
for (const f of globSync(`${here}/../../../content/**/*.json`).sort())
  look(JSON.parse(readFileSync(f, 'utf8')));

/** Those that say most that the ones before did not. */
const varied = (all) => {
  const [said, out] = [new Set(), []];
  const words = (p) => Object.entries(p).flatMap(([k, v]) => [`${k}`, `${k}=${v}`]);
  const fresh = (p) => words(p).filter((w) => !said.has(w)).length;
  while (out.length < 3 && all.length) {
    const p = all.reduce((a, b) => (fresh(b) > fresh(a) ? b : a));
    all.splice(all.indexOf(p), 1);
    words(p).forEach((w) => said.add(w));
    out.push(p);
  }
  return out.length ? out : [{}];
};
const lines = [...ways].sort(([a], [b]) => (a < b ? -1 : 1)).map(([kind, w]) => `  ${JSON.stringify(kind)}: ${JSON.stringify(varied([...w.values()]))}`); // prettier-ignore
writeFileSync(`${here}/sets.json`, `{\n${lines.join(',\n')}\n}\n`);
