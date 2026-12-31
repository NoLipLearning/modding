// The browser game's own town, written down for compare.mjs.
// node tools/unity/town/reference.mjs OUT [what...]   what: neighborhood:night, neighborhood:day, set:stool...
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const [out, ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// three.js throws the dice for the name of every object it makes. The C# town has no such names, so they get dice of their own.
const box = await load(`${here}/referencePage.ts`, `${out}/reference.js`, (code) =>
  code.replace(/(function generateUUID\d*\(\) \{)([\s\S]*?\n  \})/, (_, head, body) => head + body.replaceAll('Math.random()', '((globalThis.named = ((globalThis.named ?? 1) * 48271) % 2147483647) / 2147483647)')),
);
const { town } = box;
const levels = Object.fromEntries(
  readdirSync(`${root}/content/levels`).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`${root}/content/levels/${f}`, 'utf8'))]), // prettier-ignore
);
for (const [id, raw] of Object.entries(levels)) writeFileSync(`${out}/level-${id}.json`, town.levelJson(raw));
const all = wanted.length ? wanted : Object.keys(levels).map((id) => `${id}:own`);
const params = JSON.parse(readFileSync(`${here}/sets.json`, 'utf8'));
for (const what of all) {
  const began = Date.now();
  const [first, ...rest] = what.split(':');
  const parts = [];
  let at = 0;
  const floats = (list) => {
    const b = Buffer.from(Float32Array.from(list).buffer);
    parts.push(b);
    at += b.length / 4;
    return [at - b.length / 4, b.length / 4];
  };
  const told =
    first === 'set'
      ? await town.build(what, JSON.stringify(params[rest[0]]?.[Number(rest[1] ?? 0)] ?? {}), [0], { floats })
      : await town.build(`level:${rest.join(':')}`, readFileSync(`${out}/level-${first}.json`, 'utf8'), [0, 3.7], { floats }); // prettier-ignore
  const name = what.replace(/[:/%]/g, '_');
  told.forEach((t, i) => writeFileSync(`${out}/${name}.${i}.json`, t));
  writeFileSync(`${out}/${name}.bin`, Buffer.concat(parts));
  console.log(what, `${Date.now() - began} ms`, `${at} numbers`);
}
