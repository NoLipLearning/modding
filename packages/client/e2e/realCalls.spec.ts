import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

/** Set REAL_SHOTS to a folder path (ending in /) to save pictures of the screen and the scene. */
const SHOTS = process.env.REAL_SHOTS ?? '';
test.use({ deviceScaleFactor: SHOTS ? 2 : 1 });
const shot = (page: Page, name: string) =>
  SHOTS ? page.screenshot({ path: `${SHOTS}${name}.png`, timeout: 90_000 }) : Promise.resolve(undefined);

type Quick = { quick: { lines: string[] } };
/** Runs the call until a choice is open, then says what the choices are. */
const toChoice = (page: Page) =>
  page.evaluate(async () => {
    const ci = window.__ci;
    for (let i = 0; i < 60; i++) {
      ci.advance(1.5);
      // The lines on offer are only refreshed when a picture is drawn.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const { lines } = (ci.wheel() as Quick).quick;
      if (lines.length) return lines;
    }
    return [];
  });
const choose = (page: Page, i: number) =>
  page.evaluate((i) => {
    const ci = window.__ci;
    ci.input({ ask: (ci.wheel() as Quick).quick.lines[i]!.replace(/^ask:/, '') });
    ci.advance(1 / 30);
  }, i);

test('the Real Calls screen opens a scene that answers the choices', async ({ page }) => {
  test.slow(); // three waits for a choice, drawing all the way: 4.6 of the usual 5 minutes on GitHub's machines
  await openGame(page);
  // The videos behind the calls are listed for the developer, not on the players' screen.
  await expect(page.locator('#devRealSources')).toContainText('made up, no video');
  await menuTo(page, 'real');
  const card = page.locator('[data-real="real-professional-courtesy"]');
  await expect(card).toBeVisible();
  await shot(page, 'tab');
  await card.getByRole('button', { name: /play/i }).click();
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world();
    w.officer.pos.x = -2.2;
    w.officer.pos.z = 7.15;
    ci.input({ yaw: Math.PI / 2, pitch: -0.12 });
    ci.advance(4);
  });
  await shot(page, 'scene-talk');
  expect((await toChoice(page)).length).toBe(3);
  await shot(page, 'scene-choice');
  await choose(page, 0);
  expect((await toChoice(page)).length).toBe(3);
  await choose(page, 2);
  expect((await toChoice(page)).length).toBe(3);
  await page.evaluate(() => {
    const ci = window.__ci;
    const { officer, driver } = ci.world();
    const dx = driver.pos.x - officer.pos.x;
    const dz = driver.pos.z - officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: -0.15 });
    ci.advance(1 / 30);
  });
  await shot(page, 'scene-cake');
  await choose(page, 0);
  await page.evaluate(() => window.__ci.advance(4));
  await shot(page, 'scene-dark');
  expect(await page.evaluate(() => window.__ci.world().events.some((e) => e.type === 'scene'))).toBe(true);
});
