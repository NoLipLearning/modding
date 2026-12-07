import { defineConfig } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

// PW_PORT picks another preview port when 4173 is busy; PW_CHANNEL=chrome uses an installed Chrome.
const port = Number(process.env.PW_PORT ?? 4173);
const channel = process.env.PW_CHANNEL;
// PW_GPU=1 (set by tools/mac-playtest.sh) draws with the computer's real graphics chip. Without it
// the picture is drawn by software, which is what cloud machines need and is many times slower.
const realGpu = process.env.PW_GPU === '1';
// PW_REUSE=1 keeps using a game server that is already running. Off by default: a leftover server
// serves old code, and the tests then pass or fail against the wrong build.
const reuse = process.env.PW_REUSE === '1';

export default defineConfig({
  testDir: './e2e',
  // CI runners draw at a few seconds a frame with software WebGL, and runs vary twofold, so a
  // test that steps the sim while drawing needs far longer there than locally. Tests marked
  // test.slow() (the video scans, co-op) get three times this.
  timeout: process.env.CI ? 300_000 : 120_000,
  // Many checks wait for something the page shows on its next drawn frame (the review card, a
  // HUD line, a mix level), and on CI one frame can take longer than 15 s.
  expect: { timeout: process.env.CI ? 60_000 : 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${port}`,
    ...(channel ? { channel } : {}),
    viewport: { width: 1280, height: 720 },
    launchOptions: {
      args: [
        ...(realGpu ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
        // Co-op voice: a fake microphone that is always allowed, and plain local addresses for WebRTC.
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
        '--disable-features=WebRtcHideLocalIpsWithMdns',
        '--autoplay-policy=no-user-gesture-required',
      ],
    },
  },
  webServer: [
    {
      command: `npx vite build && npx vite preview --port ${port} --strictPort`,
      url: `http://localhost:${port}`,
      reuseExistingServer: reuse,
      timeout: 180_000,
    },
    {
      // The co-op game server (co-op tests only; the rest never connect to it).
      command: 'npm run server',
      cwd: '../..',
      url: 'http://localhost:8787/health',
      reuseExistingServer: reuse,
      timeout: 60_000,
    },
  ],
});
