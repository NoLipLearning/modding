import { expect, openGame, test } from './fixtures';

type PW = {
  t: number;
  officer: { pos: { x: number; z: number } };
  cars: { id: string; pos: { x: number; z: number }; speed: number; rail?: number; police?: boolean }[];
  pursuit?: { phase: string; outcome?: string; hitAt: number };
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
    ci.start({ shift: { length: 900, spike: 'always' } as never, seed: 3 });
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
    return { phase: w.pursuit!.phase, outcome: w.pursuit!.outcome, call: s.calls.at(-1)!.state };
  });
  expect(end).toEqual({ phase: 'over', outcome: 'missed', call: 'done' });
  expect(errors).toEqual([]);
});
