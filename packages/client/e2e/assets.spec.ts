import { expect, openGame, test } from './fixtures';

// The asset packs are gitignored (`npm run assets:import`), so this only runs where they exist.
test('imported city kit and characters load without errors', async ({ page, errors }) => {
  const probe = await page.request.get('/packs/downtown-city/Exports/glTF%20(Godot)/Building_Small_1.gltf');
  // Vite answers a missing file with index.html, so check for JSON rather than the status.
  const imported = probe.ok() && (await probe.text()).trimStart().startsWith('{');
  test.skip(!imported, 'asset packs not imported');
  await openGame(page, () => {
    if (window.speechSynthesis) window.speechSynthesis.speak = () => undefined;
  });
  await page.evaluate(() => window.__ci.start({ seed: 1, driverMode: 'comply' }));
  const assets = () =>
    page.evaluate(() => (window.__ci as unknown as { assets(): Record<string, string> }).assets());
  await expect
    .poll(async () => Object.values(await assets()).every((s) => s !== 'loading'), { timeout: 60_000 })
    .toBe(true);
  const status = await assets();
  expect(Object.keys(status).length).toBeGreaterThan(5);
  expect(Object.entries(status).filter(([, s]) => s !== 'loaded')).toEqual([]);
  await page.evaluate(() => window.__ci.advance(2));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: 'test-results/assets-loaded.png' });
  expect(errors).toEqual([]);
});
