import { expect, menuTo, openGame, test } from './fixtures';

test('mission 2: the suspect in the apartment grabs a knife and comes at the officer', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'calls');
  await page.locator('#missionList .mission').nth(1).click();
  await page.getByRole('button', { name: 'Start call' }).click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await page.evaluate(() => {
    const ci = window.__ci;
    // Through the front door, standing in the living room facing him.
    const w = ci.world();
    w.officer.pos.x = 2;
    w.officer.pos.z = 0.9;
    const yaw = Math.atan2(-(w.driver.pos.x - 2), -(w.driver.pos.z - 0.9));
    ci.input({ yaw, pitch: -0.05 });
    // The talk at the door plays first; an officer who answers nothing uses up his patience.
    for (let i = 0; i < 300 && w.driver.state !== 'armed'; i++) ci.advance(0.5);
    ci.advance(0.3);
  });
  expect(await page.evaluate(() => window.__ci.world().driver.state)).toBe('armed');
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/domestic-knife.png' });
  const said = await page.evaluate(() =>
    window.__ci
      .world()
      .events.filter((e) => e.type === 'reveal')
      .map((e) => (e as unknown as { item: string }).item),
  );
  expect(said).toEqual(['knife']);
  // He comes at him and cuts: how soon depends on where the two stood when the picture was taken.
  await page.evaluate(() => {
    const ci = window.__ci;
    for (let i = 0; i < 40 && ci.world().officer.hp >= 100; i++) ci.advance(0.5);
  });
  expect(await page.evaluate(() => window.__ci.world().officer.hp)).toBeLessThan(100);
  expect(errors).toEqual([]);
});
