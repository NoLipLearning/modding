import { defineConfig } from '@playwright/test';
import base from './playwright.config';

// The first-hour run (npm run firsthour): one long test that plays a new player's first hour.
export default defineConfig({
  ...base,
  testDir: './firsthour',
  timeout: 4 * 60 * 60_000,
  // Only the game itself: the run never goes online.
  webServer: Array.isArray(base.webServer) ? base.webServer[0] : base.webServer,
});
