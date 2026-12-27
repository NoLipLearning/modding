import { expect, openGame, test } from './fixtures';
import { settled, street } from './handHelpers';

/**
 * The tool's secondary motion: it pulls in against a wall and never pokes through one, and it
 * lowers after a few seconds unused.
 */
type Sway = { swayLook(): { tuck: number; low: number; clear: boolean; tip: number[] } };
type Box = { center: { x: number; y: number; z: number }; half: { x: number; y: number; z: number } };
type SW = {
  officer: { pos: { x: number; y: number; z: number }; vel: { x: number; z: number } };
  level: { colliders: Box[] };
};

/** Only where the tool points matters here, so nobody waits for the finest town (15 minutes was not enough for it). */
test.beforeEach(({ page }) =>
  page.addInitScript(() => localStorage.setItem('ci-settings-v1', JSON.stringify({ quality: 'low' }))),
);

for (const tool of [1, 2, 3] as const)
  test(`tool ${tool} pulls in against a wall and never pokes through it, facing it or walking along it`, async ({
    page,
    errors,
  }) => {
    test.setTimeout(600_000);
    // About 230 drawn frames, and only where the tool is matters: a small picture (same shape) is all software drawing can manage.
    await page.setViewportSize({ width: 320, height: 180 });
    await openGame(page);
    await street(page);
    {
      await page.evaluate((tool) => {
        window.__ci.input({ yaw: 0, pitch: 0, weapon: tool });
        window.__ci.advance(0.5);
      }, tool);
      await settled(page, tool);
      const seen = await page.evaluate(
        (tool) =>
          new Promise<{ poked: string[]; tuckNear: number; tuckFar: number; cases: number }>((done) => {
            const ci = window.__ci;
            const w = ci.world() as unknown as SW;
            const look = () => (ci as unknown as Sway).swayLook();
            // The biggest solid block on the map: stand in front of its south face.
            const wall = [...w.level.colliders]
              .filter((c) => c.half.y >= 1.5)
              .sort((a, b) => b.half.x * b.half.z - a.half.x * a.half.z)[0]!;
            const face = wall.center.z + wall.half.z;
            const cases: { dist: number; yaw: number; aim: boolean }[] = [];
            for (const aim of [false, true])
              for (const yaw of [0, 0.5, -1, 1.3])
                for (const dist of [0.36, 0.6, 0.9]) cases.push({ dist, yaw, aim });
            const poked: string[] = [];
            let tuckNear = -1;
            let tuckFar = -1;
            let i = 0;
            let frame = 0;
            const place = (c: { dist: number; yaw: number; aim: boolean }) => {
              w.officer.pos.x = wall.center.x;
              w.officer.pos.z = face + c.dist;
              w.officer.vel.x = w.officer.vel.z = 0;
              ci.input({ yaw: c.yaw, pitch: 0, weapon: tool, aim: c.aim });
              ci.advance(c.aim ? 0.5 : 0.1);
            };
            place(cases[0]!);
            const tick = () => {
              // Every drawn frame counts, the very first one at a new spot included.
              const c = cases[i]!;
              const now = look();
              if (!now.clear) poked.push(`${c.aim ? 'aimed' : 'hip'} ${c.yaw} rad at ${c.dist} m`);
              if (++frame >= 2) {
                if (!c.aim && c.yaw === 0 && c.dist === 0.36) tuckNear = now.tuck;
                frame = 0;
                i++;
                if (i >= cases.length) {
                  // Back in the open: it comes out again.
                  w.officer.pos.z = face + 6;
                  ci.input({ yaw: 0, pitch: 0, weapon: tool });
                  ci.advance(2);
                  let wait = 0;
                  const out = () => {
                    tuckFar = look().tuck;
                    if (tuckFar === 0 || ++wait > 200)
                      done({ poked, tuckNear, tuckFar, cases: cases.length });
                    else requestAnimationFrame(out);
                  };
                  requestAnimationFrame(out);
                  return;
                }
                place(cases[i]!);
              }
              requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        tool,
      );
      expect(seen.cases).toBe(24);
      expect(seen.poked, `tool ${tool}`).toEqual([]);
      expect(seen.tuckNear).toBe(1);
      expect(seen.tuckFar).toBe(0);

      // Walking along the wall, shoulder to it, turning in and out: every frame, the tip stays this side.
      const walk = await page.evaluate(
        (tool) =>
          new Promise<{ poked: number; frames: number; moved: number }>((done) => {
            const ci = window.__ci;
            const w = ci.world() as unknown as SW;
            const wall = [...w.level.colliders]
              .filter((c) => c.half.y >= 1.5)
              .sort((a, b) => b.half.x * b.half.z - a.half.x * a.half.z)[0]!;
            w.officer.pos.x = wall.center.x - wall.half.x * 0.6;
            w.officer.pos.z = wall.center.z + wall.half.z + 0.36;
            const x0 = w.officer.pos.x;
            let poked = 0;
            let frames = 0;
            const tick = () => {
              // Heading along the wall (+x), weaving toward it and away.
              const yaw = -Math.PI / 2 + Math.sin(frames * 0.35) * 0.7;
              ci.input({ yaw, pitch: 0, weapon: tool, move: { x: 0, z: -1 } });
              ci.advance(0.1);
              if (!(ci as unknown as Sway).swayLook().clear) poked++;
              if (++frames >= 25) done({ poked, frames, moved: Math.abs(w.officer.pos.x - x0) });
              else requestAnimationFrame(tick);
            };
            requestAnimationFrame(tick);
          }),
        tool,
      );
      expect(walk.moved).toBeGreaterThan(1);
      expect(walk.poked, `tool ${tool} walking`).toBe(0);
      await page.evaluate(() => window.__ci.input({ yaw: 0, pitch: 0 }));
    }
    expect(errors).toEqual([]);
  });

test('an unused tool lowers after a few seconds and comes back up to aim', async ({ page, errors }) => {
  test.setTimeout(600_000);
  // The tool lowers over drawn frames, a few hundredths of a second each on a slow machine: a small picture keeps that short.
  await page.setViewportSize({ width: 320, height: 180 });
  await openGame(page);
  await street(page);
  const look = () => page.evaluate(() => (window.__ci as unknown as Sway).swayLook());
  await page.evaluate(() => {
    window.__ci.input({ yaw: 0, pitch: 0, weapon: 1 });
    window.__ci.advance(0.5);
  });
  await settled(page, 1);
  expect((await look()).low).toBe(0);
  const tipUp = (await look()).tip[1]!;
  await expect.poll(async () => (await look()).low, { timeout: 300_000 }).toBe(1);
  expect((await look()).tip[1]!).toBeLessThan(tipUp - 0.05);
  await page.evaluate(() => {
    window.__ci.input({ yaw: 0, pitch: 0, weapon: 1, aim: true });
    window.__ci.advance(0.5);
  });
  await expect.poll(async () => (await look()).low, { timeout: 60_000 }).toBeLessThan(0.05);
  expect(errors).toEqual([]);
});
