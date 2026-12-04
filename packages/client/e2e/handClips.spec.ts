import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type { Page } from '@playwright/test';
import { expect, openGame, test } from './fixtures';
import { faceDriver, street, type Taser, type TW } from './handHelpers';

/**
 * Not a check: films thirty seconds of each tool for review.
 *   HAND_CLIPS=<dir>   write pistol.mp4, taser.mp4 and spray.mp4 into <dir> (needs ffmpeg)
 *
 * The test browser draws about ten frames a second, so the page's frame clock is taken over and
 * stepped by hand: every picture is exactly 1/24 s of game time after the last, and the clip plays
 * at the speed a real machine would show.
 */
const OUT = process.env.HAND_CLIPS;
const FPS = 24;
const SECONDS = Number(process.env.HAND_CLIP_SECONDS ?? 30);
type Step = [at: number, input: Record<string, unknown>];

/** Takes over requestAnimationFrame: the game only draws a frame when `__step()` is called. */
const holdFrames = (page: Page) =>
  page.evaluate((fps) => {
    let next: FrameRequestCallback | null = null;
    let now = performance.now();
    window.requestAnimationFrame = (cb) => ((next = cb), 0);
    (window as unknown as { __step(): void }).__step = () => {
      const cb = next;
      next = null;
      now += 1000 / fps;
      cb?.(now);
    };
  }, FPS);

/** Yaw and pitch from the officer to the driver's chest. */
const chestAim = (page: Page) =>
  page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as TW;
    const c = (ci as unknown as Taser).driverHitParts()[1]!;
    const dx = c.x - w.officer.pos.x;
    const dz = c.z - w.officer.pos.z;
    return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(c.y - 1.38, Math.hypot(dx, dz)) };
  });

/** Plays the script (inputs at their times, each held until the next) and films it. */
async function film(page: Page, name: string, script: Step[]): Promise<void> {
  const dir = `${tmpdir()}/hand-clip-frames-${name}`;
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  await holdFrames(page);
  // Let the frame that was already on its way land, so the first step has a callback to run.
  await page.waitForTimeout(500);
  let si = 0;
  for (let f = 0; f < FPS * SECONDS; f++) {
    const t = f / FPS;
    let input: Record<string, unknown> | null = null;
    while (si < script.length && script[si]![0] <= t + 1e-6) input = script[si++]![1];
    // The game's canvas is read straight after the frame is drawn: far quicker than a page screenshot.
    const jpeg = await page.evaluate((input) => {
      if (input) window.__ci.input(input);
      (window as unknown as { __step(): void }).__step();
      return (document.querySelector('canvas') as HTMLCanvasElement).toDataURL('image/jpeg', 0.92);
    }, input);
    writeFileSync(`${dir}/f${String(f).padStart(4, '0')}.jpg`, Buffer.from(jpeg.split(',')[1]!, 'base64'));
  }
  const args = ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', `${dir}/f%04d.jpg`];
  execFileSync('ffmpeg', [
    ...args,
    '-c:v',
    'libx264',
    '-crf',
    '27',
    '-pix_fmt',
    'yuv420p',
    `${OUT}/${name}.mp4`,
  ]);
  rmSync(dir, { recursive: true, force: true });
}

/** `n` trigger pulls from `from`, `gap` seconds apart, with `hold` as the rest of the input. */
const pulls = (from: number, n: number, gap: number, hold: Record<string, unknown>): Step[] =>
  Array.from({ length: n }, (_, i): Step[] => [
    [from + i * gap, { ...hold, fire: true }],
    [from + i * gap + 1 / FPS, hold],
  ]).flat();

test.describe('hand clips', () => {
  test.skip(!OUT, 'set HAND_CLIPS=<dir> to film the tools');
  test.describe.configure({ mode: 'serial' });
  // Smaller than the usual window: the test browser draws each frame in software.
  test.use({ viewport: { width: 960, height: 540 } });

  test('clip: the pistol', async ({ page, errors }) => {
    test.setTimeout(1_500_000);
    await openGame(page);
    await street(page);
    const look = (yaw: number, more: Record<string, unknown> = {}) => ({ yaw, pitch: 0, ...more });
    await film(page, 'pistol', [
      [0.5, look(0, { weapon: 1 })],
      [0.6, look(0)],
      [2, look(0.35)],
      [2.8, look(-0.3)],
      [3.6, look(0)],
      [4.2, look(0, { aim: true })],
      ...pulls(5, 12, 0.33, look(0, { aim: true })),
      [9.2, look(0)],
      ...pulls(9.6, 3, 0.4, look(0)),
      ...pulls(11.2, 1, 1, look(0)),
      [12, look(0, { reload: true })],
      [12.1, look(0)],
      [14.5, look(0, { aim: true })],
      ...pulls(15, 2, 0.4, look(0, { aim: true })),
      [16.2, look(0)],
      [21.5, look(0, { aim: true })],
      [23, look(0, { move: { x: 0, z: -1 } })],
      [25, look(0.25)],
      [26.5, look(0, { weapon: 0 })],
      [26.6, look(0)],
    ]);
    expect(errors).toEqual([]);
  });

  test('clip: the taser', async ({ page, errors }) => {
    test.setTimeout(1_500_000);
    await openGame(page);
    await faceDriver(page);
    const a = await chestAim(page);
    const at = (more: Record<string, unknown> = {}) => ({ ...a, ...more });
    await film(page, 'taser', [
      [0.5, at({ weapon: 2 })],
      [0.6, at()],
      [1.6, at({ aim: true })],
      ...pulls(2.6, 1, 1, at({ aim: true })),
      [4, { ...a, pitch: a.pitch - 0.25 }],
      ...pulls(9, 1, 1, { ...a, pitch: a.pitch - 0.25 }),
      [14.5, at({ reload: true })],
      [14.6, at()],
      [17.4, { yaw: a.yaw + 0.5, pitch: 0.25 }],
      ...pulls(18.2, 1, 1, { yaw: a.yaw + 0.5, pitch: 0.25 }),
      [20, { yaw: a.yaw + 0.5, pitch: -0.2 }],
      [22, { yaw: a.yaw, pitch: -0.2 }],
      [24.5, { yaw: a.yaw, pitch: -0.2, weapon: 0 }],
      [24.6, { yaw: a.yaw, pitch: -0.3 }],
    ]);
    expect(errors).toEqual([]);
  });

  test('clip: the pepper spray', async ({ page, errors }) => {
    test.setTimeout(1_500_000);
    await openGame(page);
    await faceDriver(page);
    const a = await chestAim(page);
    const at = (more: Record<string, unknown> = {}) => ({ ...a, ...more });
    const side = { yaw: a.yaw + 0.9, pitch: 0 };
    await film(page, 'spray', [
      [0.5, at({ weapon: 3 })],
      [0.6, at()],
      [2, at({ aim: true })],
      ...pulls(3.2, 1, 1, at({ aim: true })),
      [5.5, side],
      ...pulls(7, 1, 1, side),
      [7.6, { ...side, move: { x: 0, z: -1 } }],
      [9.2, side],
      [10.5, { ...side, move: { x: 0, z: 1 } }],
      [12, side],
      ...pulls(13.5, 1, 1, side),
      ...pulls(16, 1, 1, side),
      [18, at()],
      [22, at({ weapon: 0 })],
      [22.1, at()],
    ]);
    expect(errors).toEqual([]);
  });
});
