import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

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

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  define: { __BUILD__: JSON.stringify(buildId()) },
});
