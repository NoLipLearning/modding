import { mkdirSync, writeFileSync } from 'node:fs';
import { drawnFrames, expect, menuTo, openGame, test } from './fixtures';
import {
  aimStep,
  faceDriver,
  saveSheet,
  settled,
  street,
  tile,
  TOOLS,
  type Hand,
  type Pose,
  type TW,
  type W,
} from './handHelpers';

/**
 * The hand sheets: the "before and after" pictures and numbers for the first-person hands and tools,
 * plus the check that switching tools is a motion (never two tools at once, never an empty hand
 * for long). The check always runs. The pictures and numbers only when asked for:
 *
 *   HAND_SHEET=<dir>   write hands.png and numbers.json into <dir>
 *
 * - hands.png: each tool drawn, aimed, firing and reloading.
 * - numbers.json: the frame time and triangle count with nothing in hand and with each tool.
 */
const OUT = process.env.HAND_SHEET;
declare const process: { env: Record<string, string | undefined> };

test('drawing, switching and holstering a tool is a motion', async ({ page, errors }) => {
  test.setTimeout(300_000);
  await openGame(page);
  await street(page);
  expect(await page.evaluate(() => (window.__ci as unknown as Hand).hand())).toMatchObject({
    shown: 0,
    up: 0,
  });

  /** Asks the sim for `to` and watches every drawn frame until the hand has settled. */
  const watch = (to: number) =>
    page.evaluate(
      (to) =>
        new Promise<Pose[]>((done) => {
          const ci = window.__ci;
          ci.input({ yaw: 0, pitch: 0, weapon: to as 0 | 1 | 2 | 3 });
          ci.advance(1 / 30);
          ci.input({ yaw: 0, pitch: 0 });
          const seen: Pose[] = [];
          const t0 = performance.now();
          const tick = () => {
            const p = (ci as unknown as Hand).hand();
            seen.push(p);
            if ((p.phase === 'idle' && p.shown === to) || performance.now() - t0 > 90_000) done(seen);
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
      to,
    );

  // Draw: it comes up from the belt, it does not pop in.
  const draw = await watch(1);
  expect(draw.at(-1)).toEqual({ shown: 1, up: 1, phase: 'idle' });
  expect(draw.every((p) => p.shown === 1 || p.shown === 0)).toBe(true);
  expect(draw.some((p) => p.phase === 'draw')).toBe(true);

  // Switch, each way round: only ever the old tool or the new one, old first, and the hand is
  // never out of view for more than two drawn frames (the test browser draws slowly).
  for (const [from, to] of [
    [1, 2],
    [2, 3],
    [3, 1],
  ] as const) {
    const seen = await watch(to);
    expect(seen.at(-1)).toEqual({ shown: to, up: 1, phase: 'idle' });
    const firstNew = seen.findIndex((p) => p.shown === to);
    expect(seen.slice(0, firstNew).every((p) => p.shown === from)).toBe(true);
    expect(seen.slice(firstNew).every((p) => p.shown === to)).toBe(true);
    let run = 0;
    let worst = 0;
    for (const p of seen) {
      run = p.up < 0.3 ? run + 1 : 0;
      worst = Math.max(worst, run);
    }
    expect(worst).toBeLessThanOrEqual(2);
  }

  // Holster: it goes down, then nothing is shown.
  const away = await watch(0);
  expect(away.at(-1)).toEqual({ shown: 0, up: 0, phase: 'idle' });
  expect(away.some((p) => p.phase === 'holster' && p.shown === 1)).toBe(true);
  expect(errors).toEqual([]);
});

type Pistol = {
  pistolLook(): { slide: number; casings: number };
  sights(h: number): { front: { x: number; y: number }; rear: { x: number; y: number } };
};

test('the pistol: sights on the crosshair, the slide cycles, locks open when empty, brass flies', async ({
  page,
  errors,
}) => {
  test.setTimeout(300_000);
  await openGame(page);
  await street(page);
  const step = (input: Record<string, unknown>, seconds: number) =>
    page.evaluate(
      ([input, seconds]) => {
        window.__ci.input({ yaw: 0, pitch: 0, ...input });
        window.__ci.advance(seconds);
      },
      [input, seconds] as const,
    );
  const look = () => page.evaluate(() => (window.__ci as unknown as Pistol).pistolLook());
  /** Fires one round and reports the pistol as drawn over the next three frames (the furthest back the slide is seen). */
  const fireAndWatch = () =>
    page.evaluate(
      () =>
        new Promise<{ slide: number; casings: number }>((done) => {
          const ci = window.__ci;
          ci.input({ yaw: 0, pitch: 0, aim: true, fire: true });
          ci.advance(1 / 30);
          ci.input({ yaw: 0, pitch: 0, aim: true });
          const seen = { slide: 0, casings: 0 };
          let left = 3;
          const tick = () => {
            const p = (ci as unknown as Pistol).pistolLook();
            seen.slide = Math.max(seen.slide, p.slide);
            seen.casings = Math.max(seen.casings, p.casings);
            if (--left > 0) requestAnimationFrame(tick);
            else done(seen);
          };
          requestAnimationFrame(tick);
        }),
    );
  await step({ weapon: 1 }, 1 / 30);
  await step({ aim: true }, 0.8);
  await settled(page, 1);
  await page.waitForTimeout(600);

  // Aimed: the front sight's dot is on the crosshair (the middle of the view) within 2 pixels at
  // 1280 by 720, and the rear sight is straight below it, close.
  const s = await page.evaluate(() => (window.__ci as unknown as Pistol).sights(720));
  expect(Math.hypot(s.front.x, s.front.y)).toBeLessThan(2);
  expect(Math.abs(s.rear.x)).toBeLessThan(2);
  expect(s.rear.y).toBeGreaterThan(0);
  expect(s.rear.y).toBeLessThan(14);

  // A shot: the slide is fully back on the very next drawn frame, a case is thrown, then it returns.
  expect((await look()).slide).toBe(0);
  await page.evaluate(() => ((window.__ci.world() as unknown as W).officer.ammo = 2));
  const fired = await fireAndWatch();
  expect(fired.slide).toBeGreaterThan(0.85);
  expect(fired.casings).toBe(1);
  await step({ aim: true }, 0.5);
  await expect.poll(async () => (await look()).slide, { timeout: 10_000 }).toBe(0);

  // The last round: the slide stays locked back, and pulling the trigger again only clicks.
  await step({ aim: true, fire: true }, 1 / 30);
  await step({ aim: true }, 0.6);
  await drawnFrames(page, 3);
  expect((await look()).slide).toBeGreaterThan(0.85);
  await step({ aim: true, fire: true }, 1 / 30);
  await step({ aim: true }, 0.3);
  await drawnFrames(page, 2);
  expect((await look()).casings).toBe(2);

  // A reload ends with the slide forward again.
  await step({ aim: true, reload: true }, 1 / 30);
  await step({ aim: true }, 2.2);
  await expect.poll(async () => (await look()).slide, { timeout: 10_000 }).toBe(0);
  expect(errors).toEqual([]);
});

test.describe('hand sheets', () => {
  test.skip(!OUT, 'set HAND_SHEET=<dir> to make the hand sheets');
  test.beforeAll(() => {
    if (OUT) mkdirSync(OUT, { recursive: true });
  });

  test('pictures: each tool drawn, aimed, firing and reloading', async ({ page, browser, errors }) => {
    test.setTimeout(600_000);
    await openGame(page);
    const tiles: { src: string; label: string }[] = [];
    for (let tool = 1; tool <= 3; tool++) {
      const name = TOOLS[tool - 1]!;
      await street(page);
      const step = (input: Record<string, unknown>, seconds: number) =>
        page.evaluate(
          ([input, seconds]) => {
            window.__ci.input({ yaw: 0, pitch: 0, ...input });
            window.__ci.advance(seconds);
          },
          [input, seconds] as const,
        );
      await step({ weapon: tool }, 1 / 30);
      await step({}, 0.5);
      await settled(page, tool);
      tiles.push({ src: await tile(page), label: `${name}: drawn` });
      await step({ aim: true }, 0.6);
      tiles.push({ src: await tile(page), label: `${name}: aimed` });
      await step({ aim: true, fire: true }, 1 / 30);
      await step({ aim: true }, 1 / 30);
      tiles.push({ src: await tile(page), label: `${name}: firing` });
      if (tool === 3) {
        tiles.push({ src: await tile(page), label: `${name}: (no reload)` });
        continue;
      }
      if (tool === 1) {
        // The last round leaves the slide locked back; then the reload in three stages.
        await page.evaluate(() => ((window.__ci.world() as unknown as W).officer.ammo = 1));
        await step({ aim: true }, 0.4);
        await step({ aim: true, fire: true }, 1 / 30);
        await step({ aim: true }, 0.5);
        await page.waitForTimeout(500);
        tiles.push({ src: await tile(page), label: `${name}: empty, slide locked back` });
        // The game also runs in real time between pictures, so the reload is stretched to half a
        // minute for these three: each stage then holds still long enough to photograph.
        type Slow = { equipment: { pistol: { reloadTime: number; reloadReadyAt: number } } };
        const real = await page.evaluate(() => {
          const p = (window.__ci.world() as unknown as Slow).equipment.pistol;
          const was = { reloadTime: p.reloadTime, reloadReadyAt: p.reloadReadyAt };
          p.reloadTime = 30;
          p.reloadReadyAt = 29;
          return was;
        });
        await step({ reload: true }, 1 / 30);
        for (const [wait, label] of [
          [4.6, 'old magazine dropping'],
          [9, 'fresh magazine coming up'],
          [7, 'seated, slide still back'],
        ] as const) {
          await step({}, wait);
          tiles.push({ src: await tile(page), label: `${name}: reload, ${label}` });
        }
        await page.evaluate((real) => {
          Object.assign((window.__ci.world() as unknown as Slow).equipment.pistol, real);
        }, real);
        continue;
      }
      // The wires of the miss hang from the front; then the reload in three stages, stretched the
      // same way as the pistol's.
      await step({}, 0.6);
      tiles.push({ src: await tile(page), label: `${name}: after a miss, wires out` });
      type SlowT = { equipment: { taser: { reloadTime: number; reloadReadyAt: number } } };
      const realT = await page.evaluate(() => {
        const p = (window.__ci.world() as unknown as SlowT).equipment.taser;
        const was = { reloadTime: p.reloadTime, reloadReadyAt: p.reloadReadyAt };
        p.reloadTime = 30;
        p.reloadReadyAt = 29;
        return was;
      });
      await step({ reload: true }, 1 / 30);
      for (const [to, label] of [
        [0.21, 'spent cartridge falling away'],
        [0.58, 'fresh cartridge coming up'],
        [0.8, 'pushed home'],
      ] as const) {
        // Run the sim on to this point of the reload, then let a frame or two be drawn.
        await page.evaluate((to) => {
          const ci = window.__ci;
          const w = ci.world() as unknown as { t: number; officer: { reloadUntil: number } };
          for (let i = 0; i < 400 && 1 - (w.officer.reloadUntil - w.t) / 30 < to; i++) ci.advance(0.1);
        }, to);
        await page.waitForTimeout(350);
        tiles.push({ src: await tile(page), label: `${name}: reload, ${label}` });
      }
      await page.evaluate((realT) => {
        Object.assign((window.__ci.world() as unknown as SlowT).equipment.taser, realT);
      }, realT);
    }
    await saveSheet(browser, `${OUT}/hands.png`, 'Hands and tools (night, flashlight)', 4, tiles);
    expect(errors).toEqual([]);
  });

  test('pictures: the taser in use', async ({ page, browser, errors }) => {
    test.setTimeout(600_000);
    await openGame(page);
    await faceDriver(page);
    const wide = async () => {
      const buf = await page.screenshot({ clip: { x: 240, y: 120, width: 800, height: 600 } });
      return `data:image/png;base64,${buf.toString('base64')}`;
    };
    const tiles: { src: string; label: string }[] = [];
    await page.evaluate(() => {
      const w = window.__ci.world() as unknown as { officer: { fl?: boolean } };
      window.__ci.input({ yaw: 0, pitch: 0, weapon: 2, flashlightToggle: !w.officer.fl });
      window.__ci.advance(1 / 30);
    });
    await aimStep(page, { aim: true }, 0.8);
    await settled(page, 2);
    tiles.push({ src: await wide(), label: 'aimed, ready' });
    await aimStep(page, { aim: true, fire: true }, 1 / 30);
    await aimStep(page, { aim: true }, 0.3);
    tiles.push({ src: await wide(), label: 'hit: wires in him, the cycle running' });
    await aimStep(page, {}, 1.5);
    tiles.push({ src: await wide(), label: 'he is down, wires still in, readout counting' });
    await aimStep(page, {}, 5);
    tiles.push({ src: await wide(), label: 'cycle over' });
    await page.evaluate(() => ((window.__ci.world() as unknown as TW).officer.pos.z += 2.5));
    await aimStep(page, { reload: true }, 1 / 30);
    await aimStep(page, {}, 2.4);
    tiles.push({ src: await wide(), label: 'reloaded: the old wires are left on the ground' });
    await aimStep(page, { aim: true, fire: true }, 1 / 30, 0.1);
    await aimStep(page, { aim: true }, 1, 0.1);
    tiles.push({ src: await wide(), label: 'a miss: wires hang from the taser' });
    await saveSheet(browser, `${OUT}/taser.png`, 'The taser in use (night, flashlight)', 3, tiles);
    expect(errors).toEqual([]);
  });

  test('pictures: the five grips, and three looks', async ({ page, browser, errors }) => {
    test.setTimeout(600_000);
    await openGame(page);
    await street(page);
    type Extra = {
      handLook(l: { skin: number; glove: number; guard: number }): void;
      offHand(r: number): void;
    };
    const hold = (tool: number, aim: boolean) =>
      page.evaluate(
        ([tool, aim]) => {
          window.__ci.input({ yaw: 0, pitch: 0, weapon: tool as 0 | 1 | 2 | 3, aim });
          window.__ci.advance(1 / 30);
          window.__ci.input({ yaw: 0, pitch: 0, aim });
          window.__ci.advance(0.6);
        },
        [tool, aim] as const,
      );
    const tiles: { src: string; label: string }[] = [];
    for (const [tool, aim, label] of [
      [1, true, 'pistol, two hands (aimed)'],
      [1, false, 'pistol, one hand (drawn)'],
      [2, true, 'taser'],
      [3, true, 'pepper spray'],
    ] as const) {
      await hold(tool, aim);
      await settled(page, tool);
      await page.waitForTimeout(400);
      tiles.push({ src: await tile(page), label });
    }
    await hold(0, false);
    await settled(page, 0);
    await page.evaluate(() => (window.__ci as unknown as Extra).offHand(1));
    await page.waitForTimeout(300);
    tiles.push({ src: await tile(page), label: 'empty hand (reaching for the bodycam)' });
    await page.evaluate(() => (window.__ci as unknown as Extra).offHand(0));
    await hold(1, true);
    await settled(page, 1);
    for (const [label, look] of [
      ['look 1: light skin, black gloves', { skin: 0xe0b896, glove: 0x1d2027, guard: 0x474d5c }],
      ['look 2: dark skin, black gloves', { skin: 0x6e4630, glove: 0x1d2027, guard: 0x474d5c }],
      ['look 3: mid skin, tan gloves', { skin: 0x9a6a4a, glove: 0x8a6a42, guard: 0xb89460 }],
    ] as const) {
      await page.evaluate((look) => (window.__ci as unknown as Extra).handLook(look), look);
      await page.waitForTimeout(300);
      tiles.push({ src: await tile(page), label });
    }
    await saveSheet(browser, `${OUT}/grips.png`, 'Grips and looks (night, flashlight)', 4, tiles);
    expect(errors).toEqual([]);
  });

  test('numbers: what the tool in hand costs on Low', async ({ page, errors }) => {
    test.setTimeout(600_000);
    await openGame(page);
    await menuTo(page, 'settings');
    await page.selectOption('#qualitySel', 'low');
    await street(page);
    const rows: Record<string, unknown>[] = [];
    for (let tool = 0; tool <= 3; tool++) {
      await page.evaluate((tool) => {
        window.__ci.input({ yaw: 0, pitch: 0, weapon: tool as 0 | 1 | 2 | 3 });
        window.__ci.advance(1 / 30);
        window.__ci.input({ yaw: 0, pitch: 0 });
        window.__ci.advance(0.3);
      }, tool);
      await settled(page, tool);
      const info = await page.evaluate(() => window.__ci.renderInfo(30));
      rows.push({ inHand: tool === 0 ? 'nothing' : TOOLS[tool - 1], ...info });
    }
    writeFileSync(
      `${OUT}/numbers.json`,
      JSON.stringify(
        {
          note: 'Software rendering in the test browser: compare runs with each other, not with a real machine.',
          quality: 'low',
          rows,
        },
        null,
        2,
      ),
    );
    expect(rows.length).toBe(4);
    expect(errors).toEqual([]);
  });
});
