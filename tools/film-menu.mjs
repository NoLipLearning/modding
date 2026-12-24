/* global window, document, Buffer, URL */
/**
 * Films the scenes that play behind the main menu (packages/client/src/preview/menuFilm.ts), frame by
 * frame, into packages/client/public/menu/<scene>.webm.
 *
 *   cd packages/client && npx vite --port 5199 --strictPort
 *   node tools/film-menu.mjs raccoons            the film (about ten minutes in the cloud)
 *   (CRF=48 before it makes a smaller, softer file; aim for about 2 MB)
 *   node tools/film-menu.mjs raccoons 1,4,9      only stills at these seconds, into /tmp/menu-film
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const [name, stills] = process.argv.slice(2);
const FPS = 24;
const dir = `/tmp/menu-film/${name}`;
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
  ],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// Saving a file while it films must not reload the page.
await page.routeWebSocket(/.*/, () => {});
page.on('pageerror', (e) => console.log('page error:', e.message));
await page.goto(`http://localhost:${process.env.PORT ?? 5199}/menu-film.html?scene=${name}`);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 240000 });
// The models it loads and the finer raccoons arrive a little later.
await page.waitForTimeout(12000);
const secs = await page.evaluate(() => window.secs);
const shot = (t) =>
  page.evaluate((t) => {
    window.frameAt(t);
    return document.querySelector('canvas').toDataURL('image/jpeg', 0.95);
  }, t);
const save = (file, url) => writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
const all = Math.round(secs * FPS);
if (stills) {
  const want = stills.split(',').map((s) => Math.round(Number(s) * FPS));
  for (let f = 0; f <= Math.max(...want); f++) {
    if (want.includes(f)) save(`${dir}/still-${(f / FPS).toFixed(1)}.jpg`, await shot(f / FPS));
    else await page.evaluate((t) => window.frameAt(t, true), f / FPS);
  }
} else {
  rmSync(dir, { recursive: true });
  mkdirSync(dir, { recursive: true });
  await shot(0);
  for (let f = 0; f < all; f++) save(`${dir}/${String(f).padStart(4, '0')}.jpg`, await shot(f / FPS));
  const to = new URL('../packages/client/public/menu/', import.meta.url).pathname;
  mkdirSync(to, { recursive: true });
  const input = ['-y', '-loglevel', 'error', '-framerate', `${FPS}`, '-i', `${dir}/%04d.jpg`];
  execFileSync('ffmpeg', [...input, '-an', '-c:v', 'libvpx-vp9', '-crf', process.env.CRF ?? '44', '-b:v', '0', '-row-mt', '1', '-pix_fmt', 'yuv420p', `${to}${name}.webm`]); // prettier-ignore
}
await browser.close();
console.log('done', name);
