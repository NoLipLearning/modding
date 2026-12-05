import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

type CoopCI = { coop(): { status: string; code: string; players: string[] } };
const ci = (page: Page) => page.evaluate(() => (window.__ci as unknown as CoopCI).coop());
const poll = <T>(fn: () => Promise<T>) => expect.poll(fn, { timeout: 60_000 });

/**
 * A page that believes it runs inside the desktop app. Its "server inside the app" is the test's
 * own co-op server on this machine, so the whole network-code path runs for real.
 */
async function openInApp(page: Page): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.addInitScript(() => {
    const w = window as unknown as { ciDesktop: object; lanStops: number };
    w.lanStops = 0;
    w.ciDesktop = {
      platform: 'test',
      quit: () => {},
      setFullScreen: () => {},
      hostLan: () => Promise.resolve({ ok: true, ip: '127.0.0.1', port: 8787 }),
      stopLan: () => void w.lanStops++,
    };
  });
  await page.goto('/?test=1');
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

test('hosting on this network: the lobby shows a network code and a friend joins with it (plan D5)', async ({
  browser,
}) => {
  test.slow();
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));

  await openInApp(a);
  await a.locator('#menu .home [data-go=coop]').click();
  await expect(a.locator('#lanHostBtn')).toBeVisible();
  await a.fill('#coopName', 'Eric');
  await a.click('#lanHostBtn');
  await poll(async () => (await ci(a)).code).toMatch(/^[A-HJ-NP-Z]{4}$/);
  const room = (await ci(a)).code;
  // Seven characters for where the host is, then the room.
  await expect(a.locator('#lobbyCode')).toHaveText(new RegExp(`^[A-Z2-9]{4}-[A-Z2-9]{3}-${room}$`));
  const netCode = (await a.locator('#lobbyCode').textContent()) ?? '';
  await expect(a.locator('#lobbyNote')).toContainText('same Wi-Fi');

  await openInApp(b);
  await b.locator('#menu .home [data-go=coop]').click();
  await b.fill('#coopName', 'Sam');
  await b.fill('#joinCode', netCode.toLowerCase());
  await b.click('#joinBtn');
  await poll(async () => (await ci(b)).status).toBe('lobby');
  await poll(async () => (await ci(a)).players).toEqual(['Eric', 'Sam']);
  await expect(b.locator('#lobbyCode')).toHaveText(netCode);

  // Leaving stops the server inside the host's app.
  await a.click('#leaveBtn');
  await poll(() => a.evaluate(() => (window as unknown as { lanStops: number }).lanStops)).toBe(1);
  expect(errors).toEqual([]);
});

test('in a browser there is no network hosting button, and a bad code is explained', async ({ page }) => {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto('/?test=1');
  await page.locator('#menu .home [data-go=coop]').click();
  await expect(page.locator('#hostBtn')).toBeVisible();
  await expect(page.locator('#lanHostBtn')).toBeHidden();
  await page.fill('#joinCode', 'ABCDE');
  await page.click('#joinBtn');
  await expect(page.locator('#coopStatus')).toContainText('network code');
});
