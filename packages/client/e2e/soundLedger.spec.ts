import { readFileSync } from 'node:fs';
import { lineKey } from '@ci/shared';
import { expect, openGame, test } from './fixtures';

/**
 * A traffic stop on a fixed seed, played through with a few orders, must not say any
 * officer line that has no recorded clip on disk. (A line whose clip simply hadn't loaded yet in the
 * slow cloud browser is not a gap, so each fallback is checked against voice/index.json.)
 */
const index = (
  JSON.parse(
    readFileSync(new URL('../public/voice/index.json', import.meta.url), 'utf8'),
  ) as { clips: Record<string, string> }
).clips;

test('a traffic stop has no officer lines without a clip', async ({ page, errors }) => {
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.sound.clear();
    ci.start({ seed: 2, driverMode: 'comply' });
    const w = ci.world();
    w.officer.pos.x = -2.6;
    w.officer.pos.z = 3.5;
  });
  // Lines are spoken as the page draws the events, so let a few frames pass after each order.
  const frames = () =>
    page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  for (const command of ['license', 'hands', 'out', 'hands', 'cuff']) {
    await page.evaluate((c) => {
      const ci = window.__ci;
      ci.input({ command: c as never });
      ci.advance(1 / 30);
      ci.input({});
    }, command);
    for (let i = 0; i < 6; i++) {
      await page.evaluate(() => window.__ci.advance(0.5));
      await frames();
    }
  }
  const fallbacks = await page.evaluate(() => {
    const s = window.__ci.sound.summary(-Infinity);
    return { list: s.fallbacks, officer: s.speakers.officer };
  });
  // The stop really talked (otherwise "no gaps" proves nothing).
  expect((fallbacks.officer?.real ?? 0) + (fallbacks.officer?.fallback ?? 0)).toBeGreaterThan(2);
  const officerGaps = fallbacks.list.filter(
    (f) => f.speaker === 'officer' && !hasClip(f.speaker, f.text),
  );
  expect(officerGaps, 'officer lines with no clip on disk').toEqual([]);
  expect(errors).toEqual([]);
});

function hasClip(voice: string, text: string): boolean {
  return !!index[`${voice}/${lineKey(text)}`];
}
