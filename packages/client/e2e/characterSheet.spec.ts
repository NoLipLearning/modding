import { mkdirSync, writeFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { expect, menuTo, openGame, test } from './fixtures';

/**
 * The character sheets: the "before and after" pictures and numbers for the character and gore work.
 * Only runs when asked for (it makes pictures, it checks very little):
 *
 *   CHAR_SHEET=<dir>   write people.png, wounds.png and numbers.json into <dir>
 *
 * - people.png: 12 seeded people, each from the front and from the side.
 * - wounds.png: the same shot into each of the 11 hit capsules (one round, then three).
 * - numbers.json: what carving a wound costs, how many body parts are cached, and the frame
 *   time with 10 walkers in view on Low and High.
 */
const OUT = process.env.CHAR_SHEET;
declare const process: { env: Record<string, string | undefined> };

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: { pos: V; hp: number; yaw: number; fl?: boolean };
  driver: { pos: V; yaw: number; state: string; exitAt: number; beatAt: number; hp: number };
  walkers: { pos: V; yaw: number; speed: number }[];
  events: { type: string; hit?: { kind?: string; part?: number } }[];
};
type Sheet = {
  sculptStats(): { cached: number; carves: number; lastMs: number; maxMs: number; avgMs: number };
  driverHitParts(): { zone: string; x: number; y: number; z: number }[];
};
const EYE = 1.38;
const PART_NAMES = [
  'head',
  'chest',
  'pelvis',
  'upper arm L',
  'forearm L',
  'upper arm R',
  'forearm R',
  'thigh L',
  'shin L',
  'thigh R',
  'shin R',
];

/** Starts a traffic stop and gets the driver out and standing still. */
async function stand(page: Page, seed: number, mode: 'comply' | 'fight'): Promise<void> {
  await page.evaluate(
    ([seed, mode]) => {
      const ci = window.__ci;
      // On foot on the patrol map, in the middle of an empty stretch of Main St: nothing in the way.
      ci.start({ seed, mission: 'traffic-stop', driverMode: mode, levelId: 'neighborhood' });
      const w = ci.world() as unknown as W;
      w.officer.hp = 100000;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      w.driver.beatAt = w.t + 1000;
      w.driver.pos.x = 0;
      w.driver.pos.z = -45;
      w.officer.pos.x = 0;
      w.officer.pos.z = -42;
      ci.advance(0.1);
    },
    [seed, mode] as const,
  );
  // Each new call shows the full controls list again: put it away.
  await page.keyboard.press('Tab');
}

/** Puts the officer `dist` metres from a point, at `angle` round the driver (0 = in front of him), looking at `y`. */
async function lookAt(page: Page, at: V | null, dist: number, angle: number, light: boolean): Promise<void> {
  await page.evaluate(
    ([at, dist, angle, light, eye]) => {
      const ci = window.__ci;
      const w = ci.world() as unknown as W;
      const t = at ?? { x: w.driver.pos.x, y: 1.0, z: w.driver.pos.z };
      const a = w.driver.yaw + angle;
      w.officer.pos.x = t.x - Math.sin(a) * dist;
      w.officer.pos.z = t.z - Math.cos(a) * dist;
      const dx = t.x - w.officer.pos.x;
      const dz = t.z - w.officer.pos.z;
      const aim = { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(t.y - eye, Math.hypot(dx, dz)) };
      if (!!w.officer.fl !== light) {
        ci.input({ ...aim, flashlightToggle: true });
        ci.advance(1 / 30);
      }
      ci.input(aim);
      ci.advance(0.3);
    },
    [at, dist, angle, light, EYE] as const,
  );
}

/** A centred tile of the game view, as a data URL. */
async function tile(page: Page, w: number, h: number): Promise<string> {
  const buf = await page.screenshot({ clip: { x: 640 - w / 2, y: 360 - h / 2, width: w, height: h } });
  return `data:image/png;base64,${buf.toString('base64')}`;
}

/** Lays tiles out in a labelled grid and saves the picture. */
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
    .map((t) => `<figure><img src="${t.src}"><figcaption>${t.label}</figcaption></figure>`)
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

test.describe('character sheets', () => {
  test.skip(!OUT, 'set CHAR_SHEET=<dir> to make the character sheets');
  test.beforeAll(() => {
    if (OUT) mkdirSync(OUT, { recursive: true });
  });

  test('people: 12 seeded people, front and side', async ({ page, browser, errors }) => {
    test.setTimeout(900_000);
    await openGame(page);
    const tiles: { src: string; label: string }[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      await stand(page, seed, 'comply');
      await lookAt(page, null, 3, 0, true);
      tiles.push({ src: await tile(page, 230, 470), label: `seed ${seed} front` });
      await lookAt(page, null, 3, Math.PI / 2, true);
      tiles.push({
        src: await tile(page, 230, 470),
        label: `seed ${seed} from their left (they turn to face you)`,
      });
    }
    await saveSheet(
      browser,
      `${OUT}/people.png`,
      'People: 12 seeds, front and from their left (night, flashlight)',
      6,
      [
        ...tiles.filter((_t, i) => i % 2 === 0).slice(0, 6),
        ...tiles.filter((_t, i) => i % 2 === 1).slice(0, 6),
        ...tiles.filter((_t, i) => i % 2 === 0).slice(6),
        ...tiles.filter((_t, i) => i % 2 === 1).slice(6),
      ],
    );
    expect(errors).toEqual([]);
  });

  test('faces: each mood, face close up and how they stand (plan C9)', async ({ page, browser, errors }) => {
    test.setTimeout(600_000);
    await openGame(page);
    const tiles: { src: string; label: string }[] = [];
    const moods = ['calm', 'nervous', 'drunk', 'hostile', 'pain'] as const;
    const setMood = (m: string) =>
      page.evaluate((m) => {
        const w = window.__ci.world() as unknown as W & {
          driver: { temper: { kind: string; flipAt: number }; wounds: number[] };
        };
        // Held for a while: the numbers would otherwise flip the temper back.
        w.driver.temper.flipAt = w.t + 1000;
        if (m === 'pain') {
          w.driver.temper.kind = 'calm';
          w.driver.wounds[2] = 1;
        } else w.driver.temper.kind = m;
        window.__ci.advance(1.5);
      }, m);
    for (const m of moods) {
      await stand(page, 2, 'comply');
      await setMood(m);
      await lookAt(page, null, 3, 0, true);
      tiles.push({ src: await tile(page, 230, 470), label: `${m}: stance` });
      await setMood(m);
      const head = await page.evaluate(() => {
        const w = window.__ci.world() as unknown as W;
        return { x: w.driver.pos.x, y: 1.72, z: w.driver.pos.z };
      });
      await lookAt(page, head, 0.8, 0, true);
      tiles.push({ src: await tile(page, 300, 340), label: `${m}: face` });
    }
    await saveSheet(browser, `${OUT}/faces.png`, 'Faces and body language by mood', 5, [
      ...tiles.filter((_t, i) => i % 2 === 0),
      ...tiles.filter((_t, i) => i % 2 === 1),
    ]);
    expect(errors).toEqual([]);
  });

  test('wounds: one round, then three, into each hit capsule', async ({ page, browser, errors }) => {
    test.setTimeout(900_000);
    await openGame(page);
    const tiles: { src: string; label: string }[] = [];
    const landed: (number | null)[] = [];
    const ci = () => page.evaluate(() => (window.__ci as unknown as Sheet).sculptStats());
    const partAt = (i: number) =>
      page.evaluate((i) => (window.__ci as unknown as Sheet).driverHitParts()[i]!, i);
    const shoot = (at: V) =>
      page.evaluate(
        ([at, eye]) => {
          const ci = window.__ci;
          const w = ci.world() as unknown as W;
          const from = (ci as unknown as { officerEye(): V | null }).officerEye() ?? {
            x: w.officer.pos.x,
            y: eye,
            z: w.officer.pos.z,
          };
          const dx = at.x - from.x;
          const dz = at.z - from.z;
          const aim = {
            yaw: Math.atan2(-dx, -dz),
            pitch: Math.atan2(at.y - from.y, Math.hypot(dx, dz)),
            aim: true,
          };
          ci.input({ ...aim, weapon: 1 });
          ci.advance(0.6);
          const before = w.events.length;
          ci.input({ ...aim, fire: true });
          ci.advance(1 / 30);
          ci.input({ ...aim, aim: false });
          ci.advance(0.1);
          const shot = w.events.slice(before).find((e) => e.type === 'shot');
          return shot?.hit?.kind === 'driver' ? (shot.hit.part ?? null) : null;
        },
        [at, EYE] as const,
      );
    for (let part = 0; part < PART_NAMES.length; part++) {
      await stand(page, 3, 'fight');
      await lookAt(page, null, 1.6, 0, false);
      landed.push(await shoot(await partAt(part)));
      await page.evaluate(() => window.__ci.advance(1.6));
      await lookAt(page, await partAt(part), 0.9, 0.5, true);
      tiles.push({ src: await tile(page, 300, 300), label: `${PART_NAMES[part]}: 1 round` });
      for (let n = 0; n < 2; n++) {
        await lookAt(page, await partAt(part), 1.6, 0, false);
        await shoot(await partAt(part));
      }
      await page.evaluate(() => window.__ci.advance(1.6));
      await lookAt(page, await partAt(part), 0.9, 0.5, true);
      tiles.push({ src: await tile(page, 300, 300), label: `${PART_NAMES[part]}: 3 rounds` });
    }
    await saveSheet(browser, `${OUT}/wounds.png`, 'Wounds: each hit capsule, 1 round and 3 rounds', 4, tiles);
    const cost = await ci();
    writeFileSync(
      `${OUT}/numbers-wounds.json`,
      JSON.stringify(
        {
          note: 'Software rendering in the test browser: compare runs with each other, not with a real machine.',
          firstRoundLandedOnPart: landed,
          carve: cost,
        },
        null,
        2,
      ),
    );
    // The first round should land where it was aimed on most parts, or the sheet shows the wrong thing.
    expect(landed.filter((p, i) => p === i).length).toBeGreaterThanOrEqual(8);
    expect(errors).toEqual([]);
  });

  for (const quality of ['low', 'high'] as const) {
    test(`numbers: frame time with 10 walkers in view on ${quality}`, async ({ page, errors }) => {
      test.setTimeout(600_000);
      await openGame(page);
      await menuTo(page, 'settings');
      await page.selectOption('#qualitySel', quality);
      const info = await page.evaluate(() => {
        const ci = window.__ci;
        ci.start({ seed: 5, shift: { length: 600 }, traffic: true });
        const w = ci.world() as unknown as W;
        // Ten walkers in two rows a few metres ahead, standing still, facing the camera.
        const o = w.officer.pos;
        w.walkers.slice(0, 10).forEach((p, i) => {
          p.pos.x = o.x - 4.5 + (i % 5) * 2.2;
          p.pos.z = o.z + 5 + Math.floor(i / 5) * 2.5;
          p.speed = 0;
        });
        ci.input({ yaw: Math.PI, pitch: 0 });
        ci.advance(0.5);
        const walkers = Math.min(10, w.walkers.length);
        return { walkers, ...ci.renderInfo(30), cached: (ci as unknown as Sheet).sculptStats().cached };
      });
      await page.screenshot({ path: `${OUT}/walkers-${quality}.png` });
      writeFileSync(`${OUT}/numbers-walkers-${quality}.json`, JSON.stringify({ quality, ...info }, null, 2));
      expect(info.walkers).toBe(10);
      expect(errors).toEqual([]);
    });
  }
});
