import { expect, openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: { pos: V; hp: number; yaw: number; fl?: boolean };
  officers: { pos: V }[];
  driver: { pos: V; state: string; exitAt: number; beatAt: number };
  civilians: { id: string; pos: V }[];
};

/** Sculpted bodies: a clean close-up, wounds carved by real shots, and the look on other people. */
test('sculpted bodies: face and chest, bullets carve craters, civilians and officers', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  const frame = (dist: number, height: number, side = 0) =>
    page.evaluate(
      ([d, h, s]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as W;
        const t = w.driver.pos;
        w.officer.pos.x = t.x + s;
        w.officer.pos.z = t.z + d;
        const dx = t.x - w.officer.pos.x;
        const dz = t.z - w.officer.pos.z;
        ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(h - 1.38, Math.hypot(dx, dz)) });
        ci.advance(0.35);
      },
      [dist, height, side] as const,
    );

  // (a) the suspect standing unhurt, about 1.5 m away.
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'fight' });
    const w = ci.world() as unknown as W;
    w.officer.hp = 100000;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.driver.beatAt = w.t + 1000; // keep him standing while the camera is set up
  });
  await page.keyboard.press('Tab'); // hide the controls list
  expect(await page.evaluate(() => (window.__ci.world() as unknown as W).driver.state)).toBe('standing');
  // The flashlight at close range blows a face out to white, so the first close-up is lit by the street.
  const flash = (on: boolean) =>
    page.evaluate((on) => {
      const ci = window.__ci;
      if (!!(ci.world() as unknown as W).officer.fl !== on) {
        ci.input({ flashlightToggle: true });
        ci.advance(1 / 30);
        ci.input({});
      }
    }, on);
  await flash(false);
  await frame(1.5, 1.5);
  await page.screenshot({ path: 'test-results/sculpt-face-chest.png' });
  await flash(true);
  await frame(3.2, 1.5, 0.9);
  await page.screenshot({ path: 'test-results/sculpt-face-lit.png' });
  await flash(false);
  const before = await page.evaluate(() => window.__ci.stats().decals);

  // (b) shot two or three times: one in the chest while he stands, then the rest.
  const shoot = (h: number, at: number) =>
    page.evaluate(
      ([h, at]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as W;
        const dx = w.driver.pos.x + at - w.officer.pos.x;
        const dz = w.driver.pos.z - w.officer.pos.z;
        const aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(h - 1.38, Math.hypot(dx, dz)), aim: true };
        ci.input(aim);
        ci.advance(0.5);
        ci.input({ ...aim, fire: true });
        ci.advance(1 / 30);
        ci.input({ ...aim, aim: false });
        ci.advance(0.12);
      },
      [h, at] as const,
    );
  await frame(1.5, 1.4);
  await shoot(1.3, 0.04);
  await page.screenshot({ path: 'test-results/sculpt-wounds.png' });
  await shoot(1.5, 0.02);
  await shoot(1.62, -0.01);
  const after = await page.evaluate(() => window.__ci.stats().decals);
  expect(after).toBeGreaterThan(before);
  // He is down now; look at him from the open side.
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as W;
    ci.advance(1.5);
    const p = ci.driverPelvis() ?? { x: w.driver.pos.x, y: 0.3, z: w.driver.pos.z };
    w.officer.pos.x = p.x + 1.1;
    w.officer.pos.z = p.z - 0.9;
    const dx = p.x - w.officer.pos.x;
    const dz = p.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(0.35 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.4);
  });
  await page.screenshot({ path: 'test-results/sculpt-wounds-down.png' });
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as W;
    const p = ci.driverPelvis() ?? { x: w.driver.pos.x, y: 0.3, z: w.driver.pos.z };
    w.officer.pos.x = p.x + 0.75;
    w.officer.pos.z = p.z - 0.6;
    const dx = p.x - w.officer.pos.x;
    const dz = p.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(0.1 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.3);
  });
  await page.screenshot({ path: 'test-results/sculpt-wounds-close.png' });

  // (c) a bystander and a second officer.
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, mission: 'bar-fight' });
    ci.advance(1.5);
    const w = ci.world() as unknown as W;
    const c = w.civilians[0]!;
    w.officer.pos.x = c.pos.x + 0.5;
    w.officer.pos.z = c.pos.z + 2.2;
    const dx = c.pos.x - w.officer.pos.x;
    const dz = c.pos.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.3 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.3);
  });
  await page.keyboard.press('Tab');
  await flash(false);
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as W;
    const c = w.civilians[0]!;
    w.officer.pos.x = c.pos.x + 0.5;
    w.officer.pos.z = c.pos.z + 2.0;
    const dx = c.pos.x - w.officer.pos.x;
    const dz = c.pos.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.3 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.2);
  });
  await page.screenshot({ path: 'test-results/sculpt-civilian.png' });
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply', officers: ['Reyes'] });
    ci.advance(0.5);
    const w = ci.world() as unknown as W;
    const o = w.officers[1]!;
    w.officer.pos.x = o.pos.x + 0.6;
    w.officer.pos.z = o.pos.z + 2.0;
    const dx = o.pos.x - w.officer.pos.x;
    const dz = o.pos.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.4 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.3);
  });
  await page.keyboard.press('Tab');
  await page.evaluate(() => window.__ci.advance(0.3));
  await page.screenshot({ path: 'test-results/sculpt-officer.png' });
  expect(errors).toEqual([]);
});
