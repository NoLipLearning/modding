import { expect, openGame, test } from './fixtures';

test('looking at a town secret finds it once, and the personnel file counts it', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
    // A glance from behind or from far away finds nothing.
    ci.secretLook(10.6, -16, 0, -1, 2);
    ci.secretLook(10.6, -40, 0, 1, 2);
  });
  await expect(page.locator('#secretToast')).toHaveCount(0);
  // Facing the Quik Fuel pylon (its third grade is REGRET) from the forecourt for a second.
  await page.evaluate(() => window.__ci.secretLook(10.6, -16, 0, 1, 1.2));
  await expect(page.locator('#secretToast')).toContainText('Regret');
  await expect(page.locator('#secretToast')).toContainText('1 / ');
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3') ?? '')).toContain('regret');
  // Already found: looking again adds nothing.
  await page.evaluate(() => {
    document.getElementById('secretToast')?.remove();
    window.__ci.secretLook(10.6, -16, 0, 1, 2);
  });
  await expect(page.locator('#secretToast')).toHaveCount(0);
  // The personnel file lists it by name; the rest stay "???".
  await expect(page.locator('#secretList li.found')).toHaveText(['Regret']);
});
