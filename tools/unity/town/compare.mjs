// Lays the C# town beside the browser's, thing by thing: node tools/unity/town/compare.mjs REFERENCE OURS what...
import { existsSync, readFileSync } from 'node:fs';
const [ref, our, ...all] = process.argv.slice(2);
const read = (dir, name, i) => JSON.parse(readFileSync(`${dir}/${name}.${i}.json`, 'utf8'));
const numbers = (dir, name) => { const b = readFileSync(`${dir}/${name}.bin`); return new Float32Array(b.buffer, b.byteOffset, b.length / 4); };
let failed = 0;
// What the town only leaves room for: the cars, which the car models put in.
const ELSEWHERE = 'a car goes here';
for (const what of all) {
  const name = what.replace(/[:/%]/g, '_');
  const wrong = new Map();
  const say = (kind, where, a, b) => { const w = wrong.get(kind) ?? { n: 0, first: `${where}: ${JSON.stringify(a)?.slice(0, 160)} is ${JSON.stringify(b)?.slice(0, 160)}` }; w.n++; wrong.set(kind, w); };
  /** Words with numbers in them, such as a colour: the numbers may differ in what neither can show. */
  const wordy = (a, b, by) => {
    const n = /-?\d+(\.\d+)?(e-?\d+)?/g;
    const [x, y] = [a.match(n) ?? [], b.match(n) ?? []];
    return a.replace(n, '#') === b.replace(n, '#') && x.every((v, i) => Math.abs(v - y[i]) <= by * Math.max(1, Math.abs(v)));
  };
  const near = (a, b, by) => a === b || (typeof a === 'string' && typeof b === 'string' && wordy(a, b, by)) || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= by * Math.max(1, Math.abs(a)));
  const same = (a, b, by = 1e-5) => {
    if (near(a, b, by)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return (a ?? null) === (b ?? null);
    const k = Object.keys(a);
    return k.length === Object.keys(b).length && k.every((q) => same(a[q], b[q], by));
  };
  let moments = 0, elsewhere = 0, things = 0, corners = 0;
  try {
    const [fa, fb] = [numbers(ref, name), numbers(our, name)];
    let times = 0;
    while (existsSync(`${ref}/${name}.${times}.json`)) times++;
    moments = times;
    for (let i = 0; i < times; i++) {
      const [A, B] = [read(ref, name, i), read(our, name, i)];
      const list = (x, y) => {
        if (!x || !y) return !x && !y ? null : 'one has none';
        if (x[1] !== y[1]) return `${x[1]} numbers, not ${y[1]}`;
        let worst = 0, at = 0;
        for (let k = 0; k < x[1]; k++) { const d = Math.abs(fa[x[0] + k] - fb[y[0] + k]); if (!(d <= worst)) (worst = d), (at = k); }
        corners += x[1];
        return worst > 2e-4 ? `off by ${worst} at ${at} of ${x[1]}` : null;
      };
      const seenGeo = new Map(), seenMat = new Map(), seenPic = new Map();
      const picture = (p, q, where) => {
        const key = `${p}/${q}`;
        if (seenPic.has(key)) return;
        seenPic.set(key, 1);
        const [x, y] = [A.pics[p], B.pics[q]];
        if (x.w !== y.w || x.h !== y.h || x.data !== y.data) return say('picture size or dots', where, [x.w, x.h, x.data], [y.w, y.h, y.data]);
        const [o, r] = [x.orders ?? [], y.orders ?? []];
        const k = o.findIndex((v, n) => !near(v, r[n], 1e-4));
        if (k >= 0 || o.length !== r.length) say('picture', where, o.slice(Math.max(0, k - 4), k + 6), r.slice(Math.max(0, k - 4), k + 6));
      };
      const paint = (p, q, where) => {
        const key = `${p}/${q}`;
        if (seenMat.has(key)) return;
        seenMat.set(key, 1);
        const [x, y] = [A.mats[p], B.mats[q]];
        for (const k of Object.keys(x)) {
          if ((k === 'map' || k === 'shines') && x[k] && y[k]) {
            const { pic, ...a } = x[k], { pic: pic2, ...b } = y[k];
            if (!same(a, b)) say(`paint ${k}`, where, a, b);
            picture(pic, pic2, where);
          } else if (!same(x[k], y[k])) say(`paint ${k}`, where, x[k], y[k]);
        }
      };
      const shape = (p, q, where, several) => {
        const key = `${p}/${q}`;
        if (seenGeo.has(key)) return;
        seenGeo.set(key, 1);
        const [x, y] = [A.geos[p], B.geos[q]];
        const names = [Object.keys(x.a).sort(), Object.keys(y.a).sort()];
        if (`${names[0]}` !== `${names[1]}`) say('shape lists', where, ...names);
        for (const k of names[0]) if (y.a[k]) { const e = list(x.a[k], y.a[k]); if (e) say(`shape ${k}`, where, e, ''); }
        const e = list(x.index, y.index);
        if (e) say('shape index', where, e, '');
        if (several && !same(x.groups, y.groups)) say('shape groups', where, x.groups, y.groups);
      };
      const mine = new Map(B.nodes.map((n) => [n.path, n]));
      const names = new Map();
      const full = (n) => { const up = n.path.slice(0, n.path.lastIndexOf('/')); const f = `${n.path ? names.get(up) + '/' : ''}${n.name || n.type}`; names.set(n.path, f); return `${n.path} ${f}`; };
      const lost = [];
      for (const n of A.nodes) {
        const where = full(n), m = mine.get(n.path);
        if (lost.some((p) => n.path.startsWith(p))) continue;
        things++;
        if (m?.name === ELSEWHERE) { lost.push(`${n.path}/`); mine.delete(n.path); elsewhere++; continue; }
        if (!m || m.type !== n.type) { say('thing', where, n.type, m?.type ?? 'missing'); lost.push(`${n.path}/`); continue; }
        mine.delete(n.path);
        for (const k of ['name', 'visible', 'cast', 'get', 'order', 'many', 'fat', 'levels', 'light']) if (!same(n[k], m[k])) say(k, where, n[k], m[k]);
        if (!same(n.at, m.at, 2e-5)) say('place', where, n.at, m.at);
        if ((n.geo === undefined) !== (m.geo === undefined)) { say('shape', where, n.geo, m.geo); continue; }
        if (n.geo === undefined) continue;
        shape(n.geo, m.geo, where, n.mats.length > 1);
        if (n.mats.length !== m.mats.length) say('paints', where, n.mats.length, m.mats.length);
        else n.mats.forEach((p, k) => paint(p, m.mats[k], where));
        if (n.inst) {
          if (n.inst.n !== m.inst.n) say('how many', where, n.inst.n, m.inst.n);
          const e = list(n.inst.m, m.inst.m) ?? list(n.inst.c, m.inst.c);
          if (e) say('many places', where, e, '');
        }
      }
      for (const [p, m] of mine) if (!lost.some((q) => p.startsWith(q))) say('extra', p, null, m.name || m.type);
    }
  } catch (e) {
    say('could not compare', name, String(e), '');
  }
  if (wrong.size) failed++;
  console.log(`${wrong.size ? 'WRONG' : 'same '} ${what}: ${moments} moments, ${things} things, ${corners} numbers${elsewhere ? `, ${elsewhere} cars left out` : ''}`);
  for (const [k, w] of wrong) console.log(`   ${k} x${w.n}, first ${w.first}`);
}
console.log(`${all.length - failed} of ${all.length} are the same`);
process.exit(failed ? 1 : 0);
