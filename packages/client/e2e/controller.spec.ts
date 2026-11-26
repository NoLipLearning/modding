import { expect, openGame, test } from './fixtures';

test('X opens the yard gate, and the gate swings open on screen', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply' });
    const w = ci.world();
    w.driver.exitAt = 999;
    w.officer.pos.x = 7.2;
    w.officer.pos.z = 40.4;
    ci.input({ yaw: -Math.PI / 2 - 0.35, pitch: -0.15 });
    ci.advance(0.5);
  });
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/gate-closed.png' });
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.input({ yaw: -Math.PI / 2 - 0.35, pitch: -0.15, interact: true });
    ci.advance(1 / 30);
    ci.input({ yaw: -Math.PI / 2 - 0.35, pitch: -0.15 });
    ci.advance(1);
  });
  expect(await page.evaluate(() => window.__ci.world().events.some((e) => e.type === 'door'))).toBe(true);
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/gate-open.png' });
  expect(errors).toEqual([]);
});

test('holding E leans the bodycam to the right', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply' });
    const w = ci.world();
    // Open road, facing up the street toward the stopped sedan.
    w.officer.pos.x = 0;
    w.officer.pos.z = -1;
    ci.advance(0.5);
  });
  await page.waitForTimeout(500);
  await page.keyboard.down('KeyE');
  await expect
    .poll(() =>
      page.evaluate(() => (window.__ci.world() as unknown as { officer: { lean: number } }).officer.lean),
    )
    .toBeGreaterThan(0.8);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/lean-right.png' });
  await page.keyboard.up('KeyE');
  expect(errors).toEqual([]);
});
