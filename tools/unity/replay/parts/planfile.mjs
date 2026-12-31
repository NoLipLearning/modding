// Reading and writing level files: every file of the game, levels made up from the schema itself (so every field there is
// comes by) and thousands of broken ones.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { URL } from 'node:url';
import { LevelSchema, loadLevel, saveLevel } from '@ci/shared';
import { pinned, put } from '../kit.mjs';
pinned('shared/src/level.ts', 'shared/src/schemas.ts', 'shared/src/interior.ts');

let seed = 12345;
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 5) / 2 ** 27);
const int = (n) => Math.floor(rnd() * n);
const of = (l) => l[int(l.length)];

/** Does what the editor does with a file: load, save. `text` whole where it is short, else its fingerprint. */
function through(raw) {
  try {
    const text = saveLevel(loadLevel(JSON.parse(raw)));
    return {
      ok: true,
      sha: createHash('sha256').update(text).digest('hex'),
      ...(text.length < 3000 ? { text } : {}),
    };
  } catch (e) {
    return { ok: false, says: e.message.split('\n')[0] };
  }
}

const met = new Set();
/** A value the schema likes. */
function make(z, at = '') {
  const d = z._zod.def;
  met.add(at);
  if (d.type === 'optional') return make(d.innerType, at);
  if (d.type === 'object') {
    const o = {};
    const names = Object.entries(d.shape);
    if (rnd() < 0.5) names.reverse();
    for (const [k, v] of names)
      if (v._zod.def.type !== 'optional' || rnd() < 0.7) o[k] = make(v, `${at}/${k}`);
    if (d.catchall && d.catchall._zod.def.type !== 'never')
      for (const k of ['a', '12', '3', 'zed']) if (rnd() < 0.5) o[k] = make(d.catchall, at + '/*');
    if (rnd() < 0.1 && !d.catchall) o.nobodyKnows = int(9);
    // A wall that runs along X or Z, mostly.
    if (o.from && o.to && rnd() < 0.97) o.to.x = o.from.x;
    if (o.heights && rnd() < 0.8) o.heights = o.heights.map((r) => [...r, 0, 0, 0].slice(0, 3));
    return o;
  }
  const checks = (d.checks ?? []).map((c) => c._zod.def);
  if (d.type === 'array')
    return Array.from(
      { length: Math.max(checks.find((c) => c.check === 'min_length')?.minimum ?? 0, int(3)) },
      () => make(d.element, at + '/#'),
    );
  if (d.type === 'tuple') return d.items.map((x) => make(x, at + '/#'));
  if (d.type === 'record')
    return Object.fromEntries(
      ['b', '7', 'a b', 'é"\\\n'].slice(int(3)).map((k) => [k, make(d.valueType, at + '/*')]),
    );
  if (d.type === 'enum') return of(Object.values(d.entries));
  if (d.type === 'literal') return d.values[0];
  if (d.type === 'union') return make(of(d.options), at);
  if (d.type === 'boolean') return rnd() < 0.5;
  if (d.type === 'unknown') return of([1, 'x', null, true, [1, { q: -0.00000001 }], { deep: 0.123456789 }]);
  if (d.type === 'string')
    return checks.some((c) => c.format === 'regex') || d.pattern
      ? of(['#12abEF', '#000000'])
      : of(['', 'a', 'Café "x"\n', '\u2028 ok']);
  if (d.type === 'number') {
    const low = checks.find((c) => c.check === 'greater_than');
    const high = checks.find((c) => c.check === 'less_than');
    const whole = d.format === 'safeint' || checks.some((c) => c.format === 'safeint');
    if (high && !whole) return rnd();
    if (whole) return 1 + int(250);
    return (low ? 0.001 : -50) + of([int(100), rnd() * 100, 0, 1234567.8912345, rnd() * 1e-5]);
  }
  throw Error('A kind of schema this test does not know: ' + d.type);
}

const spots = (v, at = []) =>
  v && typeof v === 'object' ? [at, ...Object.keys(v).flatMap((k) => spots(v[k], [...at, k]))] : [at];
/** Breaks one thing, or changes it a little. */
function spoil(level) {
  const all = spots(level).filter((a) => a.length);
  const at = of(all);
  let o = level;
  for (const k of at.slice(0, -1)) o = o[k];
  const k = at.at(-1);
  const how = int(5);
  if (how === 0 && Array.isArray(o)) o.splice(k, 1);
  else if (how === 0) delete o[k];
  else if (how === 1)
    o[k] = of([
      null,
      'text',
      -1,
      0,
      1.5,
      {},
      [],
      true,
      '#12345g',
      0x1000000,
      1e300,
      2 ** 60,
      [1],
      { x: 1, z: 2 },
    ]);
  else if (how === 2 && typeof o[k] === 'number') o[k] = -o[k];
  else if (how === 3 && typeof o[k] === 'string') o[k] += 'x';
  else if (!Array.isArray(o)) o['extra' + int(3)] = of([1, { x: 0, y: 0, z: 0 }]);
}

for (const f of readdirSync(new URL('../../../../content/levels/', import.meta.url)).sort()) {
  const raw = readFileSync(new URL('../../../../content/levels/' + f, import.meta.url), 'utf8');
  put(f, raw, through(raw));
}
let fine = 0;
const cases = 4000;
for (let i = 0; i < cases; i++) {
  const level = make(LevelSchema);
  if (rnd() < 0.2) delete level.version;
  if (i % 2) spoil(level);
  const raw = i % 500 === 499 ? of(['[]', 'null', '5', '{}', '"x"']) : JSON.stringify(level);
  const out = through(raw);
  fine += out.ok;
  put('made ' + i, raw, out);
}
console.log(`${met.size} places in the schema filled, ${fine} of ${cases} made-up files are good ones`);
