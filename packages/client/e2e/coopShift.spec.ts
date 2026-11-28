import type { Page } from '@playwright/test';
import { expect, test, type TestShift } from './fixtures';

const poll = <T>(fn: () => Promise<T>) => expect.poll(fn, { timeout: 60_000 });
const shiftOf = (page: Page) =>
  page.evaluate(() => {
    type Patrol = { officers: { name?: string }[] };
    const s = window.__ci.shift() as (TestShift & { tick: number }) | null;
    return s && { tick: s.tick, names: (s.patrol as unknown as Patrol).officers.map((o) => o.name) };
  });

async function open(page: Page, query = ''): Promise<void> {
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
  await page.goto(`/?test=1${query}`);
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
}

test('two players start a Patrol Shift together and share it', async ({ browser }) => {
  test.slow();
  const a = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const b = await (await browser.newContext({ viewport: { width: 1280, height: 720 } })).newPage();
  const errors: string[] = [];
  for (const p of [a, b]) p.on('pageerror', (e) => errors.push(e.message));

  await open(a);
  await a.locator('#menu .home [data-go=coop]').click();
  await a.fill('#coopName', 'Eric');
  await a.click('#hostBtn');
  await expect(a.locator('#lobbyCode')).toHaveText(/^[A-Z]{4}$/);
  const code = (await a.locator('#lobbyCode').textContent())!;
  await open(b, `&room=${code}`);
  await b.fill('#coopName', 'Sam');
  await b.click('#joinBtn');
  await expect(a.locator('#lobbyPlayers li')).toHaveCount(2);
  await expect(b.locator('#coopShift')).toBeHidden();

  await a.click('#coopShift');
  await poll(() => a.evaluate(() => window.__ci.mode())).toBe('play');
  await poll(() => b.evaluate(() => window.__ci.mode())).toBe('play');
  // Both pages play the same shift, with both officers on patrol.
  await poll(async () => (await shiftOf(b))?.names).toEqual(['Eric', 'Sam']);
  expect((await shiftOf(a))?.names).toEqual(['Eric', 'Sam']);
  await poll(async () => (await shiftOf(b))?.tick ?? 0).toBeGreaterThan(30);
  await b.bringToFront();
  await b.waitForTimeout(500);
  await b.screenshot({ path: 'test-results/coop-shift.png' });
  expect(errors).toEqual([]);
});
