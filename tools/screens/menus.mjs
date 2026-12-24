/* eslint-disable no-undef -- most of this runs inside the page */
/** Walks every menu screen at many window sizes and lists what is cut, covered, overlapping or unreadable. */
import { arg, check, launch, openPage, OUT, print, save, tally } from './lib.mjs';

const SIZES = [
  ['1280x720', 1280, 720, 1],
  ['1366x768', 1366, 768, 1],
  ['1512x767', 1512, 767, 1],
  ['1920x1080', 1920, 1080, 1],
  ['2560x1440', 2560, 1440, 1],
  ['3440x1440', 3440, 1440, 1],
  ['1024x700', 1024, 700, 1],
  ['1280z125', 1280, 720, 1.25],
  ['1920z125', 1920, 1080, 1.25],
  ['1280z150', 1280, 720, 1.5],
  ['1920z150', 1920, 1080, 1.5],
].filter((s) => !arg('size') || arg('size').split(',').includes(s[0]));
const SCREENS = [
  'home',
  'shift',
  'real',
  'cases',
  'calls',
  'training',
  'coop',
  'personnel',
  'locker',
  'settings',
  'settings-all',
  'controls',
  'credits',
  'dev',
].filter((s) => !arg('screen') || arg('screen').split(',').includes(s));
const storage = arg('storage') ? JSON.parse(arg('storage')) : undefined;
const tag = arg('tag', 'new');
const shots = arg('shots', '').split(',').filter(Boolean);

const browser = await launch();
const rows = [];
const { page, errors } = await openPage(browser, { storage });
for (const [size, w, h, z] of SIZES) {
  await page.setViewportSize({ width: Math.round(w / z), height: Math.round(h / z) });
  for (const s of SCREENS) {
    const at = `${s}@${size}`;
    // The way a player gets there: by the buttons.
    const path = {
      real: ['real'],
      cases: ['real', 'cases'],
      calls: ['real', 'calls'],
      training: ['real', 'training'],
      locker: ['personnel', 'locker'],
      controls: ['settings', 'controls'],
      'settings-all': ['settings'],
    }[s] ?? [s];
    for (let i = 0; i < 4; i++) {
      if (
        await page.evaluate(
          () =>
            window.__ci.menuScreen() === 'home' &&
            !document.querySelector('section[data-screen=home]').hidden,
        )
      )
        break;
      await page.keyboard.press('Escape');
    }
    if (s === 'dev') await page.keyboard.press('Backquote');
    else if (s !== 'home')
      for (const p of path)
        await page
          .locator(`#menu section:not([hidden]) [data-go=${p}]`)
          .first()
          .click({ timeout: 4000 })
          .catch((e) => rows.push({ kind: 'cannot-open', a: `${p}: ${e.message.split('\n')[0]}`, at }));
    if (s === 'settings-all') await page.locator('#setTabAll').click();
    if (s === 'shift') await page.evaluate(() => (document.getElementById('mutDetails').open = true));
    if (s === 'settings-all') await page.evaluate(() => (document.getElementById('advGfx').open = true));
    await page.waitForTimeout(350);
    const shown = await page.evaluate(() =>
      [...document.querySelectorAll('#menu section[data-screen]:not([hidden])')]
        .map((x) => x.dataset.screen)
        .join(),
    );
    if (shown !== s.replace('-all', ''))
      rows.push({ kind: 'wrong-screen', a: `wanted ${s}, on show: ${shown || 'nothing'}`, at });
    for (const r of await check(page, 'body')) rows.push({ ...r, at });
    await page.evaluate(() => (document.getElementById('menu').scrollTop = 0));
    if (shots.includes(size) || shots.includes('all'))
      await page.screenshot({ path: `${OUT}/menu-${tag}-${s}-${size}.png` });
    save(`menus-${tag}`, tally(rows));
  }
}
print(tally(rows));
console.log('screens:', SIZES.length * SCREENS.length, 'errors:', [...new Set(errors)]);
await browser.close();
