import { expect, openGame, test } from './fixtures';

test('the apartment interior renders: hallway door, then the living room through the open door', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply', levelId: 'apartment', suspectAt: 'suspectStart' });
    ci.input({ yaw: Math.PI, pitch: 0 });
    ci.advance(0.5);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/interior-hallway.png' });
  // F at the door opens it; walking forward goes into the living room.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.officer.pos.x = 1.95;
    w.officer.pos.z = -0.7;
    ci.input({ interact: true, yaw: Math.PI, pitch: 0 });
    ci.advance(1 / 30);
    ci.input({ yaw: Math.PI, pitch: 0 });
    ci.advance(0.8);
    ci.input({ yaw: Math.PI, pitch: -0.05, move: { x: 0, z: 1 } });
    ci.advance(1.2);
    ci.input({ yaw: Math.PI + 0.5, pitch: -0.05 });
    ci.advance(0.4);
  });
  const z = await page.evaluate(() => window.__ci.world().officer.pos.z);
  expect(z).toBeGreaterThan(0.5);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/interior-living.png' });
  expect(errors).toEqual([]);
});
