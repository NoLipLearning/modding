import { mkdirSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

/**
 * Before and after pictures of the blood looks (see render/goreStyle.ts). Only runs when asked for:
 *
 *   GORE_SHEET=<dir> npx playwright test goreLooks --trace off
 *
 * For each look: the moment a round lands, the scene after three rounds, and the wound close up.
 */
const OUT = process.env.GORE_SHEET;
declare const process: { env: Record<string, string | undefined> };

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: {
    pos: V;
    hp: number;
    yaw: number;
    fl?: boolean;
    longGun?: { id: string; mag: number; spare: number };
  };
  driver: { pos: V; yaw: number; state: string; exitAt: number; beatAt: number };
};
type Hook = { driverHitParts(): V[]; officerEye(): V | null };
const SPOT = { x: 20, z: -89.3 };

const view = (page: Page, at: V, from: V, light: boolean, fire = false, wait = 0.3) =>
  page.evaluate(
    ([at, from, light, fire, wait]) => {
      const ci = window.__ci;
      const w = ci.world() as unknown as W;
      w.officer.pos.x = from.x;
      w.officer.pos.z = from.z;
      const eye = (ci as unknown as Hook).officerEye() ?? { x: from.x, y: 1.38, z: from.z };
      const dx = at.x - from.x;
      const dz = at.z - from.z;
      const aim = {
        yaw: Math.atan2(-dx, -dz),
        pitch: Math.atan2(at.y - eye.y, Math.hypot(dx, dz)),
        aim: false,
        weapon: w.officer.longGun ? 4 : 1,
      };
      if (!!w.officer.fl !== light) {
        ci.input({ ...aim, flashlightToggle: true });
        ci.advance(1 / 30);
      }
      ci.input(aim);
      ci.advance(fire ? 0.6 : wait);
      if (fire) {
        ci.input({ ...aim, fire: true });
        ci.advance(1 / 30);
        ci.input(aim);
        ci.advance(wait);
      }
    },
    [at, from, light, fire, wait] as const,
  );

test.describe('hole looks', () => {
  test.skip(!process.env.HOLE_SHEET, 'set HOLE_SHEET=<dir> to make the bullet hole pictures');
  const dir = process.env.HOLE_SHEET;
  for (const look of (process.env.HOLE_LOOKS ?? 'now,tunnel,crater,chunk').split(',')) {
    test(`hole: ${look}`, async ({ page, errors }) => {
      test.setTimeout(600_000);
      mkdirSync(dir!, { recursive: true });
      await page.goto(`/?test=1&hole=${look}`);
      await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
      const stand = () =>
        page.evaluate((gun) => {
          const ci = window.__ci;
          ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'fight', levelId: 'neighborhood' });
          const w = ci.world() as unknown as W;
          w.officer.hp = 100000;
          w.driver.exitAt = 0;
          for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
          w.driver.beatAt = w.t + 1000;
          w.driver.pos.x = 0;
          w.driver.pos.z = -45;
          w.officer.pos.x = 0;
          w.officer.pos.z = -43.4;
          if (gun) w.officer.longGun = { id: gun, mag: 8, spare: 8 };
          ci.advance(0.3);
        }, process.env.HOLE_GUN ?? '');
      const part = (i: number) =>
        page.evaluate((i) => (window.__ci as unknown as Hook).driverHitParts()[i]!, i);
      const snap = (name: string) =>
        page.screenshot({
          path: `${dir}/${look}${process.env.HOLE_GUN ?? ''}-${name}.png`,
          clip: { x: 340, y: 110, width: 600, height: 500 },
        });
      const from = { x: 0, y: 0, z: -43.4 };
      for (const [name, i, rounds] of [
        ['chest1', 1, 1],
        ['chest3', 1, 3],
        ...(process.env.HOLE_MORE ? ([['chest7', 1, 7]] as const) : []),
      ] as const) {
        await stand();
        await page.keyboard.press('Tab');
        for (let n = 0; n < rounds; n++) await view(page, await part(i), from, false, true, 0.15);
        await page.evaluate(() => window.__ci.advance(4));
        const p = await part(i);
        await view(page, p, { x: p.x + 0.3, y: 0, z: p.z + 0.55 }, true, false, 0.4);
        await snap(name);
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe('render aid', () => {
  test.skip(!process.env.AID_SHEET, 'set AID_SHEET=<dir> to make the render aid pictures');
  test('the med bag, the pad and the dressing', async ({ page, errors }) => {
    test.setTimeout(600_000);
    const dir = process.env.AID_SHEET!;
    mkdirSync(dir, { recursive: true });
    await page.goto('/?test=1');
    await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
    await page.evaluate(() => {
      const ci = window.__ci;
      ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'fight', levelId: 'neighborhood' });
      const w = ci.world() as unknown as W;
      w.officer.hp = 100000;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      w.driver.beatAt = w.t + 1000;
      w.driver.pos.x = 0;
      w.driver.pos.z = -45;
      w.officer.pos.x = 0;
      w.officer.pos.z = -43.4;
      ci.advance(0.3);
    });
    await page.keyboard.press('Tab');
    const chest = () => page.evaluate(() => (window.__ci as unknown as Hook).driverHitParts()[1]!);
    await view(page, await chest(), { x: 0, y: 0, z: -43.4 }, false, true, 0.15);
    await page.evaluate(() => window.__ci.advance(4));
    const p = await chest();
    const from = { x: p.x + 0.5, y: 0, z: p.z + 0.9 };
    await view(page, p, from, true, false, 0.4);
    await page.screenshot({ path: `${dir}/0-before.png` });
    const aided = await page.evaluate(() => {
      const ci = window.__ci;
      const w = ci.world() as unknown as W & { driver: { aided: boolean }; events: { type: string }[] };
      ci.input({ aid: true });
      ci.advance(1 / 30);
      ci.input({ aid: false });
      return w.driver.aided && w.events.some((e) => e.type === 'aid');
    });
    expect(aided).toBe(true);
    let n = 1;
    for (const secs of [0.5, 0.9, 1.6, 2.2, 2.5]) {
      await view(page, p, from, true, false, secs);
      await page.waitForTimeout(secs * 1000);
      await page.screenshot({ path: `${dir}/${n++}-aid.png` });
    }
    // The dressing stays on once the hands have gone.
    await page.waitForFunction(() => !(window.__ci as unknown as { aiding?(): boolean }).aiding?.(), null, {
      timeout: 60_000,
    });
    await page.waitForTimeout(8000);
    await view(page, p, from, true, false, 0.3);
    await page.screenshot({ path: `${dir}/9-done.png` });
    expect(errors).toEqual([]);
  });
});

test.describe('how bodies come to rest', () => {
  test.skip(!process.env.LEGS_SHEET, 'set LEGS_SHEET=<dir> to make the fallen body pictures');
  test('three people shot down, seen whole', async ({ page, errors }) => {
    test.setTimeout(600_000);
    const dir = process.env.LEGS_SHEET!;
    mkdirSync(dir, { recursive: true });
    await page.goto('/?test=1');
    await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
    for (const seed of (process.env.LEGS_SEEDS ?? '3,5,8').split(',').map(Number)) {
      await page.evaluate((seed) => {
        const ci = window.__ci;
        ci.start({ seed, mission: 'traffic-stop', driverMode: 'fight', levelId: 'neighborhood' });
        const w = ci.world() as unknown as W;
        w.officer.hp = 100000;
        w.driver.exitAt = 0;
        for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
        w.driver.beatAt = w.t + 1000;
        w.driver.pos.x = 0;
        w.driver.pos.z = -45;
        w.officer.pos.x = 0;
        w.officer.pos.z = -43.4;
        ci.advance(0.3);
      }, seed);
      await page.keyboard.press('Tab');
      const chest = () => page.evaluate(() => (window.__ci as unknown as Hook).driverHitParts()[1]!);
      for (let n = 0; n < 3; n++)
        await view(page, await chest(), { x: 0, y: 0, z: -43.4 }, false, true, 0.15);
      await page.evaluate(() => window.__ci.advance(5));
      const p = await page.evaluate(() => (window.__ci as unknown as Hook).driverHitParts()[2]!);
      await view(page, { ...p, y: 0.1 }, { x: p.x + 1.0, y: 0, z: p.z + 1.5 }, true, false, 0.4);
      await page.screenshot({
        path: `${dir}/seed-${seed}.png`,
        clip: { x: 240, y: 60, width: 800, height: 600 },
      });
      await view(page, { ...p, y: 0.1 }, { x: p.x - 1.9, y: 0, z: p.z + 0.2 }, true, false, 0.4);
      await page.screenshot({
        path: `${dir}/seed-${seed}-side.png`,
        clip: { x: 240, y: 60, width: 800, height: 600 },
      });
    }
    expect(errors).toEqual([]);
  });
});

test.describe('blood looks', () => {
  test.skip(!OUT, 'set GORE_SHEET=<dir> to make the blood look pictures');
  for (const look of (process.env.GORE_LOOKS ?? 'now,wet,comic,max').split(',')) {
    test(`look: ${look}`, async ({ page, errors }) => {
      test.setTimeout(600_000);
      mkdirSync(OUT!, { recursive: true });
      await page.goto(`/?test=1&gore=${look}`);
      await page.waitForFunction(() => (window as unknown as { __ci?: unknown }).__ci !== undefined);
      await page.evaluate((spot) => {
        const ci = window.__ci;
        ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'fight', levelId: 'neighborhood' });
        const w = ci.world() as unknown as W;
        w.officer.hp = 100000;
        w.driver.exitAt = 0;
        for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
        w.driver.beatAt = w.t + 1000;
        w.driver.pos.x = spot.x;
        w.driver.pos.z = spot.z;
        w.officer.pos.x = spot.x;
        w.officer.pos.z = spot.z + 2.6;
        ci.advance(0.5);
      }, SPOT);
      await page.keyboard.press('Tab');
      const chest = () => page.evaluate(() => (window.__ci as unknown as Hook).driverHitParts()[1]!);
      const front = { x: SPOT.x, y: 0, z: SPOT.z + 2.0 };
      const shots: [string, number, number, number, number][] = [];
      const snap = async (name: string, w = 760, h = 520) =>
        page.screenshot({
          path: `${OUT}/${look}-${name}.png`,
          clip: { x: 640 - w / 2, y: 360 - h / 2, width: w, height: h },
        });
      void shots;
      // 1. The moment the round lands (from the hip, so the pistol is out of the way).
      await view(page, await chest(), front, true);
      await view(page, await chest(), front, true, true, 0.08);
      await snap('1-impact');
      // 2. The floor behind them.
      const c1 = await chest();
      await view(
        page,
        { x: c1.x, y: 0, z: c1.z - 1.2 },
        { x: c1.x + 0.9, y: 0, z: c1.z + 0.4 },
        true,
        false,
        0.6,
      );
      await snap('2-floor');
      // 3. Two more rounds, then let everything land.
      await view(page, await chest(), front, true, true, 0.25);
      await view(page, await chest(), front, true, true, 0.25);
      await page.evaluate(() => window.__ci.advance(3));
      await view(
        page,
        { x: c1.x, y: 0.2, z: c1.z - 1.0 },
        { x: c1.x + 1.7, y: 0, z: c1.z + 1.3 },
        true,
        false,
        0.6,
      );
      await snap('3-after', 1000, 600);
      expect(errors).toEqual([]);
    });
  }
});
