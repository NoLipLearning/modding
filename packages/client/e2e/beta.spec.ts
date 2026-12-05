import { expect, test, type Page } from '@playwright/test';

// Anonymous beta numbers (plan B2): the first-run note, what is sent, and the off switch.
async function capture(page: Page): Promise<string[]> {
  const bodies: string[] = [];
  await page.route('**/stats', async (r) => {
    bodies.push(r.request().postData() ?? '');
    await r.fulfill({ status: 204 });
  });
  return bodies;
}

test('a new player sees the note, and closing the game sends the counts and the quit point', async ({
  page,
}) => {
  const bodies = await capture(page);
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#betaNotice')).toBeVisible({ timeout: 60_000 });
  await page.locator('#betaNoticeOk').click();
  await expect(page.locator('#betaNotice')).toBeHidden();
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  // Seen once: not shown again.
  await expect(page.locator('#betaNotice')).toBeHidden();
  await expect.poll(() => bodies.length).toBeGreaterThan(0);
  const first = JSON.parse(bodies[0]!) as { id: string; events: { type: string; where?: string }[] };
  expect(first.events).toContainEqual({ type: 'session' });
  expect(first.events).toContainEqual({ type: 'quit', where: 'menu' });
  expect(Object.keys(first).sort()).toEqual(['events', 'id']);
});

test('with "Turn it off" nothing is sent', async ({ page }) => {
  const bodies = await capture(page);
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#betaNotice')).toBeVisible({ timeout: 60_000 });
  await page.locator('#betaNoticeOff').click();
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  await page.goto('/?test=1&beta=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  await page.waitForTimeout(500);
  expect(bodies).toEqual([]);
  expect(
    await page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}').shareNumbers),
  ).toBe(false);
});
