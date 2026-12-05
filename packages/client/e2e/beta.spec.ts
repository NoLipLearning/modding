import { expect, test, type Page } from '@playwright/test';

// Anonymous beta numbers (plan B2): the first-run note, what is sent, and the off switch.
// The closing batch goes out as a beacon from a page that is going away, which the test can't watch,
// so the page's beacons are recorded (and still sent) and the closing is played with a pagehide event.
async function capture(page: Page): Promise<() => Promise<string[]>> {
  await page.addInitScript(() => {
    const w = window as unknown as { __beacons: string[] };
    w.__beacons = [];
    const send = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (url: string | URL, data?: BodyInit | null) => {
      if (String(url).endsWith('/stats') && data instanceof Blob)
        void data.text().then((t) => w.__beacons.push(t));
      return send(url, data);
    };
  });
  return async () => {
    await page.evaluate(() => dispatchEvent(new PageTransitionEvent('pagehide')));
    await page.waitForTimeout(300);
    return page.evaluate(() => (window as unknown as { __beacons: string[] }).__beacons);
  };
}

test('a new player sees the note, and closing the game sends the counts and the quit point', async ({
  page,
}) => {
  const closeGame = await capture(page);
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#betaNotice')).toBeVisible({ timeout: 60_000 });
  await page.locator('#betaNoticeOk').click();
  await expect(page.locator('#betaNotice')).toBeHidden();
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  // Seen once: not shown again.
  await expect(page.locator('#betaNotice')).toBeHidden();
  const bodies = await closeGame();
  expect(bodies).toHaveLength(1);
  const first = JSON.parse(bodies[0]!) as { id: string; events: { type: string; where?: string }[] };
  expect(first.events).toContainEqual({ type: 'session' });
  expect(first.events).toContainEqual({ type: 'quit', where: 'menu' });
  expect(Object.keys(first).sort()).toEqual(['events', 'id']);
});

test('with "Turn it off" nothing is sent', async ({ page }) => {
  const closeGame = await capture(page);
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#betaNotice')).toBeVisible({ timeout: 60_000 });
  await page.locator('#betaNoticeOff').click();
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  expect(await closeGame()).toEqual([]);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}').shareNumbers),
  ).toBe(false);
});
