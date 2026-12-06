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

test('pressing use on the porta-potty finds the "Occupied" secret', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
  });
  // Just north of the Millbrook Park porta-potty (-24.4, 37.1), facing it (yaw 0 looks toward -z).
  // Placed again on every try: on a slow machine the first frames after start could still move
  // the officer, and a press that lands then finds nothing (this was flaky about half the time).
  await expect
    .poll(
      async () => {
        await page.evaluate(() => {
          const ci = window.__ci;
          const o = ci.world().officer;
          o.pos.x = -24.4;
          o.pos.z = 37.5;
          ci.input({ yaw: 0, interact: false });
        });
        await page.waitForTimeout(150);
        await page.evaluate(() => window.__ci.input({ yaw: 0, interact: true }));
        await page.waitForTimeout(400);
        return page.locator('#secretToast').count();
      },
      { timeout: 60_000 },
    )
    .toBeGreaterThan(0);
  await expect(page.locator('#secretToast')).toContainText('Occupied');
  await page.evaluate(() => window.__ci.input({}));
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3') ?? '')).toContain('occupied');
});
