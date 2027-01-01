import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    root: new URL('../../..', import.meta.url).pathname,
    include: ['tools/unity/people/old.ts'],
    environment: 'node',
    testTimeout: 120000,
    setupFiles: ['./vitest.setup.ts'],
  },
});
