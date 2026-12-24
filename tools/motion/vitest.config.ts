import { defineConfig } from 'vitest/config';

/** The motion watchdog over whole calls (docs/testing.md). Not part of `npm test`: it takes minutes. */
export default defineConfig({
  test: {
    root: new URL('../..', import.meta.url).pathname,
    include: ['tools/motion/*.run.ts'],
    environment: 'node',
    testTimeout: 3_600_000,
    setupFiles: ['./vitest.setup.ts'],
  },
});
