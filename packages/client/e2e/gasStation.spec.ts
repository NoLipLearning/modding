import { expect, menuTo, openGame, test } from './fixtures';

test('mission 3: the armed man in the gas station store pulls a gun on the officer', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'calls');
  await page.locator('#missionList .mission').nth(2).click();
  await expect(page.locator('#missionSub')).toHaveText('Mission 03 — Armed man at the gas station');
  await page.screenshot({ path: 'test-results/gas-menu.png' });
  await page.getByRole('button', { name: 'Start call' }).click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  // Under the canopy at the start, looking at the store.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    ci.input({
      yaw: Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z)),
      pitch: 0,
    });
    ci.advance(0.5);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/gas-arrive.png' });
  // Just inside the door, facing him: he sees the officer and goes for the gun.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.officer.pos.x = 27;
    w.officer.pos.z = -25.5;
    const yaw = Math.atan2(-(w.driver.pos.x - 27), -(w.driver.pos.z + 25.5));
    ci.input({ yaw, pitch: -0.05 });
    // He reaches 20 to 35 s after he first sees the officer (the call's reach beat), so wait past that.
    for (let i = 0; i < 90 && w.driver.state !== 'armed'; i++) ci.advance(0.5);
    ci.advance(0.3);
  });
  expect(await page.evaluate(() => window.__ci.world().driver.state)).toBe('armed');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/gas-gun.png' });
  expect(errors).toEqual([]);
});
