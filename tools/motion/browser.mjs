/* global window, performance, localStorage */
import { chromium } from '@playwright/test';

/**
 * The real game in a browser that stands still until it is told to go on: software drawing takes about a
 * second a picture, so the page's own clock is held and `tick` draws one picture at a time.
 */
export async function openStill(base = 'http://localhost:5182', size = { width: 1280, height: 720 }) {
  const browser = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio'],
  });
  const page = await browser.newPage({ viewport: size });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.addInitScript(() => {
    // Shadows on, as most play it, but half the dots: a picture a second here, not one in five.
    const custom = { renderScale: 0.6, shadows: true, shadowMap: 1024, bloom: true, sculpt: 'high' };
    localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: 'custom', custom }));
    let queue = [];
    let now = performance.now();
    let n = 1;
    window.requestAnimationFrame = (f) => (queue.push([n, f]), n++);
    window.cancelAnimationFrame = (id) => (queue = queue.filter(([k]) => k !== id));
    window.__tick = (ms = 16.7) => {
      now = Math.max(now + ms, performance.now());
      const go = queue;
      queue = [];
      for (const [, f] of go) f(now);
    };
  });
  await page.goto(`${base}/?test=1`, { waitUntil: 'load', timeout: 120000 });
  await page.waitForFunction(() => !!window.__ci, null, { timeout: 120000 });
  const tick = async (n = 1, wait = 40) => {
    for (let i = 0; i < n; i++) {
      await page.evaluate(() => window.__tick(50));
      await page.waitForTimeout(wait);
    }
  };
  return { browser, page, errors, tick };
}
