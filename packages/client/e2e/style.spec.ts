import { openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: { pos: V; yaw?: number; weapon: number; seated?: boolean };
  driver: { pos: V; state: string; exitAt: number };
};

/** In-game shots of the chunky faceted look (saved to test-results/style-*.png for review). */
test('style shots', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const shot = async (name: string) => {
    await page.keyboard.press('Tab'); // each new call shows the controls list again: hide it
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/style-${name}.png` });
  };
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 999;
    ci.input({ yaw: w.officer.yaw ?? 0, pitch: -0.05 });
    ci.advance(0.5);
  });
  await shot('street');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    const d = w.driver.pos;
    w.officer.pos.x = d.x + 0.4;
    w.officer.pos.z = d.z + 2.2;
    const dx = d.x - w.officer.pos.x;
    const dz = d.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: -0.02 });
    ci.advance(0.6);
  });
  await shot('driver');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as W;
    w.officer.pos.x = -24;
    w.officer.pos.z = 62;
    ci.input({ yaw: 0, pitch: 0.02 });
    ci.advance(0.5);
  });
  await shot('house');
  await page.evaluate(() => {
    const ci = window.__ci;
    const w2 = ci.world() as unknown as W;
    w2.officer.pos.x = -24;
    w2.officer.pos.z = 94;
    ci.input({ yaw: Math.PI, pitch: 0.02 });
    ci.advance(0.5);
  });
  await shot('house2');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, mission: 'bar-fight' });
    ci.advance(1.5);
  });
  await shot('bar');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as W;
    w.officer.pos.x = 6.45;
    w.officer.pos.z = -93.15;
    const look = { yaw: Math.PI, pitch: -0.05 };
    ci.input({ ...look, interact: true });
    ci.advance(1 / 30);
    ci.input(look);
    ci.advance(0.5);
  });
  await shot('patrol');
  void errors;
});
