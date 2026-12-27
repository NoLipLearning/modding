// What is different when the browser game's own files are bundled for Unity: two swaps, everything else is as it stands.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url));

/** content.ts, unchanged: Vite's `import.meta.glob` becomes the list of files Vite would put there. */
export const content = {
  name: 'content',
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
        // As one string each: an engine reads that faster than the same thing written out as code.
        contents:
          files
            .map((f, i) => {
              const all = JSON.stringify(JSON.parse(readFileSync(resolve(dirname(path), f), 'utf8')));
              return `const file${i + 1} = JSON.parse(${JSON.stringify(all)});`;
            })
            .join('\n') + text,
        loader: 'ts',
        resolveDir: dirname(path),
      };
    });
  },
};
/** The buttons under the incident video are a web page's in the browser; here they are painted (bridge/videoBar.ts). */
export const bar = {
  name: 'bar',
  setup(b) {
    b.onResolve({ filter: /\/ui\/videoControls$/ }, ({ importer }) =>
      /[\\/]video[\\/]player\.ts$/.test(importer)
        ? { path: resolve(here, '../bridge/videoBar.ts') }
        : undefined,
    );
  },
};
