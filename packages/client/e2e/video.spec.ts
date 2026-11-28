import { expect, openGame, test } from './fixtures';
import { armedRun } from './helpers';

const silentSpeech = () => {
  // A speech engine that accepts lines but never reports finishing (common in embedded pages).
  if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
};

test('with a silent speech engine the video still plays through to the end card', async ({
  page,
  errors,
}) => {
  // Steps the whole video synchronously; shared CI runners need longer than the default.
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  const result = await page.evaluate(() => {
    const ci = window.__ci;
    let seconds = 0;
    while (ci.video().phase !== 'outro' && seconds < 600) {
      ci.videoAdvance(0.5);
      seconds += 0.5;
    }
    return { seconds, max: ci.video().maxRunSeconds, phase: ci.video().phase };
  });
  expect(result.phase).toBe('outro');
  expect(result.seconds).toBeLessThanOrEqual(result.max + 5);
  await page.screenshot({ path: 'test-results/video-outro.png' });
  await page.getByRole('button', { name: 'Back to review' }).click();
  await expect(page.locator('#review')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the title card leads to the dispatch call, then the footage; the scrub bar shows event ticks and chapters', async ({
  page,
  errors,
}) => {
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  expect((await page.evaluate(() => window.__ci.video())).phase).toBe('intro');
  await page.getByRole('button', { name: 'Next highlight' }).click();
  expect((await page.evaluate(() => window.__ci.video())).phase).toBe('dispatch');
  await page.evaluate(() => window.__ci.videoAdvance(1.5));
  await page.screenshot({ path: 'test-results/video-dispatch.png' });
  await page.getByRole('button', { name: 'Next highlight' }).click();
  expect((await page.evaluate(() => window.__ci.video())).phase).toBe('play');
  expect(await page.locator('#videoUi .tick').count()).toBeGreaterThan(0);
  // Ticks can overlap where events are close together, so click through the DOM.
  await page.locator('#videoUi button.tick').first().dispatchEvent('click');
  expect((await page.evaluate(() => window.__ci.video())).phase).toBe('play');
  await page.getByRole('button', { name: 'Escalation' }).click();
  expect(await page.evaluate(() => window.__ci.video().t)).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a scene with a patrol car offers the dashcam angle and shows it', async ({ page, errors }) => {
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  expect((await page.evaluate(() => window.__ci.video())).hasDash).toBe(true);
  await page.selectOption('#bodycamSel', 'dash');
  await page.evaluate(() => window.__ci.videoAdvance(0.2));
  expect((await page.evaluate(() => window.__ci.video())).dashOn).toBe(true);
  await page.screenshot({ path: 'test-results/video-dashcam.png' });
  await page.selectOption('#bodycamSel', 'body');
  await page.evaluate(() => window.__ci.videoAdvance(0.2));
  expect((await page.evaluate(() => window.__ci.video())).dashOn).toBe(false);
  expect(errors).toEqual([]);
});

test('Next highlight moves the video forward', async ({ page }) => {
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click(); // skips the title card
  const t0 = await page.evaluate(() => window.__ci.video().t);
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  expect(await page.evaluate(() => window.__ci.video().t)).toBeGreaterThan(t0);
});

test('seeking rebuilds gore exactly: back to the same time gives the same marks', async ({ page }) => {
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.locator('#videoScrub').waitFor();
  await page.keyboard.press('Space'); // paused: real time must not carry the video to the end card
  const at = async (fraction: number) => {
    await page.evaluate(
      (v) => {
        const input = document.getElementById('videoScrub') as HTMLInputElement;
        input.value = v;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      },
      String(fraction * 1000),
    );
    return page.evaluate(() => ({
      t: window.__ci.video().t,
      d: window.__ci.video().duration,
      decals: window.__ci.stats().decals,
    }));
  };
  const mid = await at(0.5);
  expect(mid.t).toBeCloseTo(mid.d / 2, 0);
  const end = await at(0.98);
  expect(end.decals).toBeGreaterThan(0);
  expect(end.decals).toBeGreaterThanOrEqual(mid.decals);
  expect((await at(0.5)).decals).toBe(mid.decals);
  expect((await at(0)).decals).toBe(0);
  // The officer is hit later in this run; seeking back before it must not leave the screen red.
  expect(await page.evaluate(() => window.__ci.video().damage)).toBe(0);
});

test('Next highlight right before a highlight jumps to it instead of doing nothing', async ({ page }) => {
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click(); // past the title card
  const nf = (await page.evaluate(() => window.__ci.video().nextFreeze))!;
  await page.evaluate((t) => {
    const input = document.getElementById('videoScrub') as HTMLInputElement;
    input.value = String(((t - 0.5) / window.__ci.video().duration) * 1000);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, nf);
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.evaluate(() => window.__ci.videoAdvance(0.1));
  expect(await page.evaluate(() => window.__ci.video().frozen)).not.toBeNull();
});

test('running the call again starts clean and the second video only has the second run', async ({ page }) => {
  await openGame(page, silentSpeech);
  await armedRun(page, 3);
  await page.getByRole('button', { name: 'Run it again' }).click();
  expect(await page.evaluate(() => window.__ci.stats().decals)).toBe(0);
  await armedRun(page, 4);
  const run2Events = await page.evaluate(() => window.__ci.world().t);
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  const v = await page.evaluate(() => window.__ci.video());
  expect(v.duration).toBeLessThanOrEqual(run2Events + 0.05);
  expect(v.eventCount).toBe(
    await page.evaluate(() => (window.__ci.world() as unknown as { events: unknown[] }).events.length),
  );
});
