import { drawnFrames, expect, openGame, test } from './fixtures';

/**
 * A new shader program mid-call means a frame stalls while the GPU builds it (a second or so on
 * a laptop). Toggling the flashlight, backup pulling up with its light bar, and the usual orders
 * must all reuse the programs built when the call started.
 */
test('flashlight, backup and orders build no new shaders mid-call', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply' });
    ci.advance(1);
  });
  // Let a few frames draw so every program the scene starts with is built.
  await drawnFrames(page, 6);
  const before = await page.evaluate(() => window.__ci.programs());
  const namesBefore = await page.evaluate(() => window.__ci.programNames());
  const step = async (input: object, seconds: number) => {
    await page.evaluate(
      ([i, s]) => {
        window.__ci.input(i as object);
        window.__ci.advance(1 / 30);
        window.__ci.input({});
        window.__ci.advance(s as number);
      },
      [input, seconds] as const,
    );
    await drawnFrames(page, 3);
  };
  await step({ flashlightToggle: true }, 0.2);
  await step({ flashlightToggle: true }, 0.2);
  await step({ command: 'leave' }, 0.5);
  await step({ command: 'backup' }, 0.2);
  // Look back down the road so Unit 14's car and its light bar are drawn as he pulls up.
  await step({ yaw: 0, pitch: -0.02 }, 24);
  const after = await page.evaluate(() => window.__ci.programs());
  const fresh = (await page.evaluate(() => window.__ci.programNames())).filter(
    (n) => !namesBefore.includes(n),
  );
  expect(after - before, `programs before ${before}, after ${after}: ${fresh.join(' ; ')}`).toBe(0);
  expect(errors).toEqual([]);
});

/** Chips, craters, cracked and shot-out glass and dust are all built up front: shooting compiles nothing. */
test('bullet impacts build no new shaders', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as { officer: { hp: number }; driver: { exitAt: number } };
    w.officer.hp = 100000;
    w.driver.exitAt = 999;
    ci.advance(1);
  });
  await drawnFrames(page, 6);
  const before = await page.evaluate(() => window.__ci.programs());
  const namesBefore = await page.evaluate(() => window.__ci.programNames());
  const fire = (from: [number, number], to: [number, number, number], n: number) =>
    page.evaluate(
      ([from, to, n]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as { officer: { pos: { x: number; z: number } } };
        w.officer.pos.x = from[0];
        w.officer.pos.z = from[1];
        for (let i = 0; i < n; i++) {
          const dx = to[0] - from[0];
          const dz = to[2] - from[1];
          const aim = {
            yaw: Math.atan2(-dx, -dz),
            pitch: Math.atan2(to[1] - 1.38, Math.hypot(dx, dz)),
            aim: true,
          };
          ci.input(aim);
          ci.advance(0.6);
          ci.input({ ...aim, fire: true });
          ci.advance(1 / 30);
          ci.input({ ...aim, aim: false });
          ci.advance(0.35);
        }
      },
      [from, to, n] as const,
    );
  await fire([-9.5, 2.5], [-15.5, 1.4, 5], 2); // a house wall
  await fire([-0.6, 5.6], [-3.75, 0.65, 5.8], 1); // car paint
  await fire([-0.6, 6.1], [-3.8, 1.2, 6.1], 3); // a car window, until it goes
  await fire([-4.5, 14.5], [-8.1, 0.55, 12.4], 1); // a bin
  await fire([-0.6, 5.6], [-3, 0, 4], 1); // the road
  await drawnFrames(page, 6);
  const after = await page.evaluate(() => window.__ci.programs());
  const fresh = (await page.evaluate(() => window.__ci.programNames())).filter(
    (n) => !namesBefore.includes(n),
  );
  expect(after - before, `programs before ${before}, after ${after}: ${fresh.join(' ; ')}`).toBe(0);
  expect(await page.evaluate(() => window.__ci.stats().decals)).toBeGreaterThan(5);
  expect(errors).toEqual([]);
});

/** Report 509, "lag spikes when shooting": the first hit on a person and the car catching fire build nothing either. */
test('shooting somebody and setting the car alight build no new shaders', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 220085609, mission: 'slumped-driver', time: 'night' });
    ci.advance(1);
  });
  await drawnFrames(page, 6);
  const namesBefore = await page.evaluate(() => window.__ci.programNames());
  const seen = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as {
      officer: { pos: { x: number; y: number; z: number }; mag?: number };
      driver: { pos: { x: number; z: number } };
      events: { type: string }[];
    };
    const [o, d] = [w.officer, w.driver];
    o.pos.x = d.pos.x - 3;
    o.pos.z = d.pos.z + 0.5;
    const at = { weapon: 1, aim: true, yaw: Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z)) };
    for (let i = 0; i < 16; i++) {
      ci.input({ ...at, pitch: Math.atan2(-0.4, 3) });
      ci.advance(0.3);
      o.mag = 15;
      ci.input({ ...at, pitch: Math.atan2(-0.4, 3), fire: true });
      ci.advance(1 / 30);
    }
    ci.input({ ...at, pitch: -0.1 });
    return w.events.map((e) => e.type);
  });
  expect(seen).toContain('shot');
  expect(seen).toContain('fire');
  await drawnFrames(page, 3);
  // The ambulance and backup that this brings.
  await page.evaluate(() => window.__ci.advance(25));
  await drawnFrames(page, 3);
  const fresh = (await page.evaluate(() => window.__ci.programNames())).filter(
    (n) => !namesBefore.includes(n),
  );
  expect(fresh.join(' ; ')).toBe('');
  expect(errors).toEqual([]);
});
