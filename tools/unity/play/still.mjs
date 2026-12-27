// Which shapes of every map stand still, so that Unity can be given them once instead of in every picture?
//   node tools/unity/play/still.mjs [seconds per call] [call]        OUT=<folder> keeps the full list (still.json)
// Plays the calls with somebody who hits every key, and compares every shape in every picture with the picture before.
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';
import vm from 'node:vm';
import { bar, content } from '../../../packages/unity/build/swap.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const { build } = createRequire(createRequire(`${root}/x.js`).resolve('tsx/package.json'))('esbuild');
const out = process.env.OUT ? resolve(process.env.OUT) : mkdtempSync(join(tmpdir(), 'still-'));
mkdirSync(out, { recursive: true });
const [seconds = '20', only] = process.argv.slice(2);

await build({
  entryPoints: [`${here}/stillPage.ts`],
  bundle: true,
  charset: 'ascii',
  logLevel: 'error',
  logOverride: { 'empty-import-meta': 'silent' },
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '""' },
  format: 'iife',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  plugins: [content, bar],
  alias: Object.fromEntries(
    ['director', 'shared', 'sim'].map((n) => [`@ci/${n}`, `${root}/packages/${n}/src/index.ts`]),
  ),
  nodePaths: [`${root}/node_modules`],
  outfile: `${out}/still.js`,
});

const files = new Map();
const host = {
  Log() {},
  Shape() {},
  Parts() {},
  Paint() {},
  Picture() {},
  Pixels() {},
  Bytes(name) {
    const at = `${root}/packages/client/public/models/${name}`;
    if (!files.has(name)) files.set(name, existsSync(at) ? readFileSync(at) : null);
    return files.get(name);
  },
};
const box = vm.createContext({ host });
vm.runInContext(readFileSync(`${out}/still.js`, 'utf8'), box);
const { play, still } = box;
play.load();

const Codes = 'KeyW KeyW KeyW KeyA KeyS KeyD ShiftLeft KeyF KeyF KeyQ KeyQ KeyQ KeyG KeyE KeyE KeyE KeyR KeyC KeyL KeyT KeyV KeyB KeyH KeyJ KeyK KeyX KeyZ Space Digit1 Digit2 Digit3 Digit4'.split(' '); // prettier-ignore
let seed = 7;
const dice = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const DT = 1 / 60;
let now = 0;
const maps = {};
for (const call of only ? [only] : play.calls().split(',')) {
  const s = 1 + Math.floor(dice() * 500);
  play.start(call, s);
  still.begin();
  const down = new Map();
  for (let t = 0; t < Number(seconds); t += DT) {
    if (dice() < 0.06) {
      const k = Codes[Math.floor(dice() * Codes.length)];
      if (!down.has(k)) play.key(k, true);
      down.set(k, t + dice() * dice() * 2.5);
    }
    for (const [k, till] of down)
      if (till < t) {
        down.delete(k);
        play.key(k, false);
      }
    if (dice() < 0.3) play.move(dice() * 120 - 60, dice() * 24 - 12);
    if (dice() < 0.02) {
      play.button(0, true);
      play.button(0, false);
    }
    if (play.frame((now += DT), DT)) break;
    // The first pictures put everything in its place.
    if (t > 0.2) still.look();
  }
  for (const k of down.keys()) play.key(k, false);
  const cost = still.cost(() => performance.now());
  const r = { ...JSON.parse(still.end()), cost };
  (maps[r.map] ??= []).push({ call, seed: s, ...r });
  console.error(`${call} ${s}: ${r.map}, ${r.pictures} pictures, ${r.all.length} shapes`);
}
writeFileSync(`${out}/still.json`, JSON.stringify(maps));

const HOW = ['moved', 'shape', 'paint', 'shown or hidden', 'copies'];
const words = (how) => HOW.filter((_, i) => how & (1 << i)).join(' + ');
const row = (list) => {
  const still = list.filter((x) => !x[5]);
  const sum = (l, i) => l.reduce((n, x) => n + x[i], 0);
  return { shapes: list.length, still: still.length, orders: sum(list, 4), stillOrders: sum(still, 4), copies: sum(list, 3), tris: sum(list, 2), stillTris: sum(still, 2) }; // prettier-ignore
};
const mid = (calls, i) => (calls.reduce((n, c) => n + c.cost[i], 0) / calls.length).toFixed(2);
for (const [map, calls] of Object.entries(maps)) {
  console.log(`\n${map} (${calls.map((c) => c.call).join(', ')})`);
  // Averages over the calls on it.
  for (const [what, street] of [
    ['town', 1],
    ['everything else', 0],
  ]) {
    const rows = calls.map((c) => row(c.all.filter((x) => x[1] === street)));
    const avg = (k) => Math.round(rows.reduce((n, r) => n + r[k], 0) / rows.length);
    console.log(`  ${what}: ${avg('still')} of ${avg('shapes')} shapes stand still, ${avg('stillOrders')} of ${avg('orders')} drawing orders, ${avg('stillTris')} of ${avg('tris')} triangles (${avg('copies')} copies)`); // prettier-ignore
  }
  const n = calls.reduce((a, c) => a + c.pictures, 0);
  console.log(`  town shapes that changed: ${(calls.reduce((a, c) => a + c.handed, 0) / n).toFixed(1)} a picture, at most ${Math.max(...calls.map((c) => c.most))}`); // prettier-ignore
  console.log(`  handing a picture over: ${mid(calls, 0)} ms without the town, ${mid(calls, 1)} ms with it`);
  const names = new Map();
  for (const c of calls)
    for (const [path, street, tris, , , how, times] of c.all)
      if (street && how) {
        const key = `${path.replace(/(Group|Mesh|InstancedMesh|LineSegments)\/(?=.*\/)/g, '')} | ${words(how)}`;
        const e = names.get(key) ?? { n: 0, tris: 0, calls: new Set(), times: 0 };
        e.n++;
        e.tris += tris;
        e.times = Math.max(e.times, times / c.pictures);
        e.calls.add(c.call);
        names.set(key, e);
      }
  for (const [k, e] of [...names].sort((a, b) => b[1].times - a[1].times).slice(0, 40))
    console.log(`    ${k} | ${(e.n / e.calls.size).toFixed(0)} shapes in ${e.calls.size} calls | in ${(100 * e.times).toFixed(0)}% of the pictures`); // prettier-ignore
}
