import { drawnFrames, expect, openGame, test } from './fixtures';
import type { Page } from '@playwright/test';

type P = { x: number; y: number; z: number };
type Look = { near: { d: number; name: string }[]; seen: boolean[] };
const viewBlock = (page: Page, points: P[]) =>
  page.evaluate((pts) => (window.__ci as unknown as { viewBlock(p: P[]): Look }).viewBlock(pts), points);

/** Records the HUD's text with its font, so a test can read what is drawn and how big. */
function recordText(): void {
  const log: { text: string; font: string }[] = [];
  (window as unknown as { __text: typeof log }).__text = log;
  const orig = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function (
    this: CanvasRenderingContext2D,
    t: string,
    x: number,
    y: number,
  ) {
    if (log.length > 3000) log.splice(0, 1000);
    log.push({ text: String(t), font: this.font });
    return orig.call(this, t, x, y);
  };
}
const drawn = (page: Page, text: string) =>
  page.evaluate((t) => {
    const log = (window as unknown as { __text: { text: string; font: string }[] }).__text;
    const hit = [...log].reverse().find((e) => e.text === t);
    return hit ? Number(/(\d+(?:\.\d+)?)px/.exec(hit.font)?.[1] ?? 0) : 0;
  }, text);
/** The game has drawn: one tick can come just before its picture, with the view still where the menu left it. */
const frame = (page: Page) => drawnFrames(page, 1);

test('a loading screen with a bar shows until the title screen draws', async ({ page }) => {
  // It is in the page itself, so it is there before any code has loaded.
  const html = await (await page.request.get('/')).text();
  expect(html).toContain('id="bootBar"');
  expect(html).toContain('Department notice');
  await page.goto('/?test=1');
  await expect(page.locator('#boot')).toHaveCount(0, { timeout: 60_000 });
  await expect(page.locator('#playBtn')).toBeVisible();
});

test('the opening views are clear: nothing close in the middle, the car in sight', async ({ page }) => {
  await openGame(page);
  await page.locator('#playBtn').click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  await frame(page);
  // The ride-along starts in town, by the patrol car.
  const unit = await page.evaluate(() =>
    (window.__ci.world() as unknown as { cars: { pos: P }[] }).cars.map((c) => c.pos),
  );
  const r = await viewBlock(
    page,
    unit.map((p) => ({ ...p, y: 0.8 })),
  );
  expect(r.near[0]?.d ?? 99, `ride-along: ${JSON.stringify(r.near)}`).toBeGreaterThanOrEqual(3);
  expect(r.seen.some(Boolean), 'ride-along: the patrol car is in view').toBe(true);

  await page.evaluate(() => window.__ci.start({ shift: {}, firstShift: true, seed: 3 }));
  await frame(page);
  const cars = await page.evaluate(() =>
    (window.__ci.world() as unknown as { cars: { pos: P }[] }).cars.map((c) => c.pos),
  );
  const s = await viewBlock(
    page,
    cars.map((p) => ({ ...p, y: 0.8 })),
  );
  expect(s.near[0]?.d ?? 99, `first shift: ${JSON.stringify(s.near)}`).toBeGreaterThanOrEqual(3);
  expect(s.seen.some(Boolean), 'first shift: the patrol car is in view').toBe(true);
});

test('the answer prompt is the loudest thing on screen, and text follows the text size setting', async ({
  page,
}) => {
  await openGame(page, recordText);
  await page.evaluate(() => window.__ci.start({ shift: {}, firstShift: true, seed: 3 }));
  for (
    let i = 0;
    i < 30 && !(await page.evaluate(() => window.__ci.shift()?.calls.some((c) => c.state === 'offered')));
    i++
  )
    await page.evaluate(() => window.__ci.advance(1));
  await frame(page);
  await frame(page);
  const at100 = await drawn(page, 'Answer the call');
  expect(at100).toBeGreaterThanOrEqual(24);
  // The same at 150 percent (the setting is read every frame).
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('ci-settings-v1') ?? '{}');
    localStorage.setItem('ci-settings-v1', JSON.stringify({ ...raw, textScale: 1.5 }));
  });
  await page.reload();
  await page.waitForFunction(() => window.__ci !== undefined);
  await page.evaluate(() => window.__ci.start({ shift: {}, firstShift: true, seed: 3 }));
  for (
    let i = 0;
    i < 30 && !(await page.evaluate(() => window.__ci.shift()?.calls.some((c) => c.state === 'offered')));
    i++
  )
    await page.evaluate(() => window.__ci.advance(1));
  // Past the first seconds, when the full controls list hides itself.
  await page.evaluate(() => window.__ci.advance(5));
  await frame(page);
  await frame(page);
  expect(await drawn(page, 'Answer the call')).toBe(Math.round(at100 * 1.5));
  // The controls hint is a key cap on a plate, at least 16 px.
  expect(await drawn(page, 'Controls')).toBeGreaterThanOrEqual(24);
});
