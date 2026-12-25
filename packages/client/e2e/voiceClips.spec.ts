import { lineKey } from '@ci/shared';
import { expect, openGame, test } from './fixtures';

/** A short silent WAV (16-bit mono), standing in for a recorded line. */
function silentWav(seconds = 0.3, rate = 8000): Buffer {
  const n = Math.round(seconds * rate);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  return b;
}

test('a recorded clip plays instead of the browser voice when one exists for the line', async ({
  page,
  errors,
}) => {
  const key = `officer/${lineKey('Police! Show me your hands!')}`;
  await page.route('**/voice/index.json', (r) =>
    r.fulfill({ json: { clips: { [key]: `mine/${key}.wav` } } }),
  );
  await page.route('**/voice/mine/**', (r) => r.fulfill({ body: silentWav(), contentType: 'audio/wav' }));
  // The actors' own recordings are listed in the game itself; without them only this one clip can load.
  await page.route('**/voice/cast/**', (r) => r.abort());
  await openGame(page);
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
  await expect.poll(() => page.evaluate(() => window.__ci.clips().ready), { timeout: 60_000 }).toBe(1);
  await page.evaluate(() => {
    window.__ci.input({ command: 'hands' });
    window.__ci.advance(1 / 30);
    window.__ci.input({});
  });
  await expect
    .poll(() => page.evaluate(() => window.__ci.audio()), { timeout: 60_000 })
    .toContain(`clip:${key}`);
  expect(errors).toEqual([]);
});

test('a recorded sound effect replaces the synthesized one once it has loaded', async ({ page, errors }) => {
  await page.route('**/sfx/index.json', (r) =>
    r.fulfill({ json: { sounds: { step_road: ['step_road_1.wav', 'step_road_2.wav'] } } }),
  );
  await page.route('**/sfx/step_road_*', (r) =>
    r.fulfill({ body: silentWav(0.1), contentType: 'audio/wav' }),
  );
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 1, driverMode: 'comply' });
    const w = ci.world();
    w.driver.exitAt = 999;
    w.officer.pos.x = 0;
    w.officer.pos.z = 20;
  });
  await expect.poll(() => page.evaluate(() => window.__ci.sounds().ready), { timeout: 60_000 }).toBe(1);
  await page.evaluate(() => window.__ci.input({ move: { x: 0, z: 1 }, sprint: true }));
  await expect
    .poll(() => page.evaluate(() => window.__ci.sounds().played), { timeout: 60_000 })
    .toContain('step_road');
  expect(errors).toEqual([]);
});
