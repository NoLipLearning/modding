// Bundles generated/game.js: the whole browser game, menus and co-op and all, for Unity (bridge/game.ts). And generated/coop.js:
// only the calls and co-op, without a page (bridge/net.ts), which is what the co-op checks play.
// And generated/side.js: what makes bodies ahead, in an engine beside the game's (bridge/sideWork.ts).
import { cars, controls, display, town } from './swap.mjs';
import { execSync } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { thePage } from './page.mjs';
import { nativeSound } from './native.mjs';
import { said } from './said.mjs';
import { rules } from './version.mjs';
const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../../..');
const need = createRequire(join(root, 'x.js'));
const { build, buildSync } = (() => {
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
/** Which build it is, for the title screen and bug reports: the same words as in the browser game's vite.config.ts. */
const sha = (() => {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return 'local';
  }
})();
/** Unity draws the 3D: bridge/renderer.ts stands in for the browser's. */
const drawnByUnity = {
  name: 'drawn-by-unity',
  setup(b) {
    b.onResolve({ filter: /[\\/]render[\\/]renderer$|^\.\/renderer$/ }, ({ importer, path }) =>
      importer.replaceAll('\\', '/').includes('/client/src/') && !path.includes('unity')
        ? { path: resolve(here, '../bridge/renderer.ts') }
        : null,
    );
    b.onResolve({ filter: /^\.\/sentry$/ }, ({ importer }) =>
      importer.replaceAll('\\', '/').includes('/client/src/')
        ? { path: resolve(here, '../bridge/sentry.ts') }
        : null,
    );
    // Bug reports, their film and the anonymous numbers.
    b.onResolve({ filter: /^\.\/(bugClip|report|beta)$/ }, ({ importer }) =>
      importer.replaceAll('\\', '/').endsWith('/client/src/app.ts')
        ? { path: resolve(here, '../bridge/bugs.ts') }
        : null,
    );
    // And makes the films: bridge/clip.ts in place of a browser's encoder.
    b.onResolve({ filter: /[\\/]clipEncoder$/ }, ({ importer }) =>
      importer.replaceAll('\\', '/').includes('/client/src/')
        ? { path: resolve(here, '../bridge/clip.ts') }
        : null,
    );
  },
};
const number = rules(root, buildSync);
for (const [from, to, ...plugins] of [
  ['net', 'coop'],
  ['game', 'game', thePage(), drawnByUnity, display, controls, nativeSound, said],
  ['sideWork', 'side'],
])
  await build({
    entryPoints: [resolve(here, `../bridge/${from}.ts`)],
    bundle: true,
    charset: 'ascii',
    logLevel: 'error',
    logOverride: { 'empty-import-meta': 'silent' },
    // The same as in rules.mjs.
    define: {
      'import.meta.env': '{"BASE_URL":"/","DEV":false,"PROD":true}',
      'import.meta.url': '""',
      __RULES__: JSON.stringify(number),
      // Where crash reports go (bridge/sentry.ts). Nowhere, unless whoever builds says so.
      __SENTRY__: JSON.stringify(process.env.SENTRY_DSN ?? ''),
      __BUILD__: JSON.stringify(`${sha} ${new Date().toISOString().slice(0, 10)}`),
    },
    format: 'iife',
    platform: 'neutral',
    mainFields: ['module', 'main'],
    alias: {
      '@ci/shared': `${root}/packages/shared/src/index.ts`,
      '@ci/sim': `${root}/packages/sim/src/index.ts`,
    },
    nodePaths: [`${root}/node_modules`],
    outfile: resolve(here, `../generated/${to}.js`),
    plugins: [globs, cars, town, ...plugins],
  });
