import { expect, openGame, test } from './fixtures';

test('peek cracks the door, a kick slams it open, and clearing the living room is called out', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply', levelId: 'apartment', suspectAt: 'suspectStart' });
    const w = ci.world();
    w.officer.pos.x = 1.95;
    w.officer.pos.z = -0.75;
    ci.input({ yaw: Math.PI, pitch: 0, peek: true });
    ci.advance(1 / 30);
    ci.input({ yaw: Math.PI, pitch: 0 });
    ci.advance(0.6);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/clearing-peek.png' });
  // Sounds are logged when the next frame draws, so wait for it.
  await expect.poll(() => page.evaluate(() => window.__ci.audio())).toContain('door:peek');

  await page.evaluate(() => {
    const ci = window.__ci;
    ci.input({ yaw: Math.PI, pitch: 0, kick: true });
    ci.advance(1 / 30);
    ci.input({ yaw: Math.PI, pitch: 0 });
    ci.advance(0.4);
    // Control the suspect, then step in and look around.
    (ci.world().driver as { state: string }).state = 'prone';
    const w = ci.world();
    w.officer.pos.z = 0.5;
    for (const yaw of [Math.PI, Math.PI - 0.9, Math.PI + 0.9]) {
      ci.input({ yaw, pitch: 0 });
      ci.advance(0.5);
    }
  });
  await expect.poll(() => page.evaluate(() => window.__ci.audio())).toContain('door:kick');
  // He calls it out once the man on the floor has finished shouting (lines take their turns).
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__ci
          .world()
          .events.filter((e) => e.type === 'roomCleared' || e.type === 'speak')
          .map((e) => (e as unknown as { text?: string; id?: string }).text ?? e.type),
      ),
    )
    .toContain('Living room clear!');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/clearing-living.png' });
  expect(errors).toEqual([]);
});
