// Bundles the game's rules, unchanged, into one file that Unity runs, and the calls and levels beside it.
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const need = createRequire(join(root, 'x.js'));
// The bundler comes along with tsx; npm does not always put it at the top.
const { buildSync } = (() => {
  try {
    return need('esbuild');
  } catch {
    return createRequire(need.resolve('tsx/package.json'))('esbuild');
  }
})();
const out = resolve(here, '../generated');
mkdirSync(out, { recursive: true });
buildSync({
  entryPoints: [resolve(here, '../bridge/entry.ts')],
  bundle: true,
  format: 'iife',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  alias: { '@ci/shared': `${root}/packages/shared/src/index.ts`, '@ci/sim': `${root}/packages/sim/src/index.ts` },
  nodePaths: [`${root}/node_modules`],
  outfile: `${out}/rules.js`,
});
const all = (dir) =>
  readdirSync(`${root}/content/${dir}`)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${root}/content/${dir}/${f}`, 'utf8')));
writeFileSync(`${out}/content.json`, JSON.stringify({ levels: all('levels'), incidents: all('incidents') }));
