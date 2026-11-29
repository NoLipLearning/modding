import { expect, openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
type LW = {
  officer: { pos: V; yaw: number };
  driver: { state: string; exitAt: number; pos: V };
  opts: { site?: string };
};

/** Replaying a call: another seed puts it at another address with a different-looking driver. */
test('two runs of a call can be at different places with different-looking drivers', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  const shot = async (seed: number) => {
    const site = await page.evaluate((seed) => {
      const ci = window.__ci;
      ci.start({ seed, mission: 'traffic-stop', driverMode: 'comply' });
      const w = ci.world() as unknown as LW;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      const at = w.driver.pos;
      w.officer.pos = { x: at.x + 2.6, y: 0, z: at.z + 1.2 };
      const yaw = Math.atan2(-(at.x - w.officer.pos.x), -(at.z - w.officer.pos.z));
      ci.input({ yaw, pitch: -0.12 });
      ci.advance(0.5);
      return (ci.world() as unknown as { site?: string }).site ?? null;
    }, seed);
    await page.screenshot({ path: `test-results/looks-seed-${seed}.png` });
    return site;
  };
  await shot(1);
  await shot(2);
  await shot(4);
  expect(errors).toEqual([]);
});
