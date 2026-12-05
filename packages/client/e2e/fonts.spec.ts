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
    await document.fonts.ready;
    return ['600 20px "Barlow Condensed"', '400 16px Barlow', '400 14px "IBM Plex Mono"'].map((f) =>
      document.fonts.check(f),
    );
  });
  expect(ok).toEqual([true, true, true]);
  expect(outside).toEqual([]);
});
