import type { Page } from '@playwright/test';
import { expect, openGame, test } from './fixtures';

/** Puts the driver out of the car and fires the reach beat now; returns once he is in `state`. */
async function setupReach(page: Page, driverMode: string, state: string) {
  await page.evaluate(
    ([mode, target]) => {
      const ci = window.__ci;
      ci.start({ seed: 3, driverMode: mode });
      const w = ci.world();
      w.officer.pos.x = -2.6;
      w.officer.pos.z = 3.5;
      w.officer.hp = 100000;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      ci.input({ command: 'hands' });
      ci.advance(1 / 30);
      ci.input({});
      w.driver.beatAt = w.t;
      for (let i = 0; i < 60 && w.driver.state !== target; i++) ci.advance(0.1);
    },
    [driverMode, state] as const,
  );
  expect(await page.evaluate(() => window.__ci.world().driver.state)).toBe(state);
}

/** Aims at the driver's chest and fires once per call until `until` holds or 10 tries pass. */
async function shootUntil(page: Page, until: 'down' | 'once') {
  await page.evaluate((mode) => {
    const ci = window.__ci;
    const w = ci.world();
    for (let i = 0; i < 10; i++) {
      const dx = w.driver.pos.x - w.officer.pos.x;
      const dz = w.driver.pos.z - w.officer.pos.z;
      const aim = {
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(1.25 - 1.38, Math.hypot(dx, dz)),
        aim: true,
      };
      ci.input(aim);
      ci.advance(0.6);
      ci.input({ ...aim, fire: true });
      ci.advance(1 / 30);
      ci.input(aim);
      if (mode === 'once' || w.driver.state === 'down') break;
    }
    ci.input({});
  }, until);
}

async function clearScene(page: Page) {
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.officer.pos.x = w.driver.pos.x + 1.2;
    w.officer.pos.z = w.driver.pos.z - 0.6;
    ci.input({ aid: true });
    ci.advance(1 / 30);
    ci.input({ clear: true });
    ci.advance(1 / 30);
    ci.input({});
    // Step to the end of the call here: on CI's software GL the page draws a frame every few
    // seconds and each frame steps at most 1/6 s, so waiting for the page to get there can time out.
    for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
  });
}

test('armed driver shot after drawing: review says deceased, within policy', async ({ page, errors }) => {
  await openGame(page);
  await setupReach(page, 'fight', 'armed');
  await shootUntil(page, 'down');
  await clearScene(page);
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#review h1')).toHaveText('Suspect deceased');
  await expect(page.locator('#review .verdict')).toHaveText('Use of force: within policy');
  await page.screenshot({ path: 'test-results/review-armed.png' });
  expect(errors).toEqual([]);
});

test('shooting a driver holding a phone is outside policy', async ({ page, errors }) => {
  await openGame(page);
  await setupReach(page, 'comply', 'holding');
  await shootUntil(page, 'once');
  await page.evaluate(() => {
    const w = window.__ci.world();
    w.driver.state = 'cuffed';
  });
  await clearScene(page);
  await expect(page.locator('#review .verdict')).toHaveText('Use of force: outside policy');
  expect(errors).toEqual([]);
});

test('if the mouse cannot be locked the game still runs and arrow keys aim', async ({ page, errors }) => {
  await openGame(page, () => {
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      throw new Error('pointer lock blocked');
    };
  });
  await page.getByRole('button', { name: 'Start patrol' }).click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await page.locator('#screen').click();
  const yaw0 = await page.evaluate(() => window.__ci.world().officer.yaw);
  // Hold the key until the view turns. The turn needs real frames, and CI's software GL can take
  // several seconds to draw each one, so allow a minute.
  await page.keyboard.down('ArrowLeft');
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => window.__ci.world().officer.yaw)) - yaw0), {
      timeout: 60_000,
    })
    .toBeGreaterThan(0.05);
  await page.keyboard.up('ArrowLeft');
  expect(await page.evaluate(() => window.__ci.paused())).toBe(false);
  expect(errors).toEqual([]);
});
