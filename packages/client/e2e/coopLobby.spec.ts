import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/** Playtest round 2: quitting a co-op call went to the main menu and out of the room. */

type CoopCI = { coop(): { status: string; code: string; players: string[] }; mode(): string };
const ci = (page: Page) => page.evaluate(() => (window.__ci as unknown as CoopCI).coop());
const mode = (page: Page) => page.evaluate(() => window.__ci.mode());
const poll = <T>(fn: () => Promise<T>) => expect.poll(fn, { timeout: 60_000 });

async function open(page: Page, query = ''): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

async function quitToLobby(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await page.locator('#pauseQuit').click();
  await expect(page.locator('#pauseAsk')).toHaveText('Back to the lobby?');
  await page.locator('#pauseYes').click();
}

test('quitting a co-op call goes back to the lobby, not out of the room', async ({ browser }) => {
  test.slow();
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));

  await open(a);
  await a.locator('#menu .home [data-go=coop]').click();
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await poll(async () => (await ci(a)).code).toMatch(/^[A-HJ-NP-Z]{4}$/);
  const code = (await ci(a)).code;
  await open(b, `&room=${code}`);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2);

  await a.click('#coopStart');
  await poll(() => mode(a)).toBe('play');
  await poll(() => mode(b)).toBe('play');

  // A guest steps out: their lobby, still in the room; the call goes on for the host.
  await quitToLobby(b);
  await poll(() => mode(b)).toBe('menu');
  await expect(b.locator('#lobbyCode')).toHaveText(code);
  // Out of the call, with the way back in on screen for as long as the call goes on.
  expect((await ci(b)).status).toBe('lobby');
  await expect(b.locator('#coopBack')).toBeVisible();
  expect(await mode(a)).toBe('play');

  // The host leaves: the call ends for everyone, all in the lobby, and the next call takes both.
  await quitToLobby(a);
  await poll(() => mode(a)).toBe('menu');
  await expect(a.locator('#lobbyCode')).toHaveText(code);
  await expect(b.locator('#coopBack')).toBeHidden();
  expect((await ci(b)).status).toBe('lobby');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2);
  await a.click('#coopStart');
  await poll(() => mode(a)).toBe('play');
  await poll(() => mode(b)).toBe('play');
  expect(errors).toEqual([]);
});
