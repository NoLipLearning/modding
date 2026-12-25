import { flushSentry } from './instrument';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startServer } from './server';
import { CLIENT_DIST } from './static';

const port = Number(process.env.PORT ?? 8787);
// SERVE_GAME=1 (the hosted server) also serves the built game page from packages/client/dist.
const staticDir = process.env.SERVE_GAME === '1' ? CLIENT_DIST : undefined;
if (staticDir && !existsSync(join(staticDir, 'index.html')))
  console.warn(`SERVE_GAME is on but ${staticDir} has no build; run npm run build first.`);
const server = await startServer({ port, staticDir, site: process.env.RENDER_EXTERNAL_URL });
console.log(
  `co-op server on ws://localhost:${server.port}/ws${staticDir ? ' (serving the game page too)' : ''}`,
);
// Render stops the free server when idle or redeploying: save the beta numbers first.
for (const sig of ['SIGTERM', 'SIGINT'] as const)
  process.once(sig, () => {
    void Promise.allSettled([server.stats.flush(), flushSentry()]).finally(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  });
