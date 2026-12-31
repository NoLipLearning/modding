// Bundles the game's rules, unchanged, into one file that Unity runs, and the calls and levels beside it.
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { nativeSound } from './native.mjs';
import { pageData } from './page.mjs';
import { bar, content, town } from './swap.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const need = createRequire(join(root, 'x.js'));
// The bundler comes along with tsx; npm does not always put it at the top.
const { build } = (() => {
  try {
    return need('esbuild');
  } catch {
    return createRequire(need.resolve('tsx/package.json'))('esbuild');
  }
})();
const out = resolve(here, '../generated');
mkdirSync(out, { recursive: true });
const bundle = (from, to, plugins = []) =>
  build({
    entryPoints: [resolve(here, '../bridge', from)],
    bundle: true,
    charset: 'ascii',
    logLevel: 'error',
    logOverride: { 'empty-import-meta': 'silent' },
    // The drawing code comes along too; what belongs to a web page is in bridge/page.ts.
    define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '""' },
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    plugins,
    alias: {
      '@ci/director': `${root}/packages/director/src/index.ts`,
      '@ci/shared': `${root}/packages/shared/src/index.ts`,
      '@ci/sim': `${root}/packages/sim/src/index.ts`,
    },
    nodePaths: [`${root}/node_modules`],
    outfile: `${out}/${to}`,
  });
await bundle('entry.ts', 'rules.js');
await bundle('lips.ts', 'lips.js');
// Today's play.ts itself with the incident video, in place of the first one (see docs/unity-play.md).
await bundle('video.ts', 'play.js', [content, bar, town, nativeSound]);
const all = (dir) =>
  readdirSync(`${root}/content/${dir}`)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${root}/content/${dir}/${f}`, 'utf8')));
writeFileSync(`${out}/content.json`, JSON.stringify({ levels: all('levels'), incidents: all('incidents') }));
// The menus' page for the C# (Assets/Scripts/Front/Page/Dom.cs, `Doc.Open`).
writeFileSync(`${out}/page.json`, JSON.stringify(pageData()));
