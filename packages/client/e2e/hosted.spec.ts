import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import { startServer, type GameServer } from '@ci/server';
import { expect, test } from './fixtures';

/**
 * The hosted game: one server hands out the game page and runs co-op on the same address, so
 * friends only need the link. This starts that server on the page the preview server just built.
 */
let server: GameServer;
test.beforeAll(async () => {
  server = await startServer({ port: 0, staticDir: fileURLToPath(new URL('../dist', import.meta.url)) });
});
test.afterAll(() => server?.close());

type Coop = { status: string; code: string; players: string[] };
const coop = (page: Page) => page.evaluate(() => (window.__ci as unknown as { coop(): Coop }).coop());

async function open(page: Page, query = ''): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(`http://localhost:${server.port}/?test=1${query}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

test('the hosted page joins co-op on its own address from a shared link', async ({ browser }) => {
  test.slow();
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();
  const sockets: string[] = [];
  for (const p of [a, b]) p.on('websocket', (ws) => sockets.push(ws.url()));

  await open(a);
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await expect.poll(async () => (await coop(a)).code, { timeout: 60_000 }).toMatch(/^[A-HJ-NP-Z]{4}$/);
  const code = (await coop(a)).code;

  await open(b, `&room=${code}`);
  await expect(b.locator('#joinCode')).toHaveValue(code);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2);
  expect(sockets.length).toBeGreaterThanOrEqual(2);
  for (const url of sockets) expect(url).toBe(`ws://localhost:${server.port}/ws`);
});
