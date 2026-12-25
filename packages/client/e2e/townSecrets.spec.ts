import type { Page } from '@playwright/test';
import { drawnFrames, expect, openGame, test } from './fixtures';

/**
 * A note is up for under five seconds, which a slow machine can spend on one picture: write down every note
 * as it goes up instead of looking for one on screen afterwards.
 */
const writeDownNotes = (page: Page) =>
  page.evaluate(() => {
    const seen: string[] = ((window as unknown as { notes: string[] }).notes = []);
    new MutationObserver((list) => {
      for (const m of list)
        for (const n of m.addedNodes)
          if ((n as HTMLElement).id === 'secretToast') seen.push(n.textContent ?? '');
    }).observe(document.body, { childList: true });
  });
const notes = (page: Page) => page.evaluate(() => (window as unknown as { notes: string[] }).notes);

test('looking at a town secret finds it once, and the personnel file counts it', async ({ page }) => {
  await openGame(page);
  await writeDownNotes(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
    // A glance from behind or from far away finds nothing.
    ci.secretLook(10.6, -16, 0, -1, 2);
    ci.secretLook(10.6, -40, 0, 1, 2);
  });
  await drawnFrames(page, 1);
  expect(await notes(page)).toEqual([]);
  // Facing the Quik Fuel pylon (its third grade is REGRET) from the forecourt for a second.
  await page.evaluate(() => window.__ci.secretLook(10.6, -16, 0, 1, 1.2));
  await expect.poll(() => notes(page)).toEqual([expect.stringMatching(/Regret.*1 \/ /)]);
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3') ?? '')).toContain('regret');
  // Already found: looking again adds nothing.
  await page.evaluate(() => window.__ci.secretLook(10.6, -16, 0, 1, 2));
  await drawnFrames(page, 1);
  expect(await notes(page)).toHaveLength(1);
  // The personnel file lists it by name; the rest stay "???".
  await expect(page.locator('#secretList li.found')).toHaveText(['Regret']);
});

test('pressing use on the porta-potty finds the "Occupied" secret', async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
  });
  await writeDownNotes(page);
  await drawnFrames(page, 1);
  // Just north of the Millbrook Park porta-potty (-24.4, 37.1), facing it (yaw 0 looks toward -z).
  await page.evaluate(() => {
    const ci = window.__ci;
    const o = ci.world().officer;
    o.pos.x = -24.4;
    o.pos.z = 37.5;
    ci.input({ yaw: 0, interact: false });
    ci.advance(0.1);
    ci.input({ yaw: 0, interact: true });
    ci.advance(0.1);
    ci.input({});
  });
  await expect.poll(async () => (await notes(page)).join('|')).toContain('Occupied');
  expect(await page.evaluate(() => localStorage.getItem('ci-save-v3') ?? '')).toContain('occupied');
});
