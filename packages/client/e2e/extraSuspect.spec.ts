import { drawnFrames, expect, noScript, openGame, test } from './fixtures';

test('the shoplifting call has a lookout: he is drawn, takes orders, and shows on the review', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 7, mission: 'shoplifter', driverMode: 'comply' }));
  await noScript(page);
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  const at = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as {
      officer: { pos: { x: number; y: number; z: number }; yaw: number };
      extras: { pos: { x: number; z: number }; extra: { label: string } }[];
    };
    const l = w.extras[0]!;
    // Stand a few steps from the lookout, facing him, and tell him to show his hands.
    w.officer.pos = { x: l.pos.x + 4, y: 0, z: l.pos.z };
    const yaw = Math.atan2(-(l.pos.x - w.officer.pos.x), -(l.pos.z - w.officer.pos.z));
    w.officer.yaw = yaw;
    ci.input({ yaw, pitch: -0.05 });
    ci.advance(0.5);
    return { n: w.extras.length, label: l.extra.label };
  });
  expect(at).toEqual({ n: 1, label: 'Lookout' });
  await page.keyboard.press('KeyT');
  await drawnFrames(page, 2);
  const state = await page.evaluate(() => {
    const ci = window.__ci;
    ci.advance(3);
    const w = ci.world() as unknown as { extras: { state: string }[] };
    return w.extras[0]!.state;
  });
  expect(state).toBe('hands_up');
  await drawnFrames(page, 2);
  await page.screenshot({ path: 'test-results/extra-suspect-lookout.png' });

  // End the call: the review lists the lookout under "Also on scene".
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.mission.ended = true;
    w.mission.endAt = (w as unknown as { t: number }).t;
    ci.advance(0.3);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 60_000 });
  await expect(page.locator('#extraOutcomes')).toContainText('Lookout');
  expect(errors).toEqual([]);
});
