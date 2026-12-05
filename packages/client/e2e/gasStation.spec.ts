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

test('the Quik Fuel video cuts to the store security camera for the shooting', async ({ page, errors }) => {
  test.slow();
  await openGame(page, () => {
    if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
  });
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ mission: 'gas-station-armed', seed: 4 });
    const w = ci.world();
    w.officer.hp = 100000;
    w.officer.pos.x = 27;
    w.officer.pos.z = -25.5;
    const face = () => {
      const dx = w.driver.pos.x - w.officer.pos.x;
      const dz = w.driver.pos.z - w.officer.pos.z;
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.25 - 1.38, Math.hypot(dx, dz)), aim: true };
    };
    ci.input(face());
    for (let i = 0; i < 90 && w.driver.state !== 'armed'; i++) ci.advance(0.5);
    for (let i = 0; i < 10 && w.driver.state !== 'down'; i++) {
      ci.input(face());
      ci.advance(0.6);
      ci.input({ ...face(), fire: true });
      ci.advance(1 / 30);
    }
    ci.input({});
    ci.advance(2);
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.advance(0.5);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 60_000 });
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.waitForFunction(() => window.__ci.mode() === 'video');
  const seen = await page.evaluate(() => {
    const ci = window.__ci;
    for (let i = 0; i < 600; i++) {
      ci.videoAdvance(0.25);
      if (ci.videoShot() === 'sec') return true;
    }
    return false;
  });
  expect(seen).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/video-security-cam.png' });
  expect(errors).toEqual([]);
});
