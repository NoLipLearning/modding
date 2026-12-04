import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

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

type Pose = { shown: number; up: number; phase: string };
type Hand = { hand(): Pose };
type W = {
  t: number;
  officer: { pos: { x: number; z: number }; hp: number; fl?: boolean; ammo: number; taser: number };
  driver: { beatAt: number };
};
const TOOLS = ['pistol', 'taser', 'pepper spray'] as const;

/** A quiet stretch of street at night with the flashlight on, nobody about to interrupt. */
async function street(page: Page): Promise<void> {
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply', levelId: 'neighborhood' });
    const w = ci.world() as unknown as W;
    w.officer.hp = 100000;
    w.driver.beatAt = w.t + 1000;
    w.officer.pos.x = 0;
    w.officer.pos.z = -42;
    ci.input({ yaw: 0, pitch: 0, flashlightToggle: !w.officer.fl });
    ci.advance(1 / 30);
    ci.input({ yaw: 0, pitch: 0 });
    ci.advance(0.2);
  });
  // Each new call shows the full controls list again: put it away.
  await page.keyboard.press('Tab');
}

/** Waits until the hand has finished moving. */
async function settled(page: Page, shown: number): Promise<void> {
  await page.waitForFunction(
    (shown) => {
      const p = (window.__ci as unknown as Hand).hand();
      return p.phase === 'idle' && p.shown === shown;
    },
    shown,
    { timeout: 20_000 },
  );
}

/** The lower middle of the view, where the hands are, as a data URL. */
async function tile(page: Page): Promise<string> {
  const buf = await page.screenshot({ clip: { x: 340, y: 240, width: 600, height: 480 } });
  return `data:image/png;base64,${buf.toString('base64')}`;
}

async function saveSheet(
  browser: Browser,
  path: string,
  title: string,
  cols: number,
  tiles: { src: string; label: string }[],
): Promise<void> {
  const ctx = await browser.newContext({ viewport: { width: 1600, height: 900 } });
  const p = await ctx.newPage();
  const cells = tiles
    .map((t) => `<figure><img src="${t.src}" width="380"><figcaption>${t.label}</figcaption></figure>`)
    .join('');
  await p.setContent(
    `<style>body{margin:0;background:#111;color:#eee;font:14px sans-serif}h1{font-size:18px;margin:10px 12px}
     main{display:grid;grid-template-columns:repeat(${cols},max-content);gap:6px;padding:0 12px 12px}
     figure{margin:0}img{display:block}figcaption{padding:3px 0 6px;color:#bbb}</style>
     <h1>${title}</h1><main>${cells}</main>`,
  );
  await p.waitForFunction(() => [...document.images].every((i) => i.complete));
  await p.locator('body').screenshot({ path });
  await ctx.close();
}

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
            if ((p.phase === 'idle' && p.shown === to) || performance.now() - t0 > 20_000) done(seen);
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
      // Empty it, then catch the reload half way.
      await page.evaluate((tool) => {
        const w = window.__ci.world() as unknown as W;
        if (tool === 1) w.officer.ammo = 3;
        else w.officer.taser = 0;
      }, tool);
      await step({}, tool === 2 ? 6 : 0.5);
      await step({ reload: true }, 1 / 30);
      await step({}, tool === 2 ? 0.9 : 0.7);
      tiles.push({ src: await tile(page), label: `${name}: reloading` });
    }
    await saveSheet(browser, `${OUT}/hands.png`, 'Hands and tools (night, flashlight)', 4, tiles);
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
