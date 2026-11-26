import { expect, openGame, test } from './fixtures';

const NEIGHBOR = {
  id: 'neighbor',
  name: 'Neighbor',
  start: 'neighborStart',
  exit: 'hallExit',
  odds: { calm: 1 },
  asHappened: 'calm' as const,
};

test('a bystander shows on screen, Q tells them to leave, and they walk out', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate((civ) => {
    const ci = window.__ci;
    ci.start({
      seed: 1,
      driverMode: 'comply',
      levelId: 'apartment',
      suspectAt: 'suspectStart',
      civilians: [civ],
    });
    // Look down the hallway at the neighbor.
    ci.input({ yaw: -Math.PI / 2, pitch: 0 });
    ci.advance(0.5);
  }, NEIGHBOR);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/civilian-hall.png' });
  expect(await page.evaluate(() => window.__ci.world().civilians.length)).toBe(1);
  const shown = await page.evaluate(
    () =>
      (window.__ci as unknown as { viewCivilians(): { visible: boolean; x: number }[] }).viewCivilians()[0]!,
  );
  expect(shown.visible).toBe(true);
  expect(shown.x).toBeCloseTo(9.5, 0);

  await page.keyboard.press('KeyQ');
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__ci.world().events.some((e) => e.type === 'cmd' && (e as { id?: string }).id === 'leave'),
      ),
    )
    .toBe(true);
  // The neighbor answers in a named caption, then walks out past the officer.
  await page.evaluate(() => {
    window.__ci.input({ yaw: Math.PI / 2, pitch: 0 });
    window.__ci.advance(14);
  });
  const civEvents = await page.evaluate(() =>
    window.__ci
      .world()
      .events.filter(
        (e) =>
          e.type === 'civilianLeft' || (e.type === 'speak' && (e as { who?: string }).who === 'civilian'),
      )
      .map((e) => e.type),
  );
  expect(civEvents).toContain('speak');
  expect(civEvents).toContain('civilianLeft');
  expect(await page.evaluate(() => window.__ci.world().civilians[0]!.state)).toBe('gone');
  await page.waitForTimeout(200);
  expect(
    await page.evaluate(
      () =>
        (window.__ci as unknown as { viewCivilians(): { visible: boolean }[] }).viewCivilians()[0]!.visible,
    ),
  ).toBe(false);
  expect(errors).toEqual([]);
});
