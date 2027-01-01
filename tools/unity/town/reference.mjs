/* global Buffer */
// The browser game's own town, written down for compare.mjs.
// node tools/unity/town/reference.mjs OUT [what...]   what: neighborhood:night, neighborhood:day, set:stool:0 (the first way in sets.json), small:hillside (what lies in the street)...
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { load } from '../play/load.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const [out, ...wanted] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
// three.js throws the dice for the name of every object it makes. The C# town has no such names, so they get dice of their own.
const page = `${out}/reference-${process.pid}.js`;
/** The game's own page, just opened: what one piece leaves behind in its caches is not there for the next. */
const open = () =>
  load(`${here}/referencePage.ts`, page, (code) =>
    code.replace(
      /(function generateUUID\d*\(\) \{)([\s\S]*?\n {2}\})/,
      (_, head, body) =>
        head +
        body.replaceAll(
          'Math.random()',
          '((globalThis.named = ((globalThis.named ?? 1) * 48271) % 2147483647) / 2147483647)',
        ),
    ),
  );
let { town } = await open();
const levels = Object.fromEntries(
  readdirSync(`${root}/content/levels`).filter((f) => f.endsWith('.json')).map((f) => [f.slice(0, -5), JSON.parse(readFileSync(`${root}/content/levels/${f}`, 'utf8'))]), // prettier-ignore
);
for (const [id, raw] of Object.entries(levels)) writeFileSync(`${out}/level-${id}.json`, town.levelJson(raw));
const all = wanted.length ? wanted : Object.keys(levels).map((id) => `${id}:own`);
const params = JSON.parse(readFileSync(`${here}/sets.json`, 'utf8'));
const states = JSON.parse(readFileSync(`${here}/states.json`, 'utf8'));
for (const f of ['sets.json', 'states.json', 'small.json']) copyFileSync(`${here}/${f}`, `${out}/${f}`);
let used = false;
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
  if (first === 'set' && used) ({ town } = await open());
  used = true;
  const told =
    first === 'small'
      ? await town.build('small', readFileSync(`${out}/level-${rest[0]}.json`, 'utf8'), JSON.parse(readFileSync(`${here}/small.json`, 'utf8')), { floats }) // prettier-ignore
      : first === 'set'
      ? await town.build(what, JSON.stringify(params[rest[0]]?.[Number(rest[1] ?? 0)] ?? {}), states[rest[0]] ?? [], { floats }) // prettier-ignore
      : await town.build(`level:${rest.join(':')}`, readFileSync(`${out}/level-${first}.json`, 'utf8'), [0, 3.7], { floats }); // prettier-ignore
  const name = what.replace(/[:/%]/g, '_');
  if (first === 'small') writeFileSync(`${out}/${name}.solids.json`, told.pop());
  for (let i = 0; existsSync(`${out}/${name}.${i}.json`); i++) rmSync(`${out}/${name}.${i}.json`);
  told.forEach((t, i) => writeFileSync(`${out}/${name}.${i}.json`, t));
  writeFileSync(`${out}/${name}.bin`, Buffer.concat(parts));
  console.log(what, `${Date.now() - began} ms`, `${told.length} moments`, `${at} numbers`);
}
rmSync(page);
