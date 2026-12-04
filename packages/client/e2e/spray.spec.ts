import { mkdirSync } from 'node:fs';
import { expect, openGame, test } from './fixtures';
import { saveSheet, settled, street } from './handHelpers';

/**
 * The pepper spray: the guard and the gauge on the can, a cone of mist that is exactly the sim's
 * cone, and a sting at the edges of the view only while you stand in a cloud.
 * With HAND_SHEET=<dir> it also writes spray.png.
 */
const OUT = process.env.HAND_SHEET;
declare const process: { env: Record<string, string | undefined> };

type Spray = {
  sprayLook(): {
    guard: number;
    lit: number;
    press: number;
    clouds: { reach: number; width: number; age: number }[];
    sting: number;
  };
};
type SW = {
  officer: { pos: { x: number; z: number }; pepper: number };
  equipment: { pepper: { range: number; cone: number; charges: number } };
  events: { type: string; a?: { x: number; z: number }; b?: { x: number; z: number } }[];
};
const look = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window.__ci as unknown as Spray).sprayLook());
const step = (page: import('@playwright/test').Page, input: Record<string, unknown>, seconds: number) =>
  page.evaluate(
    ([input, seconds]) => {
      window.__ci.input({ yaw: 0, pitch: 0, weapon: 3, ...input });
      window.__ci.advance(seconds);
    },
    [input, seconds] as const,
  );
/** Moves the officer `metres` along the line of the last burst. */
const walkIn = (page: import('@playwright/test').Page, metres: number) =>
  page.evaluate((metres) => {
    const w = window.__ci.world() as unknown as SW;
    const e = [...w.events].reverse().find((x) => x.type === 'spray')!;
    const dx = e.b!.x - e.a!.x;
    const dz = e.b!.z - e.a!.z;
    const len = Math.hypot(dx, dz);
    w.officer.pos.x += (dx / len) * metres;
    w.officer.pos.z += (dz / len) * metres;
  }, metres);

test('the spray: guard and gauge, a cone as long and wide as the sim says, a sting only inside the cloud', async ({
  page,
  errors,
}) => {
  test.setTimeout(300_000);
  await openGame(page);
  await street(page);
  await step(page, {}, 0.6);
  await settled(page, 3);
  const pz = await page.evaluate(() => (window.__ci.world() as unknown as SW).equipment.pepper);
  expect(await look(page)).toMatchObject({ guard: 0, lit: pz.charges, clouds: [], sting: 0 });

  // Aiming flips the guard up.
  await step(page, { aim: true }, 0.5);
  await expect.poll(async () => (await look(page)).guard, { timeout: 15_000 }).toBe(1);

  // One burst, watched frame by frame: the cloud, then walking into it, then waiting for it to go.
  const seen = await page.evaluate(
    () =>
      new Promise<{ first: ReturnType<Spray['sprayLook']>; inside: number; after: number; frames: number }>(
        (done) => {
          const ci = window.__ci;
          const s = () => (ci as unknown as Spray).sprayLook();
          ci.input({ yaw: 0, pitch: 0, weapon: 3, aim: true, fire: true });
          ci.advance(1 / 30);
          ci.input({ yaw: 0, pitch: 0, weapon: 3, aim: true });
          let n = 0;
          let first: ReturnType<Spray['sprayLook']> | null = null;
          let inside = 0;
          let gone = 0;
          const tick = () => {
            n++;
            const now = s();
            if (n === 3) {
              first = now;
              // Walk straight forward into your own cloud.
              const w = ci.world() as unknown as SW;
              const e = [...w.events].reverse().find((x) => x.type === 'spray')!;
              const len = Math.hypot(e.b!.x - e.a!.x, e.b!.z - e.a!.z);
              w.officer.pos.x += ((e.b!.x - e.a!.x) / len) * 1.8;
              w.officer.pos.z += ((e.b!.z - e.a!.z) / len) * 1.8;
            }
            if (n > 3 && now.clouds.length) inside = Math.max(inside, now.sting);
            if (n > 3 && !now.clouds.length) gone++;
            if (gone >= 12 || n > 400) done({ first: first!, inside, after: now.sting, frames: n });
            else requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        },
      ),
  );
  // The cloud is the sim's cone: as long, as wide, no more.
  expect(seen.first.clouds).toHaveLength(1);
  expect(seen.first.clouds[0]!.reach).toBeLessThanOrEqual(pz.range);
  expect(seen.first.clouds[0]!.reach).toBeGreaterThan(pz.range * 0.99);
  expect(seen.first.clouds[0]!.width).toBeLessThanOrEqual(pz.cone);
  expect(seen.first.clouds[0]!.width).toBeGreaterThan(pz.cone * 0.99);
  // Standing where you sprayed from does not sting; walking into it does; once it has gone, nothing.
  expect(seen.first.sting).toBe(0);
  expect(seen.first.lit).toBe(pz.charges - 1);
  expect(seen.inside).toBeGreaterThan(0.2);
  expect(seen.after).toBe(0);

  // Empty the can: the gauge goes dark and a press only clicks.
  await page.evaluate(() => ((window.__ci.world() as unknown as SW).officer.pepper = 0));
  await step(page, { aim: true }, 1.5);
  await step(page, { aim: true, fire: true }, 1 / 30);
  await step(page, { aim: true }, 0.2);
  await expect.poll(async () => (await look(page)).lit, { timeout: 15_000 }).toBe(0);
  expect((await look(page)).clouds).toHaveLength(0);
  expect(errors).toEqual([]);
});

test.describe('spray sheet', () => {
  test.skip(!OUT, 'set HAND_SHEET=<dir> to make the spray sheet');
  test('pictures: the pepper spray in use', async ({ page, browser, errors }) => {
    test.setTimeout(600_000);
    if (OUT) mkdirSync(OUT, { recursive: true });
    await openGame(page);
    await street(page);
    const wide = async () => {
      const buf = await page.screenshot({ clip: { x: 240, y: 120, width: 800, height: 600 } });
      return `data:image/png;base64,${buf.toString('base64')}`;
    };
    const tiles: { src: string; label: string }[] = [];
    await step(page, {}, 0.6);
    await settled(page, 3);
    tiles.push({ src: await wide(), label: 'drawn: guard down, three bursts on the gauge' });
    await step(page, { aim: true }, 0.6);
    await page.waitForTimeout(400);
    tiles.push({ src: await wide(), label: 'aimed: guard flipped up' });
    await step(page, { aim: true, fire: true }, 1 / 30);
    await step(page, { aim: true }, 1 / 30);
    tiles.push({ src: await wide(), label: 'a burst leaves the nozzle' });
    await page.waitForTimeout(250);
    tiles.push({ src: await wide(), label: 'the cone, hanging' });
    await step(page, { aim: true }, 1.3);
    await step(page, { aim: true, fire: true }, 1 / 30);
    await walkIn(page, 1.8);
    await step(page, { aim: true }, 1 / 30);
    await page.waitForTimeout(350);
    tiles.push({ src: await wide(), label: 'walked into your own cloud: the edges sting' });
    // The test browser draws slowly, so the cloud takes several real seconds to clear here.
    await step(page, {}, 2.5);
    await expect.poll(async () => (await look(page)).sting, { timeout: 30_000 }).toBe(0);
    await page.waitForTimeout(300);
    tiles.push({ src: await wide(), label: 'the cloud has gone: one burst left' });
    await saveSheet(browser, `${OUT}/spray.png`, 'The pepper spray in use (night, flashlight)', 3, tiles);
    expect(errors).toEqual([]);
  });
});
