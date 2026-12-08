import type { Page } from '@playwright/test';
import { expect, openGame, test } from './fixtures';

/**
 * Do it many times: the things that happen again and again in a shift (head shots, tases) are done
 * call after call while the graphics memory counts are watched. A leak only shows after many
 * repeats, so this fails when the counts keep climbing after the first few calls settle.
 *
 *   REPEAT=<n>   calls per action (default 8; 50 for a long run)
 */
declare const process: { env: Record<string, string | undefined> };
const N = Math.max(4, Number(process.env.REPEAT ?? 8));
/** How much the counts may still grow between the early calls and the last one. */
const ALLOWED_GROWTH = 0.1;
/**
 * KNOWN LEAK (found by this test, Dec 8, 2026): every new call leaves about 16 shapes (geometries)
 * on the graphics card, whether or not anything is shot or tased (373 after call 1, 488 after
 * call 8). These tests are marked as expected to fail until that is fixed; when the fix lands they
 * start passing, Playwright reports that, and this flag must be taken out.
 */
const KNOWN_LEAK = true;

type V = { x: number; y: number; z: number };
type Mem = { geometries: number; textures: number; programs: number };
type Ci = {
  world(): {
    t: number;
    officer: { pos: V; hp: number };
    driver: { pos: V; state: string; exitAt: number; beatAt: number; tasedCount?: number };
  };
  start(o: Record<string, unknown>): void;
  advance(s: number): void;
  input(p: Record<string, unknown>): void;
  officerEye(): V | null;
  driverHitParts(): V[];
  stats(): { memory: Mem };
};

/** A fresh traffic stop with the driver standing still in front of you. */
async function freshStop(page: Page, seed: number): Promise<void> {
  await page.evaluate((seed) => {
    const ci = window.__ci as unknown as Ci;
    ci.start({ seed, mission: 'traffic-stop', driverMode: 'comply', levelId: 'neighborhood' });
    const w = ci.world();
    w.officer.hp = 100000;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.driver.beatAt = w.t + 1000;
    w.driver.tasedCount = 30;
    w.driver.pos.x = 0;
    w.driver.pos.z = -45;
    w.officer.pos.x = 0;
    w.officer.pos.z = -42;
    ci.advance(0.1);
  }, seed);
}

/** Aims at a hit part (0 = head, 1 = chest) and fires `rounds` times with `weapon` (1 pistol, 2 taser). */
const fireAt = (page: Page, part: number, weapon: number, rounds: number) =>
  page.evaluate(
    ([part, weapon, rounds]) => {
      const ci = window.__ci as unknown as Ci;
      const w = ci.world();
      for (let r = 0; r < rounds; r++) {
        const at = ci.driverHitParts()[part]!;
        const from = ci.officerEye() ?? { x: w.officer.pos.x, y: 1.38, z: w.officer.pos.z };
        const dx = at.x - from.x;
        const dz = at.z - from.z;
        const aim = {
          yaw: Math.atan2(-dx, -dz),
          pitch: Math.atan2(at.y - from.y, Math.hypot(dx, dz)),
          aim: true,
        };
        ci.input({ ...aim, weapon });
        ci.advance(r ? 0.3 : 0.6);
        ci.input({ ...aim, weapon, fire: true });
        ci.advance(1 / 30);
        ci.input({ ...aim, weapon, aim: false });
        ci.advance(0.2);
      }
      ci.input({});
      ci.advance(2);
    },
    [part, weapon, rounds] as const,
  );

const memory = (page: Page) => page.evaluate(() => (window.__ci as unknown as Ci).stats().memory);

async function repeatAndWatch(page: Page, what: string, act: () => Promise<void>): Promise<void> {
  const counts: Mem[] = [];
  for (let i = 0; i < N; i++) {
    await freshStop(page, 100 + i);
    await act();
    // Let a few frames draw, so whatever the action made is really on the graphics card.
    await page.waitForTimeout(600);
    counts.push(await memory(page));
  }
  console.log(
    `${what}, memory after each call:\n${counts.map((m, i) => `  ${i + 1}: ${JSON.stringify(m)}`).join('\n')}`,
  );
  // The first calls build what every call shares; from the third on, the counts must stay level.
  const early = counts[2]!;
  const last = counts[counts.length - 1]!;
  for (const k of ['geometries', 'textures'] as const)
    expect(
      last[k],
      `${what}: ${k} went from ${early[k]} (call 3) to ${last[k]} (call ${N}): something is never freed`,
    ).toBeLessThanOrEqual(Math.ceil(early[k] * (1 + ALLOWED_GROWTH)) + 5);
}

test(`head shots, call after call (${N} calls), leave no memory behind`, async ({ page, errors }) => {
  test.setTimeout(60_000 + N * 45_000);
  test.fail(KNOWN_LEAK, 'every new call leaves about 16 shapes behind (Dec 8, 2026)');
  await openGame(page);
  await page.keyboard.press('Tab');
  await repeatAndWatch(page, 'head shots', () => fireAt(page, 0, 1, 3));
  expect(errors).toEqual([]);
});

test(`tases, call after call (${N} calls), leave no memory behind`, async ({ page, errors }) => {
  test.setTimeout(60_000 + N * 45_000);
  test.fail(KNOWN_LEAK, 'every new call leaves about 16 shapes behind (Dec 8, 2026)');
  await openGame(page);
  await page.keyboard.press('Tab');
  await repeatAndWatch(page, 'tases', () => fireAt(page, 1, 2, 1));
  expect(errors).toEqual([]);
});

test(`starting a call and doing nothing (${N} calls) leaves no memory behind`, async ({ page, errors }) => {
  test.setTimeout(60_000 + N * 45_000);
  test.fail(KNOWN_LEAK, 'every new call leaves about 16 shapes behind (Dec 8, 2026)');
  await openGame(page);
  await page.keyboard.press('Tab');
  await repeatAndWatch(page, 'calls with nothing done', () => page.evaluate(() => window.__ci.advance(2.5)));
  expect(errors).toEqual([]);
});
