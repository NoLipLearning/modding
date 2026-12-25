import { expect, menuTo, openGame, test } from './fixtures';

test('dev menu: traffic stop overrides pin the driver personality, reason and record', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'dev');
  await expect(page.locator('#devPersonality option')).not.toHaveCount(1);
  await page.selectOption('#devPersonality', 'streamer');
  await page.selectOption('#devReason', 'doing 58 in a 35');
  await page.selectOption('#devRecord', 'expired');
  await page.locator('#devCalls .devCall[data-mission=traffic-stop]').click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  const d = await page.evaluate(() => {
    const w = window.__ci.world() as unknown as {
      driver: { personality: { id: string } | null; story: { vars: Record<string, string> } };
    };
    return {
      p: w.driver.personality?.id,
      record: w.driver.story.vars.record,
      reason: w.driver.story.vars.reason,
    };
  });
  expect(d).toEqual({ p: 'streamer', record: 'expired', reason: 'doing 58 in a 35' });
  expect(errors).toEqual([]);
});

test('dev menu: Patrol Shift quick start takes the chosen modifiers and the first-shift switch', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await menuTo(page, 'dev');
  await page.locator('#devModList input[data-mod=taser5]').check();
  await page.locator('#devFirstShift').check();
  await page.locator('#devShiftBtn').click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  const s = await page.evaluate(() => {
    const sh = window.__ci.shift() as unknown as {
      length: number;
      opts: { mods?: string[]; firstShift?: boolean };
    };
    return { length: sh.length, mods: sh.opts.mods, first: sh.opts.firstShift };
  });
  expect(s).toEqual({ length: 900, mods: ['taser5'], first: true });
  await page.evaluate(() => window.__ci.toMenu());
  await expect(page.locator('#menu section[data-screen=dev]')).toBeVisible();
  // Unchecked, on a save that has never finished a shift: the explicit choice wins.
  // The shift asked for pointer lock and __ci.toMenu() doesn't release it (Esc would): click in the page.
  await page.locator('#devFirstShift').evaluate((e: HTMLInputElement) => e.click());
  await expect(page.locator('#devFirstShift')).not.toBeChecked();
  await page.locator('#devShiftBtn').evaluate((e: HTMLButtonElement) => e.click());
  // Usually two seconds; a shift's first picture once held a GitHub machine for over a minute.
  await expect.poll(() => page.evaluate(() => window.__ci.mode()), { timeout: 150_000 }).toBe('play');
  expect(await page.evaluate(() => window.__ci.shift()!.length)).toBe(1800);
  expect(errors).toEqual([]);
});

test('dev menu: career tools set XP and reset the ride-along', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.skipRideAlong());
  await menuTo(page, 'dev');
  await page.selectOption('#devRank', '3');
  await expect(page.locator('#devXp')).toHaveValue('380');
  await page.locator('#devXpApply').click();
  await expect(page.locator('#devCareerNow')).toContainText('Senior Officer of Record');
  expect(
    await page.evaluate(() => (window.__ci.save() as unknown as { career: { xp: number } }).career.xp),
  ).toBe(380);
  await page.locator('#devXp').fill('90');
  await page.locator('#devXpApply').click();
  await expect(page.locator('#devCareerNow')).toContainText('Junior Paperwork Associate');
  // Reset ride-along: Play starts it again.
  await page.locator('#devRideReset').click();
  expect((await page.evaluate(() => window.__ci.save().tutorials)).rideAlong).toBe(false);
  await page.locator('#menu section[data-screen=dev] .back').click();
  await expect(page.locator('#playBtn .newTag')).toBeVisible();
  expect(errors).toEqual([]);
});
