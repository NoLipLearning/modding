import { expect, openGame, test } from './fixtures';

// Each check waits on real frames (a key press is read by the next frame), and CI's software
// renderer can take well over 15 s for one frame.
const frames = { timeout: 60_000 };

/** Starts a call with the driver standing near the officer, then lets the page render a bit. */
async function standingDriver(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, driverMode: 'comply' });
    const w = ci.world();
    w.officer.pos.x = -2.6;
    w.officer.pos.z = 3.5;
    w.driver.exitAt = 0;
    w.driver.beatAt = 999;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
  });
  await page.waitForTimeout(600);
}

/** The line on top of the quick list under the crosshair: what a tap of T says (a question or an order). */
async function topLine(page: import('@playwright/test').Page): Promise<string> {
  await expect
    .poll(() => page.evaluate(() => window.__ci.wheel().quick.lines.length), frames)
    .toBeGreaterThan(0);
  return page.evaluate(() => window.__ci.wheel().quick.lines[0]!);
}

/** Waits until the officer has said that line. */
async function said(page: import('@playwright/test').Page, line: string): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(
          (line) =>
            window.__ci.world().events.some((e) => {
              const id = (e as { id?: string }).id;
              return (e.type === 'cmd' && id === line) || (e.type === 'ask' && `ask:${id}` === line);
            }),
          line,
        ),
      frames,
    )
    .toBe(true);
}

test('holding T opens the order wheel; a number key gives that order', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  await page.keyboard.down('KeyT');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().open), frames).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/wheel-orders.png' });
  await page.keyboard.press('Digit1');
  await page.keyboard.up('KeyT');
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          window.__ci.world().events.some((e) => e.type === 'cmd' && (e as { id?: string }).id === 'hands'),
        ),
      frames,
    )
    .toBe(true);
  expect(await page.evaluate(() => window.__ci.wheel().open)).toBe(false);
  expect(errors).toEqual([]);
});

test('the Talk sub-wheel opens from the top wheel and asks a question', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  await page.keyboard.down('KeyT');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().open), frames).toBe(true);
  // Standing driver: 5 orders, then Talk is slice 6.
  await page.keyboard.press('Digit6');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().page), frames).toBe('talk');
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/wheel-talk.png' });
  // The suspect's own questions come first on the Talk page (docs/dialogue.md).
  await page.keyboard.press('Digit1');
  await page.keyboard.up('KeyT');
  await expect
    .poll(
      () =>
        page.evaluate(() =>
          window.__ci.world().events.some((e) => e.type === 'ask' && (e as { id?: string }).id === 'why'),
        ),
      frames,
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test('tapping T gives the smart default, and the hint bar shows cues', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  const top = await topLine(page);
  // Down and up in one task: a real tap. A separate keyboard.press on a ~3 fps test machine can
  // reach the page with the key-up stamped 350 ms+ after the key-down, which is a real firm hold.
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT', key: 't' }));
  });
  await said(page, top);
  expect(await page.evaluate(() => window.__ci.wheel().open)).toBe(false);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/wheel-hintbar.png' });
  expect(errors).toEqual([]);
});

test('holding T and letting go without touching the wheel gives the default order', async ({
  page,
  errors,
}) => {
  // Same as a tap on a slow machine, where a frame can open the wheel mid-tap.
  await openGame(page);
  await standingDriver(page);
  const top = await topLine(page);
  await page.keyboard.down('KeyT');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().open), frames).toBe(true);
  await page.waitForTimeout(500);
  await page.keyboard.up('KeyT');
  await said(page, top);
  expect(errors).toEqual([]);
});

test('scrolling picks another quick line, and tapping T says it', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  await expect
    .poll(() => page.evaluate(() => window.__ci.wheel().quick.lines.length), frames)
    .toBeGreaterThan(1);
  const second = await page.evaluate(() => window.__ci.wheel().quick.lines[1]!);
  await page.mouse.move(640, 360);
  await page.mouse.wheel(0, 120);
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().quick.sel), frames).toBe(1);
  await page.screenshot({ path: 'test-results/quick-lines.png' });
  await page.keyboard.press('KeyT');
  await expect
    .poll(
      () =>
        page.evaluate(
          (id) =>
            window.__ci
              .world()
              .events.some(
                (e) =>
                  (e.type === 'cmd' && (e as { id?: string }).id === id) ||
                  (e.type === 'ask' && `ask:${(e as { id?: string }).id}` === id),
              ),
          second,
        ),
      frames,
    )
    .toBe(true);
  expect(errors).toEqual([]);
});

test('a call starts holstered; holding B opens the gear wheel and 2 draws the taser', async ({
  page,
  errors,
}) => {
  await openGame(page);
  await standingDriver(page);
  expect(await page.evaluate(() => window.__ci.world().officer.weapon)).toBe(0);
  await page.keyboard.down('KeyB');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().gear), frames).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/gear-wheel.png' });
  await page.keyboard.press('Digit2');
  await page.keyboard.up('KeyB');
  await expect.poll(() => page.evaluate(() => window.__ci.world().officer.weapon), frames).toBe(2);
  expect(await page.evaluate(() => window.__ci.wheel().gear)).toBe(false);
  expect(errors).toEqual([]);
});

test('holding T a moment longer says the default firmly', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  await page.keyboard.down('KeyT');
  await expect.poll(() => page.evaluate(() => window.__ci.wheel().open), frames).toBe(true);
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyT');
  await expect
    .poll(() => page.evaluate(() => window.__ci.world().events.some((e) => e.type === 'firm')), frames)
    .toBe(true);
  const cmd = await page.evaluate(
    () =>
      window.__ci.world().events.find((e) => e.type === 'cmd' && (e as { id?: string }).id === 'hands') as
        { text: string } | undefined,
  );
  expect(cmd?.text).toBe(cmd?.text.toUpperCase());
  expect(errors).toEqual([]);
});

test('a quick tap is never firm', async ({ page, errors }) => {
  await openGame(page);
  await standingDriver(page);
  const top = await topLine(page);
  // Down and up in one task: a real tap. A separate keyboard.press on a ~3 fps test machine can
  // reach the page with the key-up stamped 350 ms+ after the key-down, which is a real firm hold.
  await page.evaluate(() => {
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', key: 't' }));
    window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyT', key: 't' }));
  });
  await said(page, top);
  expect(await page.evaluate(() => window.__ci.world().events.some((e) => e.type === 'firm'))).toBe(false);
  expect(errors).toEqual([]);
});
