/* global Buffer, document, window */
// Renders every cast sheet portrait into packages/client/public/cast/img/<id>.webp.
// Needs the dev server: `npm run dev` in one terminal, then `node tools/cast-portraits.mjs [url] [id,id]`.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const url = (process.argv[2] ?? 'http://localhost:5173') + '/portrait.html' + (process.argv[3] ? `?ids=${process.argv[3]}` : '');
const out = 'packages/client/public/cast/img';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 360, height: 440 } });
page.on('pageerror', (e) => console.error('page error:', e.message));
await page.goto(url);
await page.waitForFunction(() => document.title === 'ready', null, { timeout: 15 * 60_000 });
const shots = await page.evaluate(() => window.__shots);
for (const [id, data] of Object.entries(shots))
  writeFileSync(`${out}/${id}.webp`, Buffer.from(data.split(',')[1], 'base64'));
console.log(`${Object.keys(shots).length} portraits written to ${out}`);
await browser.close();
