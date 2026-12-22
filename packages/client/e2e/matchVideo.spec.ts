import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { expect, menuTo, openGame, test } from './fixtures';

/**
 * Lines a Real Call up with the video it was rebuilt from (docs/scenes.md, "Matching a video"). Run by
 * `npm run match`; without MATCH it does nothing. Frames of real people stay out of the repository.
 */
type Shot = {
  name: string;
  /** Seconds into the call. Shots are taken in this order. */
  t: number;
  /** Where the officer stands and looks. `yaw` and `pitch` in degrees; or `at`, a person's id to face. */
  x: number;
  z: number;
  yaw?: number;
  at?: string;
  pitch?: number;
};
const FILE = process.env.MATCH ?? '';
const plan = FILE ? (JSON.parse(readFileSync(FILE, 'utf8')) as { call: string; shots: Shot[] }) : null;

test('pictures from where the camera was', async ({ page }) => {
  test.skip(!plan, 'only with MATCH');
  test.setTimeout(900_000);
  const out = resolve(dirname(FILE), 'ours');
  mkdirSync(out, { recursive: true });
  await openGame(page);
  await menuTo(page, 'real');
  await page.locator(`[data-real="${plan!.call}"] [data-act="play"]`).click();
  await page.waitForFunction(() => window.__ci.mode() === 'play');
  // The picture only: the game writes its help, captions and marks on the same canvas.
  await page.evaluate(() => {
    const c = CanvasRenderingContext2D.prototype;
    for (const k of ['fillText', 'strokeText', 'fillRect', 'strokeRect', 'stroke', 'fill'] as const)
      (c as unknown as Record<string, () => void>)[k] = () => undefined;
  });
  await page.addStyleTag({ content: 'body *:not(#screen) { visibility: hidden !important }' });
  for (const s of [...plan!.shots].sort((a, b) => a.t - b.t)) {
    const late = await page.evaluate((s) => {
      const ci = window.__ci;
      const w = ci.world();
      const place = () => {
        w.officer.pos.x = s.x;
        w.officer.pos.z = s.z;
        const who = s.at === 'driver' ? w.driver : w.civilians.find((c) => c.id === s.at);
        const yaw = who ? Math.atan2(s.x - who.pos.x, s.z - who.pos.z) : ((s.yaw ?? 0) * Math.PI) / 180;
        ci.input({ yaw, pitch: ((s.pitch ?? 0) * Math.PI) / 180 });
      };
      place();
      ci.advance(Math.max(1 / 30, s.t - w.t));
      place();
      ci.advance(1 / 30);
      return w.t - s.t;
    }, s);
    expect(late, `${s.name}: shots must be in order`).toBeLessThan(1);
    await page.screenshot({ path: resolve(out, `${s.name}.png`), timeout: 90_000 });
  }
});
