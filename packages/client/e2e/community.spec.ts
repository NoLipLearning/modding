import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

// Community calls (plan D6): the desktop app hands the game the files in its calls folder. Here a
// stand-in for the app hands over the sample call and a broken file.
test('a call file from the calls folder shows up and plays; a broken one says why', async ({ page }) => {
  const sample = readFileSync(join(__dirname, '../../../docs/calls/sample-call.json'), 'utf8');
  await page.addInitScript((text) => {
    (window as unknown as { ciDesktop: unknown }).ciDesktop = {
      platform: 'linux',
      listCalls: async () => [
        { file: 'coupon.json', text },
        { file: 'broken.json', text: '{ not json' },
      ],
      openCallsFolder: () => {},
    };
  }, sample);
  await page.goto('/?test=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  const box = page.locator('#communityCalls');
  await expect(box.getByRole('button', { name: 'Play' })).toHaveCount(1);
  await expect(box.locator('.bad')).toContainText('broken.json: skipped.');
  await page.locator('#playBtn').click();
  await page.locator('#callsBtn').click();
  await box.getByRole('button', { name: 'Play' }).click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { __ci: { mode(): string } }).__ci.mode()), {
      timeout: 60_000,
    })
    .toBe('play');
  const id = await page.evaluate(
    () => (window as unknown as { __ci: { world(): { incident: { id: string } } } }).__ci.world().incident.id,
  );
  expect(id).toMatch(/^community:/);
});
