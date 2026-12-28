// The same story in the browser game, to hold beside Unity's pictures:
//   node tools/unity/stories/browser.mjs <story> <folder for the pictures>
/* global window, KeyboardEvent, performance */
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [name, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL('../../../packages/client', import.meta.url));
const vite = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await vite.listen();
const args = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']; // prettier-ignore
const browser = await chromium.launch({ headless: true, args, channel: process.env.CHANNEL });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.goto(`${vite.resolvedUrls.local[0]}?test=1`);
await page.waitForFunction(() => window.__ci, null, { timeout: 60000 });
await page.evaluate(() => {
  const ci = window.__ci;
  const host = { start: ci.start, world: ci.world, mode: ci.mode, extra: ci };
  const key = (code, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  };
  window.game = { test: { app: () => ({ host }), press: ci.input, hands: { key } } };
});
await page.addScriptTag({ content: readFileSync(new URL(`./${name}.js`, import.meta.url), 'utf8') });
for (;;) {
  const say = await page.evaluate(async () => {
    for (;;) {
      const s = window.story(performance.now() / 1000);
      if (s) return s;
      await new Promise((r) => window.requestAnimationFrame(r));
    }
  });
  if (say === 'done') break;
  if (say.startsWith('take ')) await page.screenshot({ path: `${out}/${say.slice(5)}.jpg`, type: 'jpeg', quality: 92 });
  else console.log('STORY', say);
}
await browser.close();
await vite.close();
process.exit(0);
