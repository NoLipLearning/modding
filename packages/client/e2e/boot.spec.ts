import { centreLuminance, expect, menuTo, openGame, test } from './fixtures';

test('menu loads with no page errors', async ({ page, errors }) => {
  await openGame(page);
  await expect(page.getByRole('heading', { name: /paid leave pd/i })).toBeVisible();
  await menuTo(page, 'settings');
  await expect(page.locator('#menu').getByLabel('Graphics')).toBeVisible();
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
  await menuTo(page, 'calls');
  const start = page.getByRole('button', { name: 'Start call' });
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

test('the title screen leads to each screen, Esc comes back, and the developer menu stays hidden', async ({
  page,
  errors,
}) => {
  // It walks every menu screen and back, which takes over two minutes with software rendering.
  test.slow();
  await openGame(page);
  const nav = page.locator('#menu .home .navBtn:visible .nt');
  await expect(nav).toHaveText(['Play', 'Real Calls', 'Case Board', 'Co-op', 'Career', 'Settings']);
  await expect(page.locator('#dailyPanel')).toBeVisible();
  await page.screenshot({ path: 'test-results/menu-home.png' });
  // Esc goes back one level: the side screens to their parent, the rest to the title screen.
  const parent: Record<string, string> = { calls: 'shift', controls: 'settings', locker: 'personnel' };
  for (const s of [
    'calls',
    'real',
    'cases',
    'coop',
    'settings',
    'controls',
    'personnel',
    'locker',
  ] as const) {
    await menuTo(page, s);
    await page.screenshot({ path: `test-results/menu-${s}.png` });
    await page.keyboard.press('Escape');
    if (parent[s]) {
      await expect(page.locator(`#menu section[data-screen=${parent[s]}]`)).toBeVisible();
      await page.keyboard.press('Escape');
    }
    await expect(page.locator('#menu section[data-screen=home]')).toBeVisible();
  }
  // The developer menu: its key opens it, and it holds the editor, quick starts and test settings.
  await menuTo(page, 'dev');
  await expect(page.getByRole('button', { name: 'Level editor' })).toBeVisible();
  await page.screenshot({ path: 'test-results/menu-dev.png' });
  await page.locator('label[for=devBtnOn]').click();
  await page.locator('#menu section[data-screen=dev] .back').click();
  await expect(page.locator('#devNavBtn')).toBeVisible();
  // A developer-only suspect behavior shows on the Play screen instead of a blank list.
  await page.locator('#devNavBtn').click();
  await page.selectOption('#devDriverSel', 'fight');
  await page.keyboard.press('Escape');
  await menuTo(page, 'calls');
  await expect(page.locator('#driverSel')).toHaveValue('fight');
  // Quick start runs a call straight away and the menu comes back on the developer screen.
  await page.keyboard.press('Backquote');
  await page.locator('#devCalls .devCall[data-mission="birch-produce"]').click();
  await expect.poll(() => page.evaluate(() => window.__ci.mode())).toBe('play');
  expect(await page.evaluate(() => window.__ci.world().level.id)).toBe('neighborhood');
  await page.evaluate(() => window.__ci.toMenu());
  await expect(page.locator('#menu section[data-screen=dev]')).toBeVisible();
  expect(errors).toEqual([]);
});
