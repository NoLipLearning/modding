import type { Page } from '@playwright/test';
import { drawnFrames, expect, openGame, test } from './fixtures';

/**
 * Smooth (whole-game plan, step W15), measured where a headless test can measure it honestly:
 *  - a call inside a shift builds no new shader programs once it is running (a new program is the
 *    long frame: the GPU stalls while it compiles), at day, dusk and night on Medium;
 *  - the step that loads a call does not hold the page for long;
 *  - after ten calls in a row the scene is no bigger and little is left behind on the graphics card.
 * Frame times themselves are not asserted: the test machine draws in software.
 */

type Mem = { geometries: number; textures: number; objects: number; heap: number };

/** Plays the next call of the running shift: offered, taken, arrived, a few seconds on scene, cleared. */
async function playCall(page: Page, n: number, brief = false) {
  await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    s.nextOnViewAt = 1e9;
    s.nextCallAt = s.t + 0.1;
    ci.advance(0.3);
  });
  await page.keyboard.press('KeyY');
  // (A call in the station lobby, where the shift begins, is on scene the moment it is answered.)
  await page.waitForFunction(
    (n) => ['enRoute', 'onScene'].includes(window.__ci.shift()!.calls[n]?.state ?? ''),
    n,
    { timeout: 60_000 },
  );
  const { loadMs, driveMs, more } = await page.evaluate((n) => {
    const ci = window.__ci;
    // The test jumps to the scene. A player drives there, and those frames build the people ahead.
    const driveMs = Math.max(...ci.warmAll());
    const lamps = ci.lamps().length;
    const s = ci.shift()!;
    const c = s.calls[n]!;
    s.patrol.officer.pos.x = c.at.x;
    s.patrol.officer.pos.z = c.at.z;
    const t0 = performance.now();
    ci.advance(0.2);
    return { loadMs: performance.now() - t0, driveMs, more: ci.lamps().length - lamps };
  }, n);
  // One lamp more or less and every shader is built again: a freeze of seconds on arrival (report 588).
  expect(more, 'lamps that came with the call').toBe(0);
  expect(await page.evaluate(() => !!window.__ci.shift()!.call)).toBe(true);
  // Let the scene draw so every program it starts with is built.
  await drawnFrames(page, brief ? 0 : 6);
  const before = await page.evaluate(() => ({
    n: window.__ci.programs(),
    names: window.__ci.programNames(),
  }));
  for (let i = 0; i < 4; i++) {
    await page.evaluate((i) => {
      window.__ci.input({ yaw: i * 1.6, pitch: 0 });
      window.__ci.advance(1.5);
    }, i);
    await drawnFrames(page, brief ? 0 : 2);
  }
  const after = await page.evaluate(() => ({
    n: window.__ci.programs(),
    names: window.__ci.programNames(),
  }));
  const fresh = after.names.filter((x) => !before.names.includes(x)).map((x) => x.slice(0, 120));
  const id = await page.evaluate(
    () => (window.__ci.world() as unknown as { incident: { id: string } }).incident.id,
  );
  await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const w = s.call!;
    w.mission.ended = true;
    w.mission.endAt = w.t;
    ci.input({});
    ci.advance(0.3);
  });
  expect(await page.evaluate(() => !!window.__ci.shift()!.call)).toBe(false);
  await page.waitForTimeout(500);
  return { id, loadMs, driveMs, newPrograms: after.n - before.n, fresh };
}

async function startShift(page: Page, time: string, seed: number) {
  await page.evaluate(
    ([time, seed]) => {
      const ci = window.__ci;
      ci.start({ shift: { length: 3600, spike: 'never' }, seed, driverMode: 'comply', time } as never);
      const s = ci.shift()!;
      s.nextOnViewAt = 1e9;
      s.nextCallAt = 1e9;
      ci.advance(2);
    },
    [time, seed] as const,
  );
  await page.keyboard.press('Space');
  await page.waitForTimeout(1500);
}

for (const time of ['day', 'dusk', 'night'])
  test(`calls in a shift at ${time}: no shader is built mid-call and a call loads quickly`, async ({
    page,
    errors,
  }) => {
    test.slow();
    await page.addInitScript(() => {
      localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: 'medium' }));
    });
    await openGame(page);
    await page.locator('#playBtn').waitFor();
    await startShift(page, time, 21);
    const rows = [];
    for (let n = 0; n < 3; n++) rows.push(await playCall(page, n));
    console.log(
      `smooth ${time}: ${JSON.stringify(rows.map((r) => ({ ...r, loadMs: Math.round(r.loadMs), driveMs: Math.round(r.driveMs) })))}`,
    );
    for (const r of rows) {
      // By name, not by count: ones the last call no longer needs may be let go meanwhile.
      expect(r.fresh, `${r.id} built these mid-call`).toEqual([]);
      expect(r.loadMs, `${r.id} took ${Math.round(r.loadMs)} ms to load`).toBeLessThan(LOAD_MS);
    }
    expect(errors).toEqual([]);
  });

/** The longest a call may hold the page while it loads, in the test profile (software drawing). */
const LOAD_MS = 1500;

test('ten calls in a row: the scene does not grow and little is left on the graphics card', async ({
  page,
  errors,
}) => {
  test.slow();
  // Only counted, never looked at: a small picture and one of each view, or ten calls take a slow
  // machine over 15 minutes.
  await page.setViewportSize({ width: 320, height: 180 });
  await openGame(page);
  await page.locator('#playBtn').waitFor();
  await startShift(page, 'day', 33);
  // Counted once the town is back on screen after the call: it goes back in on the next drawn frame,
  // which a slow machine may not have reached yet (it then counted 2,280 things instead of 3,850).
  const mem = () =>
    page.evaluate(async () => {
      for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next));
      return window.__ci.memory();
    }) as Promise<Mem>;
  await playCall(page, 0, true);
  const one = await mem();
  const ids = [];
  for (let n = 1; n < 10; n++) ids.push((await playCall(page, n, true)).id);
  const ten = await mem();
  console.log(
    `smooth memory: after one ${JSON.stringify(one)}, after ten ${JSON.stringify(ten)}, calls ${ids.join(',')}`,
  );
  // The scene itself must not grow at all.
  expect(ten.objects, `objects: ${one.objects} after one call, ${ten.objects} after ten`).toBeLessThanOrEqual(
    one.objects * 1.2,
  );
  // What sits on the graphics card. The town is sent to the card as it is first looked at, so the
  // count after one call depends on how much of it that call happened to show (568 to 2,078 in
  // three runs). After ten calls it settles at about 2,100 shapes and 260 pictures in every run.
  // Before this step each call left about 600 shapes and 44 pictures behind, which made about
  // 6,000 and 450 by the tenth call; these limits sit between the two.
  expect(ten.geometries, 'shapes on the graphics card after ten calls').toBeLessThanOrEqual(3000);
  expect(ten.textures, 'pictures on the graphics card after ten calls').toBeLessThanOrEqual(350);
  if (one.heap) expect(ten.heap, 'script heap').toBeLessThanOrEqual(one.heap * 1.2 + 20_000_000);
  expect(errors).toEqual([]);
});
