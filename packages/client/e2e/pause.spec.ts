import { expect, openGame, test } from './fixtures';

const startCall = (page: import('@playwright/test').Page) =>
  page.evaluate(() => window.__ci.start({ seed: 1, driverMode: 'comply' }));

test('Esc pauses with a menu, and Resume (button or Esc) goes back to the call', async ({ page, errors }) => {
  await openGame(page);
  await startCall(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#pauseResume')).toBeFocused();
  expect(await page.evaluate(() => window.__ci.paused())).toBe(true);
  await page.locator('#pauseResume').click();
  await expect(page.locator('#pause')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.paused())).toBe(false);
  // Esc again pauses; a second Esc resumes.
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await page.waitForTimeout(350);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a volume change on the pause screen is applied and saved', async ({ page, errors }) => {
  await openGame(page);
  await startCall(page);
  await page.keyboard.press('Escape');
  await page.locator('#pause button[data-view=settings]').click();
  await page.locator('#pVolumeRange').fill('0.25');
  const saved = () =>
    page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}').volume as number);
  expect(await saved()).toBe(0.25);
  // Esc goes back a step instead of resuming; the main menu shows the new value later.
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause section[data-view=main]')).toBeVisible();
  await page.screenshot({ path: 'test-results/pause-menu.png' });
  expect(errors).toEqual([]);
});

test('Restart call starts the same call over; Quit goes back to the main menu', async ({ page, errors }) => {
  await openGame(page);
  await startCall(page);
  await page.evaluate(() => window.__ci.advance(5));
  expect(await page.evaluate(() => window.__ci.world().t)).toBeGreaterThan(4);
  await page.keyboard.press('Escape');
  await page.locator('#pauseRestart').click();
  await expect(page.locator('#pauseAsk')).toHaveText('Restart this call?');
  await page.locator('#pauseYes').click();
  await expect(page.locator('#pause')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.world().t)).toBeLessThan(2);
  expect(await page.evaluate(() => window.__ci.mode())).toBe('play');

  await page.keyboard.press('Escape');
  await page.locator('#pauseQuit').click();
  await expect(page.locator('#pauseAsk')).toHaveText('Quit this call?');
  await expect(page.locator('#pauseAskNote')).toHaveText('Progress on this call is lost.');
  // "Keep playing" backs out of the question.
  await page.locator('#pause section[data-view=confirm] button[data-view=main]').click();
  await page.locator('#pauseQuit').click();
  await page.locator('#pauseYes').click();
  await expect(page.locator('#pause')).toBeHidden();
  await expect(page.locator('#menu section[data-screen=home]')).toBeVisible();
  expect(await page.evaluate(() => window.__ci.mode())).toBe('menu');
  expect(errors).toEqual([]);
});
