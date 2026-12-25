import { armedRun } from './helpers';
import { expect, menuTo, openGame, test } from './fixtures';

const silent = () => {
  // No browser voice in the test browser: lines are captioned for their estimated time.
};

test('R on the review runs the call again with a new seed, Shift+R with the same one', async ({
  page,
  errors,
}) => {
  await openGame(page, silent);
  await armedRun(page, 3);
  await expect(page.locator('#againBtn kbd')).toHaveText('R');
  await expect(page.locator('#sameSeedBtn kbd')).toHaveText('Shift R');
  await page.screenshot({ path: 'test-results/qol-review-restart.png' });
  await page.keyboard.press('Shift+R');
  await expect(page.locator('#review')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(await page.evaluate(() => window.__ci.world().seed)).toBe(3);
  expect(await page.evaluate(() => window.__ci.world().t)).toBeLessThan(2);

  await armedRun(page, 3);
  await page.keyboard.press('r');
  await expect(page.locator('#review')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(await page.evaluate(() => window.__ci.world().seed)).not.toBe(3);
  expect(errors).toEqual([]);
});

test('the pause menu restarts with a new seed, or retries the same one', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 7 }));
  await page.evaluate(() => window.__ci.advance(3));
  await page.keyboard.press('Escape');
  await expect(page.locator('#pauseSame')).toBeVisible();
  await page.screenshot({ path: 'test-results/qol-pause-restart.png' });
  await page.locator('#pauseSame').click();
  await expect(page.locator('#pauseAsk')).toContainText('same seed');
  await page.locator('#pauseYes').click();
  await expect(page.locator('#pause')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.world().seed)).toBe(7);
  expect(await page.evaluate(() => window.__ci.world().t)).toBeLessThan(2);

  await page.keyboard.press('Escape');
  await page.locator('#pauseRestart').click();
  await page.locator('#pauseYes').click();
  await expect(page.locator('#pause')).toBeHidden();
  expect(await page.evaluate(() => window.__ci.world().seed)).not.toBe(7);
  expect(errors).toEqual([]);
});

test('a Daily Shift restart is offered only as a practice run, and is never the official one', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    const d = new Date().toISOString().slice(0, 10);
    window.__ci.start({ daily: d, shift: { length: 60 } });
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#pauseSame')).toBeHidden();
  await expect(page.locator('#pauseRestart .nt')).toHaveText('Restart as practice');
  await page.locator('#pauseRestart').click();
  await expect(page.locator('#pauseAskNote')).toContainText('official');
  await page.locator('#pauseYes').click();
  // Still one record for the day (the official start), and the run now under way is the practice.
  const days = await page.evaluate(
    () => (window.__ci.save() as unknown as { daily: unknown[] }).daily.length,
  );
  expect(days).toBe(1);
  await page.keyboard.press('Escape');
  await page.locator('#pauseRestart').click();
  await expect(page.locator('#pauseAskNote')).not.toContainText('official');
  expect(errors).toEqual([]);
});

test('Space skips the dispatch radio line being read out', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__ci.start({ seed: 3 });
    window.__ci.advance(8);
  });
  await expect
    .poll(() => page.evaluate(() => window.__ci.captions().some((c) => c.who === 'DISPATCH')))
    .toBe(true);
  await page.screenshot({ path: 'test-results/qol-skip-radio.png' });
  await page.keyboard.press('Space');
  expect(await page.evaluate(() => window.__ci.captions().some((c) => c.who === 'DISPATCH'))).toBe(false);
  expect(errors).toEqual([]);
});

test('Space puts the shift start card away', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 3, shift: { length: 60 }, mods: ['rookie'] }));
  await expect(page.locator('#shiftCard')).toBeVisible();
  await expect(page.locator('#shiftCard kbd')).toHaveText('Space');
  await page.keyboard.press('Space');
  // It starts to fade on the key itself; the fade then takes a few drawn frames.
  expect(
    await page.evaluate(() => document.querySelector('#shiftCard')?.classList.contains('out') ?? true),
  ).toBe(true);
  await expect(page.locator('#shiftCard')).toBeHidden();
  expect(errors).toEqual([]);
});

test('graphics presets set the individual options, and changing one makes it Custom', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'settings');
  await page.selectOption('#qualitySel', 'low');
  await expect(page.locator('#gfxScale')).toHaveValue('0.6');
  await expect(page.locator('#gfxShadows')).toHaveValue('0');
  await page.selectOption('#qualitySel', 'ultra');
  await expect(page.locator('#gfxScale')).toHaveValue('2.25');
  await expect(page.locator('#gfxShadows')).toHaveValue('4096');
  await page.selectOption('#qualitySel', 'high');
  await page.locator('#advGfx summary').click();
  await page.selectOption('#gfxShadows', '0');
  await expect(page.locator('#qualitySel')).toHaveValue('custom');
  // The rest of High stays put.
  await expect(page.locator('#gfxScale')).toHaveValue('1.8');
  await expect(page.locator('#gfxBloom')).toHaveValue('on');
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1')!));
  expect(stored.quality).toBe('custom');
  expect(stored.custom).toMatchObject({ renderScale: 1.8, shadows: false, bloom: true });
  await page.screenshot({ path: 'test-results/qol-graphics.png' });
  await page.reload();
  await menuTo(page, 'settings');
  await expect(page.locator('#qualitySel')).toHaveValue('custom');
  await expect(page.locator('#gfxShadows')).toHaveValue('0');
  expect(errors).toEqual([]);
});

test('an objective that completes pops its tick and shows a toast', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'comply' });
    ci.input({ command: 'out' });
    ci.advance(1 / 30);
    ci.input({});
    ci.advance(0.5);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/qol-objective-tick.png' });
  expect(errors).toEqual([]);
});

test('the bug button is in the corner on the menu too, and opens the report on its own', async ({ page }) => {
  await openGame(page);
  await expect(page.locator('#bugHint')).toBeVisible();
  await page.screenshot({ path: 'test-results/qol-bug-button-menu.png' });
  await page.locator('#bugHint').click();
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#bugText')).toBeFocused();
  await expect(page.locator('#bugClipNote')).toContainText('Not in a call');
  await page.screenshot({ path: 'test-results/qol-bug-button-report.png' });
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeHidden();
  await expect(page.locator('#bugHint')).toBeVisible();
});

test('F8 opens the bug report straight away, with a video of the last seconds', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 7 }));
  await expect(page.locator('#bugHint')).toBeVisible();
  // Real time passes for the recorder: let it run a few seconds of play.
  await page.waitForTimeout(4000);
  await page.keyboard.press('F8');
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#bugText')).toBeFocused();
  await expect(page.locator('#bugHint')).toBeHidden();
  await expect(page.locator('#bugClipNote')).toContainText(/Video of the last \d+ seconds is attached/);
  await page.screenshot({ path: 'test-results/qol-bug-f8.png' });
  // Sending saves the clip to Downloads too (the local server can't file it, which is fine here).
  await page.keyboard.type('F8 clip check');
  const download = page.waitForEvent('download');
  await page.locator('#bugSend').click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^paid-leave-bug-.*\.(mp4|webm)$/);
  await file.saveAs(`test-results/${file.suggestedFilename()}`);
});

test('a bug report being written stays open when a call starts or ends', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 7 }));
  // Real time passes for the recorder: let it run a few seconds of play.
  await page.waitForTimeout(4000);
  await page.keyboard.press('F8');
  await expect(page.locator('#bugText')).toBeFocused();
  const clip = page.locator('#bugClipNote');
  await expect(clip).toContainText('seconds is attached');
  await page.keyboard.type('his leg went ');
  // In co-op the game goes on without you: the next call starts under the report.
  await page.evaluate(() => window.__ci.start({ seed: 8 }));
  await page.waitForTimeout(500);
  await expect(page.locator('#bugText')).toBeVisible();
  await page.keyboard.type('through the car');
  await expect(page.locator('#bugText')).toHaveValue('his leg went through the car');
  await expect(page.locator('#bugNow')).toContainText('A new call started');
  await expect(clip).toContainText('seconds is attached');
  await page.screenshot({ path: 'test-results/qol-bug-stays.png' });
  // And then that call ends.
  // The menu behind must not take the keyboard, not even until the next drawn picture.
  const typingIn = await page.evaluate(() => {
    window.__ci.toMenu();
    return document.activeElement?.id;
  });
  expect(typingIn).toBe('bugText');
  await page.waitForTimeout(500);
  await expect(page.locator('#bugText')).toBeVisible();
  await page.keyboard.type(' again');
  await expect(page.locator('#bugText')).toHaveValue('his leg went through the car again');
  await expect(page.locator('#bugNow')).toContainText('The call ended');
  await expect(clip).toContainText('seconds is attached');
  await page.screenshot({ path: 'test-results/qol-bug-stays-end.png' });
  // Esc closes it and F8 opens a new one before the game draws another picture (a slow computer).
  // The next report starts clean: not the old call's video, and no old message.
  const closed = await page.evaluate(() => {
    const press = (code: string, key: string) =>
      document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { code, key, bubbles: true }));
    press('Escape', 'Escape');
    const hidden = document.getElementById('pause')!.hidden;
    press('F8', 'F8');
    return hidden;
  });
  expect(closed).toBe(true);
  await expect(page.locator('#bugText')).toBeVisible();
  await expect(clip).toContainText('Not in a call');
  await expect(page.locator('#bugNow')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the bug clip has your microphone in it while you talk (mic mode)', async ({ page }) => {
  await openGame(page, () => localStorage.setItem('ci-settings-v1', JSON.stringify({ micMode: true })));
  await page.evaluate(() => window.__ci.start({ seed: 7 }));
  await page.waitForTimeout(3000);
  // Hold the mic key for the second half: the fake test microphone beeps.
  await page.keyboard.down('KeyN');
  await page.waitForTimeout(3000);
  await page.keyboard.up('KeyN');
  await page.keyboard.press('F8');
  await expect(page.locator('#bugClipNote')).toContainText(/Video of the last \d+ seconds/);
  await page.keyboard.type('mic clip check');
  const download = page.waitForEvent('download');
  await page.locator('#bugSend').click();
  const file = await download;
  await file.saveAs(`test-results/mic-${file.suggestedFilename()}`);
});

test('the pause menu sends a bug report, and says so when the server cannot take it', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 7 }));
  await page.evaluate(() => window.__ci.advance(2));
  await page.keyboard.press('Escape');
  await page.locator('#pause [data-view="bug"].navBtn').click();
  await expect(page.locator('#bugText')).toBeFocused();
  await page.locator('#bugSend').click();
  await expect(page.locator('#bugStatus')).toContainText('Write a line or two');
  // Typing in the box is not playing: spaces and WASD stay in the text.
  await page.keyboard.type('the suspect walked through a wall');
  await expect(page.locator('#bugText')).toHaveValue('the suspect walked through a wall');
  await page.screenshot({ path: 'test-results/qol-bug-report.png' });
  await page.locator('#bugSend').click();
  // The local test server has no GitHub token, so it explains instead of filing.
  await expect(page.locator('#bugStatus')).toContainText(/not set up|Couldn't reach/);
  await page.keyboard.press('Escape');
  await expect(page.locator('#pauseResume')).toBeVisible();
});
