import { expect, openGame, test } from './fixtures';

test('get in the patrol car, switch the lights on, drive up Main St and get out', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const r = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as {
      officer: { pos: { x: number; z: number }; seated?: boolean };
      cars: { pos: { z: number }; speed: number; lights: boolean }[];
    };
    // At the driver's door of the car parked at the station (3, -93).
    w.officer.pos.x = 4.45;
    w.officer.pos.z = -93.15;
    const look = { yaw: Math.PI, pitch: -0.05 };
    ci.input({ ...look, interact: true });
    ci.advance(1 / 30);
    const seated = !!w.officer.seated;
    ci.input({ ...look, flashlightToggle: true });
    ci.advance(1 / 30);
    const z0 = w.cars[0]!.pos.z;
    ci.input({ ...look, move: { x: 0, z: 1 } });
    ci.advance(2.5);
    const moved = w.cars[0]!.pos.z - z0;
    ci.input({ ...look, move: { x: 0, z: -1 } });
    for (let i = 0; i < 90 && w.cars[0]!.speed > 0.2; i++) ci.advance(1 / 30);
    ci.input({ ...look, interact: true });
    ci.advance(1 / 30);
    ci.input(look);
    ci.advance(0.2);
    return { seated, lights: w.cars[0]!.lights, moved, out: !w.officer.seated };
  });
  expect(r.seated).toBe(true);
  expect(r.lights).toBe(true);
  expect(r.moved).toBeGreaterThan(8);
  expect(r.out).toBe(true);
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/drive-out.png' });
  expect(errors).toEqual([]);
});
