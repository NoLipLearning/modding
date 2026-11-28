import type { Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';
import { armedRun } from './helpers';

const silentSpeech = () => {
  if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
};
const nextFrame = (page: Page) =>
  page.evaluate(
    () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
  );

/** Opens the incident video of an armed run (driver shot down) and checks the title card. */
async function openVideo(page: Page) {
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.locator('#videoScrub').waitFor();
  await nextFrame(page);
}

/** Seeks through the video and returns, per sampled time, whether the face was pixelated. */
async function scan(page: Page): Promise<{ t: number; blurred: boolean }[]> {
  await page.getByRole('button', { name: 'Next highlight' }).click(); // past the title card
  await page.getByRole('button', { name: 'Pause' }).click();
  const out: { t: number; blurred: boolean }[] = [];
  for (let k = 0; k <= 20; k++) {
    await page.evaluate(
      (v) => {
        const input = document.getElementById('videoScrub') as HTMLInputElement;
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      String(k * 48),
    );
    await nextFrame(page);
    out.push(
      await page.evaluate(() => ({ t: window.__ci.video().t, blurred: window.__ci.video().faceBlurred })),
    );
  }
  return out;
}

test('by default gore is full and nothing is blurred, in play or in the incident video', async ({
  page,
  errors,
}) => {
  test.slow(); // scans the whole video, which is slow on CI's software GL
  await openGame(page, silentSpeech);
  await expect(page.locator('#goreFull')).toBeChecked();
  await expect(page.locator('#blurOff')).toBeChecked();
  await openVideo(page);
  const intro = await page.evaluate(() => window.__ci.video().introText);
  expect(intro).not.toMatch(/obscured/i);
  await page.screenshot({ path: 'test-results/uncensored-title.png' });
  const frames = await scan(page);
  expect(frames.every((f) => !f.blurred)).toBe(true);
  expect(await page.evaluate(() => window.__ci.stats().decals)).toBeGreaterThan(0);
  await page.screenshot({ path: 'test-results/uncensored-gore.png' });
  await page.evaluate(() => {
    const input = document.getElementById('videoScrub') as HTMLInputElement;
    input.value = '0';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await nextFrame(page);
  expect(await page.evaluate(() => window.__ci.video().faceBlurred)).toBe(false);
  await page.screenshot({ path: 'test-results/uncensored-face.png' });
  expect(errors).toEqual([]);
});

test('face blur only appears after the player turns it on in settings', async ({ page, errors }) => {
  test.slow(); // scans the whole video, which is slow on CI's software GL
  await openGame(page, silentSpeech);
  await menuTo(page, 'settings');
  await page.locator('label[for=blurOn]').click();
  await expect(page.locator('#blurOn')).toBeChecked();
  await openVideo(page);
  expect(await page.evaluate(() => window.__ci.video().introText)).toMatch(/obscured/i);
  await page.screenshot({ path: 'test-results/blur-optin-title.png' });
  const frames = await scan(page);
  const hit = frames.find((f) => f.blurred);
  expect(hit).toBeDefined();
  await page.evaluate(
    (v) => {
      const input = document.getElementById('videoScrub') as HTMLInputElement;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
    String(frames.indexOf(hit!) * 48),
  );
  await nextFrame(page);
  await page.screenshot({ path: 'test-results/blur-optin.png' });
  expect(errors).toEqual([]);
});
