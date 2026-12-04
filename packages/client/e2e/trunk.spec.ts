import { expect, openGame, test } from './fixtures';

// Plan 08, step K1: the patrol car's trunk opens to show what is inside.
test('the trunk lid comes up and the spike strips are inside', async ({ page }, info) => {
  await openGame(page);
  const strips = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', time: 'day' });
    // The trunk test needs a few fields the shared TestWorld type leaves out.
    const w = ci.world() as unknown as {
      walkers: unknown[];
      cars: { pos: { x: number; z: number }; yaw: number; strips?: number }[];
      officer: { pos: { x: number; z: number } };
    };
    w.walkers = [];
    const car = w.cars[0]!;
    // Two metres behind the trunk, looking at it (the sim's carPoint, then face the car).
    const at = (lx: number, lz: number) => ({
      x: car.pos.x + lx * Math.cos(car.yaw) + lz * Math.sin(car.yaw),
      z: car.pos.z - lx * Math.sin(car.yaw) + lz * Math.cos(car.yaw),
    });
    const p = at(0, -2.95);
    w.officer.pos.x = p.x;
    w.officer.pos.z = p.z;
    const toCar = Math.atan2(-(car.pos.x - p.x), -(car.pos.z - p.z));
    ci.input({ yaw: toCar, pitch: -0.5, interact: true });
    ci.advance(0.1);
    ci.input({ yaw: toCar, pitch: -0.5 });
    // Step back so the camera sees the open trunk.
    const back = at(0, -4.6);
    w.officer.pos.x = back.x;
    w.officer.pos.z = back.z;
    ci.advance(0.5);
    return car.strips;
  });
  expect(strips).toBe(1);
  expect(
    await page.evaluate(
      () => (window.__ci.world() as unknown as { officer: { strip?: boolean } }).officer.strip,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath('trunk-open.png') });
});
