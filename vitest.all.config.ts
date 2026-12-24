import { defineConfig } from 'vitest/config';
import LongestFirst from './tools/test-order.ts';

/**
 * `npm run test:all`: every test there is, the QA check included, each one once. GitHub runs this on
 * every pull request, split over eight machines (.github/workflows/ci.yml), so it takes minutes.
 */
export default defineConfig({
  test: {
    environment: 'node',
    setupFiles: ['./vitest.setup.ts'],
    testTimeout: 60000,
    include: ['packages/*/test/**/*.test.ts', 'packages/sim/qa/**/*.qa.test.ts'],
    sequence: { sequencer: LongestFirst },
  },
});
