import { copyFileSync, readFileSync } from 'node:fs';
import { expect, openGame, test } from './fixtures';
import type { Page } from '@playwright/test';
import { armedRun } from './helpers';

/** How loud the sound of a saved clip gets (0 to 1), read back out of the finished file. */
const loudest = (page: Page, bytes: Buffer) =>
  page.evaluate(async (data) => {
    const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
    const sound = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(raw.buffer);
    return sound.getChannelData(0).reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  }, bytes.toString('base64'));

const silentSpeech = () => {
  if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
};

test('Share clip on the review renders the best moment and downloads a video', async ({ page, errors }) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  const btn = page.getByRole('button', { name: /Share clip/ });
  await expect(btn).toBeVisible();
  await expect(btn).toContainText('C');
  await expect(page.getByRole('button', { name: 'Copy headline' })).toBeVisible();
  await page.screenshot({ path: 'test-results/clip-review.png' });
  // One second of footage keeps the software-GL render short; the cards come on top.
  await page.evaluate(() => window.__ci.clipMax(1));
  const programs = await page.evaluate(() => window.__ci.programs());
  const dl = page.waitForEvent('download', { timeout: 120_000 });
  await btn.click();
  await expect(page.locator('#clipCancel')).toBeVisible();
  await page.screenshot({ path: 'test-results/clip-progress.png' });
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^paid-leave-pd-.*-vertical\.(webm|mp4)$/);
  const path = await file.path();
  const bytes = readFileSync(path);
  expect(bytes.length).toBeGreaterThan(2000);
  if (file.suggestedFilename().endsWith('.webm'))
    expect([...bytes.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
  // Clips used to be saved with no sound at all.
  expect(await loudest(page, bytes)).toBeGreaterThan(0.03);
  if (process.env.CLIP_SHOTS) copyFileSync(path, `${process.env.CLIP_SHOTS}clip.webm`);
  await expect(page.locator('#clipDone')).toBeVisible();
  await expect(page.locator('#clipDone')).toHaveAttribute('data-ok', 'true');
  await page.screenshot({ path: 'test-results/clip-done.png' });
  expect(await page.evaluate(() => window.__ci.programs())).toBeGreaterThanOrEqual(programs);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#review')).toBeVisible();
  expect(errors).toEqual([]);
});

test('the C key starts a clip and Esc cancels it', async ({ page, errors }) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipMax(2));
  await page.keyboard.press('KeyC');
  await expect(page.locator('#clipCancel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#clipUi')).toBeHidden();
  expect(errors).toEqual([]);
});

test('a marked range in the video player is shared with the same exporter', async ({ page, errors }) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipMax(1));
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.getByRole('button', { name: 'Next highlight' }).click();
  await page.evaluate(() => window.__ci.videoAdvance(1));
  await page.getByRole('button', { name: /^Mark in/ }).click();
  await page.evaluate(() => window.__ci.videoAdvance(4));
  await page.getByRole('button', { name: /^Mark out/ }).click();
  await expect(page.getByRole('button', { name: /^In / })).toBeVisible();
  const dl = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: 'Share clip' }).click();
  const file = await dl;
  expect(readFileSync((await file.path())!).length).toBeGreaterThan(2000);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Share clip' })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Reads PixelWidth / PixelHeight out of a WebM header (our writer stores them as 8-byte-sized uints). */
function webmSize(bytes: Buffer): { w: number; h: number } | null {
  const read = (id: number) => {
    for (let i = 0; i < Math.min(bytes.length, 4096) - 11; i++) {
      if (bytes[i] !== id || bytes[i + 1] !== 0x01) continue;
      const len = bytes[i + 8]!;
      if (len < 1 || len > 4 || bytes.subarray(i + 2, i + 8).some((b) => b !== 0)) continue;
      let v = 0;
      for (let k = 0; k < len; k++) v = v * 256 + bytes[i + 9 + k]!;
      return v;
    }
    return 0;
  };
  const w = read(0xb0);
  const h = read(0xba);
  return w && h ? { w, h } : null;
}

test('the Vertical 9:16 switch makes a phone-shaped clip, and the pick is remembered', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  const fmt = page.locator('#clipFormatBtn');
  // Vertical is the default: it is what gets posted. Landscape is one click away, and back.
  await expect(fmt).toHaveText('Vertical 9:16');
  await fmt.click();
  await expect(fmt).toHaveText('Landscape 16:9');
  await fmt.click();
  await expect(fmt).toHaveText('Vertical 9:16');
  await expect(fmt).toHaveAttribute('data-format', 'vertical');
  await page.evaluate(() => window.__ci.clipMax(1));
  const dl = page.waitForEvent('download', { timeout: 120_000 });
  await page.getByRole('button', { name: /Share clip/ }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^paid-leave-pd-.*-vertical\.(webm|mp4)$/);
  const bytes = readFileSync((await file.path())!);
  expect(bytes.length).toBeGreaterThan(2000);
  if (file.suggestedFilename().endsWith('.webm')) {
    const size = webmSize(bytes);
    expect(size).not.toBeNull();
    expect(size!.h).toBeGreaterThan(size!.w);
    expect(size!.w / size!.h).toBeCloseTo(9 / 16, 2);
    // A look at one frame of it, for people reviewing the change.
    const shots = process.env.CLIP_SHOTS;
    if (shots) {
      const b64 = bytes.toString('base64');
      await page.evaluate(async (data) => {
        const blob = new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type: 'video/webm' });
        const v = document.createElement('video');
        v.id = 'vertPeek';
        v.muted = true;
        v.style.cssText = 'position:fixed;inset:0;margin:auto;height:100vh;z-index:99999;background:#000';
        v.src = URL.createObjectURL(blob);
        document.body.append(v);
        await new Promise((r) => (v.onloadeddata = r));
        v.currentTime = 2.3;
        await new Promise((r) => (v.onseeked = r));
      }, b64);
      await page.locator('#vertPeek').screenshot({ path: `${shots}clip-vertical.png` });
      await page.evaluate(() => document.getElementById('vertPeek')?.remove());
    }
  }
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#review')).toBeVisible();
  // The pick survives a reload.
  expect(await page.evaluate(() => localStorage.getItem('ci.clipFormat'))).toBe('vertical');
  expect(errors).toEqual([]);
});

test('the clip is made behind the review, so Share clip hands it over at once', async ({ page, errors }) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipMax(1));
  await page.evaluate(() => window.__ci.clipPrep());
  expect(await page.evaluate(() => window.__ci.clipPrepState())).toBe('making');
  // The review stays up and usable the whole time.
  await expect(page.locator('#review')).toBeVisible();
  await expect(page.locator('#clipUi')).toBeHidden();
  await expect
    .poll(() => page.evaluate(() => window.__ci.clipPrepState()), { timeout: 120_000 })
    .toBe('ready');
  await expect(page.locator('#review')).toBeVisible();
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: /Share clip/ }).click();
  const file = await dl;
  expect(readFileSync((await file.path())!).length).toBeGreaterThan(2000);
  await expect(page.locator('#clipDone')).toHaveAttribute('data-ok', 'true');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#review')).toBeVisible();
  expect(errors).toEqual([]);
});

test('pressing Watch while the clip is being made behind the review just plays the video', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipMax(3));
  await page.evaluate(() => window.__ci.clipPrep());
  await page.getByRole('button', { name: 'Watch incident video' }).click();
  await expect.poll(() => page.evaluate(() => window.__ci.clipPrepState())).toBe('idle');
  await page.evaluate(() => window.__ci.videoAdvance(2));
  await expect(page.getByRole('button', { name: 'Next highlight' })).toBeVisible();
  await expect(page.locator('#review')).toBeHidden();
  expect(errors).toEqual([]);
});

test('when the video cannot be made it says so and offers the moment as a picture', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipFail(true));
  await page.getByRole('button', { name: /Share clip/ }).click();
  const done = page.locator('#clipDone');
  await expect(done).toHaveAttribute('data-ok', 'false');
  await expect(done).toContainText('could not be made');
  const dl = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Save a picture instead' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^paid-leave-pd-.*\.png$/);
  const bytes = readFileSync((await file.path())!);
  expect([...bytes.subarray(1, 4)]).toEqual([0x50, 0x4e, 0x47]);
  expect(bytes.length).toBeGreaterThan(5000);
  await expect(done).toHaveAttribute('data-ok', 'true');
  await expect(done).toContainText('Picture saved');
  if (process.env.CLIP_SHOTS) {
    copyFileSync((await file.path())!, `${process.env.CLIP_SHOTS}clip-still.png`);
  }
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#review')).toBeVisible();
  expect(errors).toEqual([]);
});

test('five clips in a row keep one clip in memory, not five', async ({ page, errors }) => {
  test.slow();
  await openGame(page, silentSpeech);
  await armedRun(page);
  await page.evaluate(() => window.__ci.clipMax(0.5));
  const heap = () =>
    page.evaluate(
      () => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0,
    );
  let after1 = 0;
  for (let i = 0; i < 5; i++) {
    // Switching the shape each time forces a fresh clip (the same one would just be handed over again).
    await page.locator('#clipFormatBtn').click();
    const dl = page.waitForEvent('download', { timeout: 120_000 });
    await page.getByRole('button', { name: /Share clip/ }).click();
    await dl;
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#review')).toBeVisible();
    if (i === 0) after1 = await heap();
  }
  const after5 = await heap();
  // Where the browser reports its memory: four more clips cost well under four clips' worth.
  if (after1) expect(after5 - after1).toBeLessThan(60_000_000);
  expect(await page.evaluate(() => document.querySelectorAll('a[download]').length)).toBeLessThanOrEqual(5);
  expect(errors).toEqual([]);
});

test('the shift report saves the best moments of the shift, then the end-of-shift card', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page, silentSpeech);
  await page.locator('#playBtn').waitFor();
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply' });
    const s = ci.shift()!;
    s.nextOnViewAt = 1e9;
    s.nextCallAt = s.t + 0.1;
    ci.advance(0.3);
  });
  await page.keyboard.press('KeyY');
  await page.waitForFunction(() => window.__ci.shift()!.calls[0]!.state === 'enRoute', null, {
    timeout: 60_000,
  });
  await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const c = s.calls[0]!;
    s.patrol.officer.pos.x = c.at.x;
    s.patrol.officer.pos.z = c.at.z;
    ci.advance(0.2);
    ci.advance(3);
    const w = s.call!;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.advance(0.2);
    s.nextCallAt = 1e9;
    s.length = s.t + 0.1;
    ci.advance(0.3);
  });
  await page.waitForFunction(() => window.__ci.mode() === 'review', null, { timeout: 60_000 });
  await page.evaluate(() => window.__ci.clipMax(1));
  const dl = page.waitForEvent('download', { timeout: 120_000 });
  await page.locator('#reelBtn').click();
  const file = await dl;
  expect(file.suggestedFilename()).toMatch(/^paid-leave-pd-shift-(vertical|reel)\.(webm|mp4)$/);
  expect(readFileSync((await file.path())!).length).toBeGreaterThan(2000);
  expect(await loudest(page, readFileSync((await file.path())!))).toBeGreaterThan(0.005);
  await expect(page.locator('#clipDone')).toHaveAttribute('data-ok', 'true');
  await expect(page.locator('#clipDone')).toContainText('1 best moment');
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#reelBtn')).toBeVisible();
  expect(errors).toEqual([]);
});
