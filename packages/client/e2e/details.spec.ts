import { expect, openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
type DW = {
  t: number;
  officer: { pos: V; seated?: boolean };
  driver: { pos: V; state: string; exitAt: number };
  civilians: { id: string; pos: V }[];
  events: { type: string; t: number; id?: string }[];
};

/** Car interiors: the patrol car from the driver's seat, and a civilian car through its window. */
test('cars have an inside: seats, dash, wheel and (in the patrol car) the cage and laptop', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const seated = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as DW;
    w.officer.pos.x = 4.45;
    w.officer.pos.z = -93.15;
    ci.input({ yaw: Math.PI, pitch: -0.05, interact: true });
    ci.advance(1 / 30);
    ci.input({ yaw: Math.PI + 0.35, pitch: -0.32 });
    ci.advance(0.6);
    return !!w.officer.seated;
  });
  expect(seated).toBe(true);
  await page.screenshot({ path: 'test-results/interior-patrol.png' });
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.input({ yaw: Math.PI, pitch: -0.12 });
    ci.advance(0.6);
  });
  await page.screenshot({ path: 'test-results/interior-patrol-ahead.png' });
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as DW;
    w.driver.exitAt = 999;
    ci.advance(0.2);
    // Beside the sedan's passenger side, looking in through the window.
    const at = w.driver.pos;
    w.officer.pos = { x: at.x - 1.7, y: 0, z: at.z + 0.6 };
    const yaw = Math.atan2(-(at.x - w.officer.pos.x), -(at.z - w.officer.pos.z));
    ci.input({ yaw, pitch: -0.35 });
    ci.advance(0.5);
  });
  await page.screenshot({ path: 'test-results/interior-sedan.png' });
  expect(errors).toEqual([]);
});

/** A punch in the bar fight knocks the man who takes it back, and he wobbles as he recovers. */
test('a punch knocks the body back (hit wobble)', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const hit = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, mission: 'bar-fight' });
    const w = ci.world() as unknown as DW;
    for (let i = 0; i < 6000 && !w.events.some((e) => e.type === 'brawlHit'); i++) ci.advance(1 / 30);
    const e = w.events.find((x) => x.type === 'brawlHit');
    if (!e) return null;
    const c = w.civilians.find((x) => x.id === e.id)!;
    const d = w.driver.pos;
    // Side on to the two of them, a few metres off.
    const mx = (c.pos.x + d.x) / 2;
    const mz = (c.pos.z + d.z) / 2;
    const ax = c.pos.z - d.z;
    const az = -(c.pos.x - d.x);
    const l = Math.hypot(ax, az) || 1;
    w.officer.pos = { x: mx + (ax / l) * 3.5, y: 0, z: mz + (az / l) * 3.5 };
    const yaw = Math.atan2(-(mx - w.officer.pos.x), -(mz - w.officer.pos.z));
    ci.input({ yaw, pitch: -0.1 });
    return { since: w.t - e.t };
  });
  expect(hit).not.toBeNull();
  for (const k of [0, 1, 2, 3]) {
    await page.screenshot({
      path: `test-results/jolt-${k}.png`,
      clip: { x: 440, y: 160, width: 400, height: 340 },
    });
    await page.evaluate(() => window.__ci.advance(0.07));
  }
  expect(errors).toEqual([]);
});
