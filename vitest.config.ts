import { defineConfig } from 'vitest/config';
import LongestFirst from './tools/test-order.ts';

export default defineConfig({
  test: {
    include: ['packages/*/test/**/*.test.ts'],
    environment: 'node',
    testTimeout: 20000,
    setupFiles: ['./vitest.setup.ts'],
    sequence: { sequencer: LongestFirst },
  },
});
