import { expect, test } from '@playwright/test';

// The fonts ship with the game (plan D4): the title screen draws in them without any outside server.
test('the game fonts load from the game itself, not an outside server', async ({ page }) => {
  const outside: string[] = [];
  page.on('request', (r) => {
    if (/\.(woff2?|ttf)(\?|$)|fonts\.googleapis/.test(r.url()) && !r.url().startsWith('http://localhost'))
      outside.push(r.url());
  });
  await page.goto('/?test=1');
  await expect(page.locator('#playBtn')).toBeVisible({ timeout: 60_000 });
  const ok = await page.evaluate(async () => {
    const fonts = ['600 20px "Barlow Condensed"', '400 16px Barlow', '400 14px "IBM Plex Mono"'];
    // Each one is there to load (from the game's own files) and loads.
    return Promise.all(fonts.map(async (f) => (await document.fonts.load(f)).length > 0));
  });
  expect(ok).toEqual([true, true, true]);
  expect(outside).toEqual([]);
});
