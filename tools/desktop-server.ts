/**
 * Packs the co-op server into one plain JavaScript file the desktop app can load (plan D5):
 * packages/desktop/server/server.mjs. The app is plain JavaScript with no TypeScript runner, so
 * the server and the game rules it needs are bundled here.
 *
 *   npm run desktop:server
 */
import { build } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'packages/desktop/server/server.mjs');
await build({
  entryPoints: [join(root, 'packages/server/src/index.ts')],
  outfile: out,
  bundle: true,
  platform: 'node',
  format: 'esm',
  target: 'node22',
  // Optional speed-ups of the WebSocket library; it works without them.
  external: ['bufferutil', 'utf-8-validate'],
  // The WebSocket library is written the older way and asks for `require`.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
});
console.log(`desktop server packed: ${out}`);
