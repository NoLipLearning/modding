import { expect, openGame, test } from './fixtures';

test('new players see the ride-along first, and it plays through to the review', async ({ page, errors }) => {
  await openGame(page);
  // Play is the first button, and for a new hire it starts the ride-along.
  const first = page.locator('#menu .home .mainNav .navBtn').first();
  await expect(first).toHaveAttribute('id', 'playBtn');
  await expect(first.locator('.newTag')).toBeVisible();
  await first.click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(await page.evaluate(() => window.__ci.tutorial()?.id)).toBe('intro');

  // It is a guided shift in town: the patrol car is right there.
  expect(await page.evaluate(() => window.__ci.world().level.id)).toBe('neighborhood');
  // A new-player bot plays it through, in one evaluate (the page's own frames step the sim too).
  const seen = await page.evaluate(() => {
    const ci = window.__ci;
    ci.autopilot(7);
    const ids: string[] = [];
    for (let i = 0; i < 30 * 900 && ci.mode() === 'play'; i++) {
      ci.advance(1 / 30);
      const id = ci.tutorial()?.id;
      if (id && ids.at(-1) !== id) ids.push(id);
    }
    ci.autopilot(null);
    return ids;
  });
  for (const id of ['walk', 'answer', 'getIn', 'lights', 'drive', 'approach', 'out', 'cuff', 'clear'])
    expect(seen, id).toContain(id);
  await expect(page.locator('#review')).toBeVisible();
  const save = await page.evaluate(() => window.__ci.save().tutorials);
  expect(save.rideAlong).toBe(true);
  expect(errors).toEqual([]);
});

test('Esc offers Skip tutorial; skipping goes to the menu and Play opens the Play screen', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.rideAlong());
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await page.locator('#pauseSkip').click();
  await expect(page.locator('#pauseAsk')).toHaveText('Skip the tutorial?');
  await page.locator('#pauseYes').click();
  await expect(page.locator('#menu')).toBeVisible();
  expect((await page.evaluate(() => window.__ci.save().tutorials)).rideAlong).toBe(true);
  // Play now opens the Play screen, where the ride-along can still be replayed.
  await expect(page.locator('#playBtn .newTag')).toBeHidden();
  await page.locator('#playBtn').click();
  await expect(page.locator('#menu section[data-screen=shift]')).toBeVisible();
  await expect(page.locator('#rideBtn')).toBeVisible();
  expect(errors).toEqual([]);
});

test('a normal call has no skip button, and the tutorial is not on the call list', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await page.evaluate(() => window.__ci.start({ seed: 1, driverMode: 'comply' }));
  await page.keyboard.press('Escape');
  await expect(page.locator('#pause')).toBeVisible();
  await expect(page.locator('#pauseSkip')).toBeHidden();
  await page.evaluate(() => window.__ci.toMenu());
  expect(await page.locator('#missionList .mission[data-mission=ride-along]').count()).toBe(0);
  expect(errors).toEqual([]);
});

test('a key hint appears when it matters and the use outline finds the driver', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world();
    // He steps out; stand a few metres off, looking at him, flashlight off.
    w.officer.pos.x = -2.6;
    w.officer.pos.z = 3.2;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    ci.input({ flashlightToggle: true });
    ci.advance(1 / 30);
    // Keep looking at him: the page's own frames use this input too.
    ci.input({ yaw: Math.atan2(-(w.driver.pos.x - w.officer.pos.x), -(w.driver.pos.z - w.officer.pos.z)) });
    ci.advance(4);
  });
  await expect.poll(() => page.evaluate(() => window.__ci.hint()?.id), { timeout: 60_000 }).toBeTruthy();
  const hint = await page.evaluate(() => window.__ci.hint());
  expect(['light', 'talk']).toContain(hint!.id);
  await expect
    .poll(() => page.evaluate(() => window.__ci.useTarget()?.kind), { timeout: 60_000 })
    .toBe('person');
  expect(errors).toEqual([]);
});

test('the hints toggle in Settings turns hints off', async ({ page, errors }) => {
  await openGame(page);
  await page.locator('#menu .home [data-go=settings]').click();
  await page.locator('#setTabAll').click();
  await page.locator('label[for=keyHintsOff]').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}').hints)).toBe(
    false,
  );
  expect(errors).toEqual([]);
});

// Plan B5: the ride-along works whatever time of day it rolls (it is pinned to dusk, but a player can
// replay it from Settings and a change could unpin it), with the town's lighting at each.
for (const time of ['day', 'dusk', 'night'] as const)
  test(`a new player's bot finishes the ride-along at ${time}`, async ({ page, errors }) => {
    test.slow();
    await openGame(page);
    const seen = await page.evaluate((time) => {
      const ci = window.__ci;
      ci.start({ rideAlong: true, time } as never);
      ci.autopilot(11);
      const ids: string[] = [];
      for (let i = 0; i < 30 * 900 && ci.mode() === 'play'; i++) {
        ci.advance(1 / 30);
        const id = ci.tutorial()?.id;
        if (id && ids.at(-1) !== id) ids.push(id);
      }
      ci.autopilot(null);
      return ids;
    }, time);
    for (const id of ['walk', 'answer', 'getIn', 'drive', 'approach', 'cuff', 'clear'])
      expect(seen, id).toContain(id);
    await expect(page.locator('#review')).toBeVisible();
    expect(errors).toEqual([]);
  });
