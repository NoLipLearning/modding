import { centreLuminance, expect, openGame, test } from './fixtures';

type CI = { start(o: object): void; advance(s: number): void; mode(): string };
declare global {
  interface Window {
    __ci: CI;
  }
}

test('menu loads with no page errors', async ({ page, errors }) => {
  await openGame(page);
  await expect(page.getByRole('heading', { name: /critical incident/i })).toBeVisible();
  await expect(page.getByLabel('Graphics')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the 3D bodycam view renders after starting', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    window.__ci.start({ seed: 1, driverMode: 'comply' });
    window.__ci.advance(1);
  });
  await page.waitForTimeout(2500);
  expect(await page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(await centreLuminance(page)).toBeGreaterThan(3);
  await page.screenshot({ path: 'test-results/boot-play.png' });
  expect(errors).toEqual([]);
});

test('in a small window the Start button can be reached and starts the call', async ({ page }) => {
  await page.setViewportSize({ width: 800, height: 600 });
  await openGame(page);
  const start = page.getByRole('button', { name: 'Start patrol' });
  await start.scrollIntoViewIfNeeded();
  await start.click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
});

test('in a wide window the canvas keeps 16:9 by letterboxing', async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1000 });
  await openGame(page);
  const fit = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('#screen')!;
    return { fit: getComputedStyle(c).objectFit, ratio: c.width / c.height };
  });
  expect(fit.fit).toBe('contain');
  expect(fit.ratio).toBeCloseTo(16 / 9, 3);
});
