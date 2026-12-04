import { expect, openGame, test } from './fixtures';

type DownWorld = {
  t: number;
  officer: {
    pos: { x: number; y: number; z: number };
    hp: number;
    alive: boolean;
    down?: { until: number; prog: number };
  };
  driver: { pos: { x: number; z: number }; exitAt: number; beatAt: number; state: string };
  events: { type: string }[];
  mission: { ended: boolean; endReason: string };
};

/**
 * Officer down (plan O3): shot to nothing, the player is on the ground with a clock, not dead. The
 * call keeps going until they give up (or the clock runs out), and then ends as officer down.
 *   DOWN_SHOTS=<dir>   also save a picture of the on-the-ground screen
 */
test('shot down, the player lies there with a clock, then gives up and the call ends', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const fell = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, driverMode: 'fight' });
    const w = ci.world() as unknown as DownWorld;
    w.driver.exitAt = 0;
    ci.advance(4);
    // He goes for it now.
    w.driver.beatAt = w.t;
    ci.advance(3);
    w.officer.hp = 1;
    // Stand in front of him until he shoots.
    for (let i = 0; i < 120 && w.officer.alive; i++) {
      w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z - 2 };
      ci.advance(0.25);
    }
    return { alive: w.officer.alive, down: !!w.officer.down, ended: w.mission.ended };
  });
  expect(fell).toEqual({ alive: false, down: true, ended: false });
  await page.waitForTimeout(1200);
  if (process.env.DOWN_SHOTS) await page.screenshot({ path: `${process.env.DOWN_SHOTS}/officer-down.png` });
  // Still down a few seconds later, the clock running.
  const later = await page.evaluate(() => {
    const ci = window.__ci;
    ci.advance(3);
    const w = ci.world() as unknown as DownWorld;
    return { down: !!w.officer.down, left: w.officer.down ? w.officer.down.until - w.t : -1 };
  });
  expect(later.down).toBe(true);
  expect(later.left).toBeGreaterThan(60);
  // The Code 4 key gives up.
  const ended = await page.evaluate(() => {
    const ci = window.__ci;
    ci.input({ clear: true });
    ci.advance(0.1);
    ci.input({ clear: false });
    ci.advance(6);
    const w = ci.world() as unknown as DownWorld;
    return {
      out: w.events.some((e) => e.type === 'officerDown'),
      ended: w.mission.ended,
      why: w.mission.endReason,
    };
  });
  expect(ended).toEqual({ out: true, ended: true, why: 'officerDown' });
  expect(errors).toEqual([]);
});
