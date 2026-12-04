import { expect, openGame, test } from './fixtures';

// Places-and-calls plan, step P5: the Paid Leave PD front lobby has an inside.
test('the station lobby has an inside', async ({ page }, info) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', time: 'dusk' });
    // On the pavement outside the station, looking at the lobby door (yaw 0 looks toward -z).
    const o = ci.world()!.officer;
    o.pos.x = 22.1;
    o.pos.z = -85.5;
    ci.input({ yaw: 0 });
    ci.advance(0.5);
  });
  await page.screenshot({ path: info.outputPath('front.png') });
  const inside = await page.evaluate(() => {
    const ci = window.__ci;
    const o = ci.world()!.officer;
    o.pos.x = 22.6;
    o.pos.z = -90.2;
    ci.input({ yaw: 0 });
    ci.advance(0.5);
    return { x: o.pos.x, z: o.pos.z };
  });
  // Nothing pushed the officer back out of a solid block.
  expect(inside.x).toBeCloseTo(22.6, 0);
  expect(inside.z).toBeCloseTo(-90.2, 0);
  await page.screenshot({ path: info.outputPath('inside.png') });
});
