import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';
import { unpackStudio } from './unpackStudio';
import { resolve } from 'node:path';
unpackStudio(resolve(__dirname, '../..'));

/** Which build a bug or crash report came from: the commit and the day it was built. */
function buildId(): string {
  let sha = 'local';
  try {
    sha = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    // Not a git checkout (a zip download): the date alone will do.
  }
  return `${sha} ${new Date().toISOString().slice(0, 10)}`;
}

/** Full commit id for Sentry releases: Render gives it at build time, otherwise ask git. */
function releaseId(): string | undefined {
  if (process.env.RENDER_GIT_COMMIT) return process.env.RENDER_GIT_COMMIT;
  try {
    return execSync('git rev-parse HEAD', { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return undefined;
  }
}

export default defineConfig({
  base: './',
  // Source maps only for the hosted build (it has a Sentry DSN) so crash stack traces show real
  // file names and lines. Sentry reads them from the game's own address; no upload token needed.
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, sourcemap: !!process.env.VITE_SENTRY_DSN },
  define: { __BUILD__: JSON.stringify(buildId()), __RELEASE__: JSON.stringify(releaseId()) },
});
