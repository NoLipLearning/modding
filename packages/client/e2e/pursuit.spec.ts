import { expect, openGame, test } from './fixtures';

type PW = {
  t: number;
  officer: { pos: { x: number; z: number } };
  cars: { id: string; pos: { x: number; z: number }; speed: number; rail?: number; police?: boolean }[];
  pursuit?: { phase: string; outcome?: string; hitAt: number; crashed?: boolean };
  strips?: unknown[];
  crashes?: { at: { x: number; z: number }; yaw: number }[];
  events: { type: string }[];
};

/** Trunk and spikes plan, K3: a unit asks for spikes, the chase comes through town, and it ends. */
test('the spike call: a unit asks for spikes, the marker counts down, and the chase comes through', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  const asked = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 900, spike: 'always' }, seed: 3 });
    const s = ci.shift()!;
    for (let i = 0; i < 200 && s.calls.at(-1)?.state !== 'offered'; i++) ci.advance(1);
    const c = s.calls.at(-1)!;
    return { state: c.state, line: s.radio.at(-1)?.text, at: c.at };
  });
  expect(asked.state).toBe('offered');
  expect(asked.line).toMatch(/Can you get spikes across/);
  await page.keyboard.press('KeyY');
  await page.waitForFunction(() => !!(window.__ci.shift()!.patrol as unknown as PW).pursuit, null, {
    timeout: 60_000,
  });
  // Stand at the side of the road by the spot and watch it come.
  const seen = await page.evaluate((at) => {
    const ci = window.__ci;
    const w = ci.shift()!.patrol as unknown as PW;
    w.officer.pos.x = at.x + 6;
    w.officer.pos.z = at.z + 6;
    ci.input({ yaw: Math.PI / 4, pitch: 0 });
    ci.advance(Math.max(0, w.pursuit!.hitAt - w.t - 1.2));
    return { phase: w.pursuit!.phase, cars: w.cars.filter((c) => c.rail !== undefined).length };
  }, asked.at);
  expect(seen.phase).toBe('chase');
  expect(seen.cars).toBeGreaterThanOrEqual(2);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/pursuit-chase.png' });
  const end = await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const w = s.patrol as unknown as PW;
    for (let i = 0; i < 120 && w.pursuit!.phase !== 'over'; i++) ci.advance(1);
    ci.advance(1);
    const spike = s.calls.find((c) => (c as { pursuit?: unknown }).pursuit)!;
    return {
      phase: w.pursuit!.phase,
      outcome: w.pursuit!.outcome,
      call: spike.state,
      // K5: dispatch then sends the unit to the crash, where the driver is still on scene.
      next: s.calls.at(-1)!.incidentId.startsWith('aftermath-'),
    };
  });
  expect(end).toEqual({ phase: 'over', outcome: 'missed', call: 'done', next: true });
  // He always ends up in a building: two blocks on, by himself.
  await expect.poll(() => page.evaluate(() => window.__ci.crashes())).toBe(1);
  expect(errors).toEqual([]);
});

/** K4: with a strip down, the runner leaves the road and goes into a building in front of you. */
test('the crash: tyres gone, the runner goes into a building, and the front stays smashed', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  const at = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ shift: { length: 900, spike: 'always' }, seed: 3 });
    const s = ci.shift()!;
    for (let i = 0; i < 200 && s.calls.at(-1)?.state !== 'offered'; i++) ci.advance(1);
    return s.calls.at(-1)!.at;
  });
  await page.keyboard.press('KeyY');
  await page.waitForFunction(() => !!(window.__ci.shift()!.patrol as unknown as PW).pursuit, null, {
    timeout: 60_000,
  });
  const hit = await page.evaluate((at) => {
    const ci = window.__ci;
    const w = ci.shift()!.patrol as unknown as PW;
    // A strip across the road at the spot (laying one by hand is the spike strip's own test).
    w.strips = [{ a: { x: at.x - 4, z: at.z - 4 }, b: { x: at.x + 4, z: at.z + 4 }, by: 0, t: 0 }];
    w.officer.pos.x = at.x + 7;
    w.officer.pos.z = at.z + 7;
    ci.input({ yaw: Math.PI / 4, pitch: 0 });
    for (let i = 0; i < 30 * 90 && !w.pursuit!.crashed; i++) ci.advance(1 / 30);
    const c = w.crashes?.[0];
    if (!c) return null;
    // Stand back from the wreck, on the side it came from, and look at it.
    const bx = c.at.x - Math.sin(c.yaw) * 9;
    const bz = c.at.z - Math.cos(c.yaw) * 9;
    w.officer.pos.x = bx;
    w.officer.pos.z = bz;
    ci.input({ yaw: Math.atan2(-(c.at.x - bx), -(c.at.z - bz)), pitch: -0.05 });
    ci.advance(0.5);
    return {
      spiked: w.events.some((e) => e.type === 'spiked'),
      crash: w.events.some((e) => e.type === 'crash'),
    };
  }, at);
  expect(hit).not.toBeNull();
  expect(hit!.spiked).toBe(true);
  expect(hit!.crash).toBe(true);
  await expect.poll(() => page.evaluate(() => window.__ci.crashes())).toBe(1);
  // The sounds go out with the next frame drawn.
  await expect
    .poll(() => page.evaluate(() => window.__ci.audio().filter((x) => x === 'crash' || x === 'alarm')))
    .toEqual(expect.arrayContaining(['crash', 'alarm']));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/pursuit-crash.png' });
  const after = await page.evaluate(() => {
    const ci = window.__ci;
    const s = ci.shift()!;
    const w = s.patrol as unknown as PW;
    for (let i = 0; i < 60 && w.pursuit!.phase !== 'over'; i++) ci.advance(1);
    ci.advance(20);
    const spike = s.calls.find((c) => (c as { pursuit?: unknown }).pursuit)!;
    return { outcome: w.pursuit!.outcome, call: spike.state };
  });
  expect(after).toEqual({ outcome: 'spiked', call: 'done' });
  // It stays smashed for the rest of the shift.
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.__ci.crashes())).toBe(1);
  expect(errors).toEqual([]);
});
