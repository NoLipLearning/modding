import { expect, menuTo, test } from './fixtures';

// The demo (plan D10): the same game with `?demo=1` (or a VITE_DEMO=1 build) offers three calls and one case.
test('the demo offers three calls and one case', async ({ page }) => {
  await page.goto('/?test=1&demo=1');
  await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
  await menuTo(page, 'calls');
  await expect(page.locator('#missionList .mission')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await menuTo(page, 'cases');
  await expect(page.locator('#caseBoard .caseCard')).toHaveCount(1);
  // A demo shift starts and plays.
  const r = await page.evaluate(async () => {
    const ci = (
      window as unknown as { __ci: { start(o: unknown): void; mode(): string; advance(s: number): void } }
    ).__ci;
    ci.start({ seed: 5, shift: { length: 120, spike: 'never' }, firstShift: false });
    for (let i = 0; i < 40 && ci.mode() !== 'play'; i++) await new Promise((res) => setTimeout(res, 250));
    ci.advance(30);
    return { mode: ci.mode() };
  });
  expect(r.mode).toBe('play');
});
