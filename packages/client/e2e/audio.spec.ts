import { expect, openGame, test } from './fixtures';

const steps = (log: string[]) => [...new Set(log.filter((s) => s.startsWith('step:')))];

test('footsteps follow the ground, the gate makes a sound, and dispatch keys the radio', async ({
  page,
  errors,
}) => {
  test.setTimeout(240_000);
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
