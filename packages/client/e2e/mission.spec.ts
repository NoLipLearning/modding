import { expect, openGame, test } from './fixtures';

test('objectives show on the HUD, tick off as they happen and appear on the review', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'comply' });
    ci.input({ command: 'out' });
    ci.advance(1 / 30);
    ci.input({});
    ci.advance(0.5);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/objectives-hud.png' });
  const status = () =>
    page.evaluate(() =>
      window.__ci
        .world()
        .events.filter((e) => e.type === 'objective')
        .map((e) => `${(e as unknown as { id: string }).id}:${(e as unknown as { status: string }).status}`),
    );
  expect(await status()).toEqual(['contact:done']);

  await page.evaluate(() => {
    const ci = window.__ci;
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
  expect(await status()).toEqual(['contact:done', 'custody:done', 'home:done']);
  await expect(page.locator('#review')).toBeVisible();
  const rows = page.locator('#review .objectives li');
  await expect(rows).toHaveCount(4);
  await expect(rows.nth(1)).toHaveAttribute('data-status', 'done');
  await expect(rows.nth(2)).toHaveAttribute('data-status', 'open');
  await page.screenshot({ path: 'test-results/objectives-review.png' });
  expect(errors).toEqual([]);
});
