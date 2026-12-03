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

  // One evaluate for the whole script: between calls the page's own frame loop steps the sim too.
  const seen = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    const ids: string[] = [];
    const cur = () => ci.tutorial()?.id ?? 'done';
    const go = (id: string, input: () => object, maxTicks: number) => {
      for (let i = 0; i < maxTicks && cur() === id; i++) {
        ci.input(input());
        ci.advance(1 / 30);
        const c = cur();
        if (c !== id) ids.push(id);
      }
      ci.input({});
    };
    const toward = (x: number, z: number) => ({
      yaw: Math.atan2(-(x - w.officer.pos.x), -(z - w.officer.pos.z)),
    });
    go('intro', () => ({}), 30 * 12);
    go('move', () => ({ move: { x: 0, z: 1 }, yaw: w.officer.yaw + 0.05 }), 30 * 30);
    go('light', () => ({ flashlightToggle: true }), 30 * 5);
    go('approach', () => ({ ...toward(-2.88, 7.15), move: { x: 0, z: 1 } }), 30 * 30);
    go('order', () => ({ command: 'engine' }), 30 * 4);
    go('license', () => ({ ask: 'license' }), 30 * 4);
    go('notes', () => ({ notes: true }), 30 * 4);
    go('pistol', () => ({ weapon: 1 }), 30 * 4);
    go('taser', () => ({ weapon: 2 }), 30 * 4);
    go('holster', () => ({ weapon: 0 }), 30 * 4);
    go('out', () => ({ command: 'out' }), 30 * 20);
    go('knees', () => ({ command: w.driver.state === 'standing' ? 'knees' : undefined }), 30 * 40);
    go(
      'cuff',
      () => {
        const dx = w.driver.pos.x - w.officer.pos.x;
        const dz = w.driver.pos.z - w.officer.pos.z;
        return {
          ...toward(w.driver.pos.x, w.driver.pos.z),
          move: { x: 0, z: Math.hypot(dx, dz) > 1.2 ? 1 : 0 },
          interact: true,
        };
      },
      30 * 40,
    );
    go('search', () => ({ command: 'search' }), 30 * 6);
    go('clear', () => ({ clear: true }), 30 * 10);
    for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
    return ids;
  });
  expect(seen).toEqual([
    'intro',
    'move',
    'light',
    'approach',
    'order',
    'license',
    'notes',
    'pistol',
    'taser',
    'holster',
    'out',
    'knees',
    'cuff',
    'search',
    'clear',
  ]);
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
  await page.locator('label[for=keyHintsOff]').click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}').hints)).toBe(
    false,
  );
  expect(errors).toEqual([]);
});
