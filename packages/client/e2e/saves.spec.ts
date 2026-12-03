import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

/** Runs a quick clean arrest and clears the call, ending on the review card. */
async function arrest(page: Page) {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'comply' });
    ci.input({ command: 'out' });
    ci.advance(1 / 30);
    const w = ci.world();
    w.driver.state = 'prone';
    w.driver.pos.x = 0;
    w.driver.pos.z = 5;
    w.officer.pos.x = 0;
    w.officer.pos.z = 4;
    ci.input({ interact: true });
    ci.advance(1.8);
    ci.input({ clear: true });
    ci.advance(1 / 30);
    ci.input({});
    // Step to the end here: CI draws a frame every few seconds and each steps at most 1/6 s.
    for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
  });
  // The review opens on the next drawn frame, which on CI can be well over 15 s away.
  await expect(page.locator('#review')).toBeVisible({ timeout: 60_000 });
}

test('volume and graphics settings persist across a reload', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    for (const [id, v] of [
      ['volumeRange', '0.3'],
      ['voiceRange', '0.5'],
    ]) {
      const el = document.getElementById(id!) as HTMLInputElement;
      el.value = v!;
      el.dispatchEvent(new Event('input'));
    }
  });
  await menuTo(page, 'settings');
  await page.selectOption('#qualitySel', 'auto');
  await page.reload();
  await expect(page.locator('#volumeRange')).toHaveValue('0.3');
  await expect(page.locator('#voiceRange')).toHaveValue('0.5');
  await expect(page.locator('#qualitySel')).toHaveValue('auto');
  expect(errors).toEqual([]);
});

test('finished calls are saved: the review shows the best and the menu counts runs', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await arrest(page);
  await expect(page.locator('#bestLine')).toHaveText('First run saved');
  await arrest(page);
  await expect(page.locator('#bestLine')).toContainText(/Best|New best/);
  await page.screenshot({ path: 'test-results/review-best.png' });
  const save = await page.evaluate(() =>
    (window.__ci as unknown as { save(): { career: { calls: number } } }).save(),
  );
  expect(save.career.calls).toBe(2);
  await page.reload();
  await expect(page.locator('#careerLine')).toContainText('Calls run: 2');
  expect(errors).toEqual([]);
});

test('Reset progress needs a second click and then wipes the save', async ({ page, errors }) => {
  await openGame(page);
  await arrest(page);
  await page.reload();
  await menuTo(page, 'settings');
  await page.click('#saveReset');
  await expect(page.locator('#saveMsg')).toContainText('again');
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3'))).toContain('"calls":1');
  await page.click('#saveReset');
  await expect(page.locator('#saveMsg')).toHaveText('Progress reset.');
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3'))).toContain('"calls":0');
  expect(errors).toEqual([]);
});
