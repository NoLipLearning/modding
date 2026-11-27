import { expect, openGame, test } from './fixtures';

test('both missions play on the patrol map at one of its sites', async ({ page, errors }) => {
  await openGame(page);
  // Mission 1 at a roadside stop on Main St: the site brings its two cars and the driver steps out there.
  const stop = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 2,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-south',
      driverMode: 'comply',
    });
    const w = ci.world();
    w.driver.exitAt = 0;
    ci.input({ yaw: Math.PI, pitch: 0 });
    for (let i = 0; i < 40 && w.driver.state === 'in_car'; i++) ci.advance(0.1);
    return { level: w.level.id, site: w.site?.id, state: w.driver.state, z: w.driver.pos.z };
  });
  expect(stop).toMatchObject({ level: 'neighborhood', site: 'main-st-south' });
  expect(stop.state).not.toBe('in_car');
  expect(stop.z).toBeLessThan(-25);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/patrol-map-stop.png' });

  // Mission 2 in one of the placed apartment buildings: you walk in from the street.
  const inside = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 2,
      mission: 'domestic-3b',
      levelId: 'neighborhood',
      site: 'alder-court',
      driverMode: 'comply',
    });
    const w = ci.world();
    w.officer.pos.x = 8.6;
    w.officer.pos.z = 10.9;
    ci.input({ yaw: -Math.PI / 2, pitch: 0, move: { x: 0, z: 1 } });
    ci.advance(1.5);
    ci.input({ yaw: -Math.PI / 2, pitch: 0 });
    return { x: w.officer.pos.x, rooms: w.rooms.length };
  });
  expect(inside.x).toBeGreaterThan(10.5);
  expect(inside.rooms).toBe(5);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/patrol-map-apartment.png' });
  expect(errors).toEqual([]);
});
