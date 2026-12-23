/* global document, window, Buffer, URL */
// Makes packages/client/public/models/k9.bin (Sergeant Biscuit) from the sculpt in src/preview/k9Dogs.ts.
// Run the dev server on port 5199 first: `npx vite --port 5199` in packages/client, then `node tools/k9/bake.mjs`.
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
page.on('console', (m) => console.log(m.text()));
page.on('pageerror', (e) => console.log('ERROR', e.message));
await page.goto(`http://localhost:5199/k9film.html?res=${process.argv[2] ?? 0.0105}`);
await page.waitForFunction(() => document.title === 'ready');
const bytes = Buffer.from(await page.evaluate(() => window.baked()), 'base64');
writeFileSync(new URL('../../packages/client/public/models/k9.bin', import.meta.url), bytes);
console.log(`${(bytes.length / 1024).toFixed(0)} KB`);
await browser.close();
