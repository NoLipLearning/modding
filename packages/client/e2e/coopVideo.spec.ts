import { expect, openGame, test } from './fixtures';
import { armedRun } from './helpers';

type Info = { cam: number; cams: string[]; phase: string; autoCam: boolean };
const info = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window.__ci.video as unknown as () => Info)());

test('a co-op call: each officer graded by name, and the video switches between bodycams', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page, () => {
    if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
  });
  await armedRun(page, 3, ['Sam']);
  const officers = page.locator('#officerOutcomes li');
  await expect(officers).toHaveCount(2);
  await expect(officers.nth(0)).toContainText('Unit 1');
  await expect(officers.nth(0)).toContainText('on target');
  await expect(officers.nth(1)).toContainText('Sam 0 commands · 0 fired, 0 on target');

  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click(); // past the title card
  // It opens on the director's cut, which may show either officer; picking a bodycam stays on it.
  expect(await info(page)).toMatchObject({ autoCam: true, cams: ['Unit 1', 'Sam'] });
  await expect(page.locator('#bodycamSel')).toHaveValue('auto');
  await page.selectOption('#bodycamSel', '1');
  await expect.poll(async () => (await info(page)).cam).toBe(1);
  await page.evaluate(() => window.__ci.videoAdvance(1));
  await page.screenshot({ path: 'test-results/coop-video-cam2.png' });
  // The keys switch cameras too.
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await info(page)).cam).toBe(0);
  expect((await info(page)).autoCam).toBe(false);
  expect(errors).toEqual([]);
});
