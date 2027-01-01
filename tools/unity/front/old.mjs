/* global URL */
/**
 * The old display and menus, as they run in Unity today: the browser game's own files on the stand-in for a web page
 * (packages/unity/bridge), with what build/said.mjs says differently there. For the parts of check.mjs.
 *
 *   const { page, saves } = await old({ page: true, files: { saves: 'client/src/saves.ts' } });
 *
 * `swap: { 'client/src/saves.ts': [['this', 'that']] }` changes words in a file first, to leave out what a check has no use for.
 * `page: true` puts the whole of index.html on it, dressed. Paths start at packages/.
 */
import { mkdtempSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { pageData, thePage } from '../../../packages/unity/build/page.mjs';
import { said } from '../../../packages/unity/build/said.mjs';
import { content } from '../../../packages/unity/build/swap.mjs';

const root = fileURLToPath(new URL('../../..', import.meta.url));
const need = createRequire(join(root, 'x.js'));
const { build } = (() => {
  try {
    return need('esbuild');
  } catch {
    return createRequire(need.resolve('tsx/package.json'))('esbuild');
  }
})();
const BRIDGE = { around: 'unity/bridge/ui/around.ts', web: 'unity/bridge/web.ts', canvas: 'unity/bridge/page.ts', dom: 'unity/bridge/ui/dom.ts', css: 'unity/bridge/ui/css.ts', window: 'unity/bridge/ui/window.ts', layout: 'unity/bridge/ui/layout.ts', paint: 'unity/bridge/ui/paint.ts' }; // prettier-ignore

export { pageData };
/** Faults of the old page that the C# does not have (docs/csharp-differences.md): `initial` was taken for a value. */
const FIXED = { 'unity/bridge/ui/css.ts': [["if (v === 'inherit') v =", "if (v === 'initial') v = FIRST[n]!;\n    else if (v === 'inherit') v ="]] }; // prettier-ignore
/** Everything of these files, by the names given, and the bridge's own under `BRIDGE`'s names. One call for each process: a page is one for all. */
export async function old({ page = false, files = {}, swap = {} } = {}) {
  const lines = Object.entries(BRIDGE).map(([n, f]) => `export * as ${n} from './packages/${f}';`);
  if (page) lines.push(`import './packages/unity/bridge/ui/body.ts';`);
  for (const [n, f] of Object.entries(files)) lines.push(`export * as ${n} from './packages/${f}';`);
  const out = join(mkdtempSync(join(tmpdir(), 'front-old-')), 'old.mjs');
  await build({
    stdin: { contents: lines.join('\n'), resolveDir: root, loader: 'ts' },
    bundle: true,
    charset: 'ascii',
    logLevel: 'error',
    logOverride: { 'empty-import-meta': 'silent' },
    define: {
      'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}',
      'import.meta.url': '""',
      __RULES__: '1',
      __SENTRY__: '""',
      __BUILD__: '"check 2026-12-31"',
    },
    format: 'esm',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    alias: Object.fromEntries(['director', 'shared', 'sim'].map((p) => [`@ci/${p}`, `${root}/packages/${p}/src/index.ts`])), // prettier-ignore
    nodePaths: [`${root}/node_modules`],
    outfile: out,
    plugins: [swapped({ ...FIXED, ...swap }), content, thePage(), said],
  });
  // Node has some of a browser's things of its own, and the bridge puts its own in their place.
  const g = globalThis;
  for (const n of ['navigator', 'localStorage', 'sessionStorage', 'performance'])
    Object.defineProperty(g, n, { value: undefined, writable: true, configurable: true, enumerable: true });
  g.localStorage = storage();
  return import(pathToFileURL(out).href);
}
const swapped = (all) => ({
  name: 'swapped',
  setup(b) {
    for (const [file, words] of Object.entries(all))
      b.onLoad({ filter: new RegExp(`packages/${file.replace(/[.]/g, '[.]')}$`) }, ({ path }) => {
        let contents = readFileSync(path, 'utf8');
        for (const [from, to] of words) {
          if (!contents.includes(from)) throw new Error(`${file} no longer says ${from}`);
          contents = contents.replaceAll(from, to);
        }
        return { contents, loader: 'ts' };
      });
  },
});
/** The same chances every time. */
export function dice(seed = 1) {
  const next = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), seed | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return { next, int: (n) => Math.floor(next() * n), pick: (l) => l[Math.floor(next() * l.length)] };
}
/** A browser's storage, empty. */
export function storage() {
  const all = new Map();
  return {
    getItem: (k) => all.get(String(k)) ?? null,
    setItem: (k, v) => void all.set(String(k), String(v)),
    removeItem: (k) => void all.delete(String(k)),
    clear: () => all.clear(),
    all: () => Object.fromEntries(all),
  };
}
/**
 * What is on a sheet, with the numbers of words put back into words: [[order, ...], ...]. C#: `Told.Drawing(sheet)`.
 * `ORDERS` comes from `canvas.ORDERS` of `old()`.
 */
const WORDS = new Set(['fillStyle', 'strokeStyle', 'lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter']); // prettier-ignore
export function drawing(sheet, ORDERS) {
  const { orders, book } = sheet;
  const out = [];
  for (let i = 0; i < orders.length;) {
    const [name, n] = [ORDERS[orders[i]], orders[i + 1]];
    i += 2;
    const a = orders.slice(i, (i += n));
    // A colour that runs: how long its line is (below 0), the line, and then pairs of a place and a colour.
    if (a[0] < 0 && /^(fill|stroke)Style$/.test(name))
      for (let k = 2 - a[0]; k < n; k += 2) a[k] = book.list[a[k]];
    else if (WORDS.has(name) || name === 'fillText' || name === 'strokeText') a[0] = book.list[a[0]];
    out.push([name, ...a]);
  }
  return out;
}
/** A piece of the page as it stands: tag, attributes, styles by hand, what is typed or ticked, pictures, and what is inside. C#: `Told.Page(e)`. */
export function told(e, ORDERS) {
  if (e.tag === undefined) return e.textContent;
  const a = Object.fromEntries(
    [...e.attrs].filter(([k]) => k !== 'style').sort(([x], [y]) => (x < y ? -1 : 1)),
  );
  const out = { tag: e.tag, a, own: Object.fromEntries([...e.own].sort(([x], [y]) => (x < y ? -1 : 1))) };
  if (/^(input|select|textarea)$/.test(e.tag)) Object.assign(out, { value: e.value, checked: e.checked });
  if (e.canvas) out.drawing = drawing(e.canvas, ORDERS);
  out.in = e.childNodes.map((n) => told(n, ORDERS));
  return out;
}
