import { expect, openGame, test } from './fixtures';

const steps = (log: string[]) => [...new Set(log.filter((s) => s.startsWith('step:')))];

test('footsteps follow the ground, the gate makes a sound, and dispatch keys the radio', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply' });
    const w = ci.world();
    w.driver.exitAt = 999;
    w.officer.pos.x = 0;
    w.officer.pos.z = 20;
    ci.input({ move: { x: 0, z: 1 }, sprint: true });
  });
  // The render loop runs slowly under software GL, so wait on the log instead of a fixed time.
  const heard = () => page.evaluate(() => window.__ci.audio());
  await expect.poll(async () => steps(await heard()), { timeout: 60_000 }).toContain('step:road');

  await page.evaluate(() => {
    const w = window.__ci.world();
    w.officer.pos.x = 5.5;
    w.officer.pos.z = 20;
  });
  await expect.poll(async () => steps(await heard()), { timeout: 60_000 }).toContain('step:gravel');

  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.officer.pos.x = 7.2;
    w.officer.pos.z = 40.4;
    ci.input({ yaw: -Math.PI / 2 - 0.35, interact: true });
    ci.advance(1 / 30);
    ci.input({});
    ci.advance(2); // past the first dispatch call
  });
  await expect.poll(heard, { timeout: 30_000 }).toContain('gate:open');
  await expect.poll(heard, { timeout: 30_000 }).toContain('radio');
  expect(errors).toEqual([]);
});

test('the crickets stop on the menu, menu music plays there, and a new call starts the night again', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  // The first click on the title screen is what lets the browser start sound.
  await page.mouse.click(5, 5);
  const scene = () => page.evaluate(() => window.__ci.soundScene());
  await expect.poll(async () => (await scene()).musicLoaded, { timeout: 60_000 }).toBe(true);
  await expect.poll(async () => (await scene()).music, { timeout: 20_000 }).toBeGreaterThan(0.8);
  expect((await scene()).ambience).toBeLessThan(0.05);

  await page.evaluate(() => window.__ci.start({ seed: 1, driverMode: 'comply' }));
  await expect.poll(async () => (await scene()).ambience, { timeout: 20_000 }).toBeGreaterThan(0.9);
  await expect.poll(async () => (await scene()).music, { timeout: 20_000 }).toBeLessThan(0.05);

  await page.evaluate(() => window.__ci.toMenu());
  await expect.poll(async () => (await scene()).ambience, { timeout: 20_000 }).toBeLessThan(0.05);
  await expect.poll(async () => (await scene()).music, { timeout: 20_000 }).toBeGreaterThan(0.8);
  expect((await scene()).scene).toBe('menu');
  expect(errors).toEqual([]);
});
