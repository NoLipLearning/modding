import { expect, openGame, test } from './fixtures';

/** Each new call: where the officer stands to look at the suspect (a spot on the way in). */
const CALLS = [
  { id: 'shoplifter', look: { x: -20, z: -15.6 } },
  { id: 'person-in-crisis', look: { x: -28.5, z: 24 } },
  { id: 'bar-fight', look: { x: -17, z: -31 } },
  { id: 'barricaded-man', look: { x: -36.4, z: 46.6 } },
];

for (const call of CALLS)
  test(`new call ${call.id}: arrives, finds the suspect and plays without errors`, async ({
    page,
    errors,
  }) => {
    test.slow();
    await openGame(page);
    await page.evaluate((id) => window.__ci.start({ seed: 7, mission: id, driverMode: 'comply' }), call.id);
    await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
    await page.evaluate(() => {
      const ci = window.__ci;
      const w = ci.world();
      ci.input({
        yaw: Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z)),
        pitch: 0,
      });
      ci.advance(3);
    });
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/${call.id}-arrive.png` });
    await page.evaluate((p) => {
      const ci = window.__ci;
      const w = ci.world();
      // Doors stand open so the camera can see in (the barricaded man's are locked).
      for (const d of (w as unknown as { doors: { open: boolean; locked: boolean }[] }).doors) {
        d.locked = false;
        d.open = true;
      }
      w.officer.pos.x = p.x;
      w.officer.pos.z = p.z;
      const dx = w.driver.pos.x - p.x;
      const dz = w.driver.pos.z - p.z;
      ci.input({ yaw: Math.atan2(-dx, -dz), pitch: -0.04 });
      ci.advance(4);
    }, call.look);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `test-results/${call.id}-suspect.png` });
    const w = await page.evaluate(() => {
      const x = window.__ci.world();
      return { site: x.site?.id, t: x.t, speech: x.events.filter((e) => e.type === 'speak').length };
    });
    expect(w.t).toBeGreaterThan(6);
    expect(w.speech).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
