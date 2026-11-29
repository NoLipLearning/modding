import { expect, openGame, test } from './fixtures';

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
  await page.waitForTimeout(1500);
  const before = await page.evaluate(() => window.__ci.programs());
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
    await page.waitForTimeout(500);
  };
  await step({ flashlightToggle: true }, 0.2);
  await step({ flashlightToggle: true }, 0.2);
  await step({ command: 'leave' }, 0.5);
  await step({ command: 'backup' }, 0.2);
  // Look back down the road so Unit 14's car and its light bar are drawn as he pulls up.
  await step({ yaw: 0, pitch: -0.02 }, 24);
  const after = await page.evaluate(() => window.__ci.programs());
  expect(after - before, `programs before ${before}, after ${after}`).toBe(0);
  expect(errors).toEqual([]);
});
