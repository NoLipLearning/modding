import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

/**
 * The whole scripted call in one page.evaluate: the driver gets out, the reach beat fires, the
 * officer shoots (until he's down, or once), optionally cuffs him, renders aid and clears, then
 * the sim steps to the end of the call. Keeping it in one call matters: between evaluate calls the
 * page's own frame loop steps the sim too, and on slow CI machines that changed the outcome.
 */
async function scriptedShot(
  page: Page,
  o: { mode: string; state: string; until: 'down' | 'once'; cuff?: boolean },
): Promise<string> {
  return page.evaluate(({ mode, state, until, cuff }) => {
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
    for (let i = 0; i < 60 && w.driver.state !== state; i++) ci.advance(0.1);
    const reached = w.driver.state;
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
      if (until === 'once' || w.driver.state === 'down') break;
    }
    if (cuff) w.driver.state = 'cuffed';
    w.officer.pos.x = w.driver.pos.x + 1.2;
    w.officer.pos.z = w.driver.pos.z - 0.6;
    ci.input({ aid: true });
    ci.advance(1 / 30);
    ci.input({ clear: true });
    ci.advance(1 / 30);
    ci.input({});
    for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
    return reached;
  }, o);
}

test('armed driver shot after drawing: review says deceased, within policy', async ({ page, errors }) => {
  await openGame(page);
  expect(await scriptedShot(page, { mode: 'fight', state: 'armed', until: 'down' })).toBe('armed');
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#review h1')).toHaveText('Suspect deceased');
  await expect(page.locator('#review .verdict')).toHaveText('Use of force: within policy');
  await expect(page.locator('#review #newsCard .newsHead')).not.toBeEmpty();
  await expect(page.locator('#review #newsCard .newsPaper')).toHaveText('The Daily Disclaimer');
  await page.screenshot({ path: 'test-results/review-armed.png' });
  expect(errors).toEqual([]);
});

test('shooting a driver holding a phone is outside policy', async ({ page, errors }) => {
  await openGame(page);
  expect(await scriptedShot(page, { mode: 'comply', state: 'holding', until: 'once', cuff: true })).toBe(
    'holding',
  );
  await expect(page.locator('#review .verdict')).toHaveText('Use of force: outside policy');
  // The paper reports the shooting, not a tidy arrest.
  await expect(page.locator('#review #newsCard')).toHaveAttribute('data-bucket', /badShoot/);
  expect(errors).toEqual([]);
});

test('if the mouse cannot be locked the game still runs and arrow keys aim', async ({ page, errors }) => {
  await openGame(page, () => {
    HTMLCanvasElement.prototype.requestPointerLock = function () {
      throw new Error('pointer lock blocked');
    };
  });
  await menuTo(page, 'calls');
  await page.getByRole('button', { name: 'Start call' }).click();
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
