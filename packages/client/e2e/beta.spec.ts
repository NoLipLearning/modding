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
    // Reading the blob takes a while on a slow machine with a call on screen; with sharing off nothing comes.
    await page
      .waitForFunction(() => (window as unknown as { __beacons: string[] }).__beacons.length > 0, null, {
        timeout: 5000,
      })
      .catch(() => undefined);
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

test('after a call: "Did that make you laugh?" is asked, one tap answers it, and the answer is sent', async ({
  page,
}) => {
  const closeGame = await capture(page);
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
  await page.evaluate(() => {
    const ci = (
      window as unknown as {
        __ci: {
          start(o: object): void;
          world(): { mission: { ended: boolean; endAt: number }; t: number };
          advance(s: number): void;
        };
      }
    ).__ci;
    ci.start({ mission: 'traffic-stop', seed: 3 });
    ci.advance(1);
    // Not asked mid-call.
    if (document.getElementById('laughQ')) throw new Error('asked mid-call');
    const w = ci.world();
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.advance(0.3);
  });
  await expect(page.locator('#laughQ')).toBeVisible({ timeout: 60_000 });
  // The play-again question waits for a third shift.
  await expect(page.locator('#againQ')).toHaveCount(0);
  await page.locator('#laughQ button', { hasText: 'Yes' }).click();
  await expect(page.locator('#laughQ')).toContainText('Thanks');
  const sent = (await closeGame()).flatMap((b) => (JSON.parse(b) as { events: object[] }).events);
  expect(sent).toContainEqual({ type: 'laugh', answer: 'yes' });
  expect(sent).toContainEqual({ type: 'start', what: 'quick' });
});
