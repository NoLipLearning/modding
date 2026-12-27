// Bundles generated/coop.js: everything of play.js, co-op (bridge/net.ts) and the menus (bridge/menus.ts). A game loads one or the other.
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { thePage } from './page.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const need = createRequire(join(root, 'x.js'));
const { build } = (() => {
  try {
    return need('esbuild');
  } catch {
    return createRequire(need.resolve('tsx/package.json'))('esbuild');
  }
})();
/** The browser game's content.ts, unchanged: Vite's `import.meta.glob` becomes the list of files Vite would put there. */
const globs = {
  name: 'globs',
  setup(b) {
    b.onLoad({ filter: /[\\/]client[\\/]src[\\/]content\.ts$/ }, ({ path }) => {
      const files = [];
      const text = readFileSync(path, 'utf8').replace(
        /import\.meta\.glob<unknown>\(\s*'([^'*]+)\*\.json',\s*\{[^}]*\}\s*\)/g,
        (_, dir) =>
          `{${readdirSync(resolve(dirname(path), dir))
            .filter((f) => f.endsWith('.json'))
            .sort()
            .map((f) => `${JSON.stringify(dir + f)}: file${files.push(dir + f)}`)
            .join()}}`,
      );
      if (!files.length || text.includes('import.meta.glob'))
        throw new Error('content.ts asks for its files in a new way');
      return {
        contents: files.map((f, i) => `import file${i + 1} from ${JSON.stringify(f)};`).join('\n') + text,
        loader: 'ts',
        resolveDir: dirname(path),
      };
    });
  },
};
await build({
  entryPoints: [resolve(here, '../bridge/menus.ts')],
  bundle: true,
  charset: 'ascii',
  logLevel: 'error',
  logOverride: { 'empty-import-meta': 'silent' },
  // The same as in rules.mjs.
  define: { 'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}', 'import.meta.url': '""' },
  format: 'iife',
  platform: 'neutral',
  mainFields: ['module', 'main'],
  alias: {
    '@ci/shared': `${root}/packages/shared/src/index.ts`,
    '@ci/sim': `${root}/packages/sim/src/index.ts`,
  },
  nodePaths: [`${root}/node_modules`],
  outfile: resolve(here, '../generated/coop.js'),
  plugins: [globs, thePage(['coop'])],
});
