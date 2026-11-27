import type { Page } from '@playwright/test';

/** Scripts an armed run (driver draws, officer shoots him down, renders aid, clears) via the test hook. */
export async function armedRun(page: Page, seed = 3, officers?: string[]): Promise<void> {
  await page.evaluate(
    ([s, more]) => {
      const ci = window.__ci;
      ci.start({ seed: s, driverMode: 'fight', ...(more ? { officers: more } : {}) });
      const w = ci.world();
      w.officer.pos.x = -2.6;
      w.officer.pos.z = 3.5;
      w.officer.hp = 100000;
      w.driver.exitAt = 0;
      for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
      ci.input({ command: 'hands' });
      ci.advance(1 / 30);
      ci.input({});
      w.driver.beatAt = w.t;
      for (let i = 0; i < 60 && w.driver.state !== 'armed'; i++) ci.advance(0.1);
      for (let i = 0; i < 10 && w.driver.state !== 'down'; i++) {
        const dx = w.driver.pos.x - w.officer.pos.x;
        const dz = w.driver.pos.z - w.officer.pos.z;
        const aim = {
          yaw: Math.atan2(-dx, -dz),
          pitch: Math.atan2(1.25 - 1.38, Math.hypot(dx, dz)),
          aim: true,
        };
        ci.input(aim);
        ci.advance(0.6);
        ci.input({ ...aim, fire: true });
        ci.advance(1 / 30);
      }
      w.officer.pos.x = w.driver.pos.x + 1.2;
      w.officer.pos.z = w.driver.pos.z - 0.6;
      ci.input({ aid: true });
      ci.advance(1 / 30);
      ci.input({ clear: true });
      ci.advance(1 / 30);
      ci.input({});
      // Step to the end here: CI draws a frame every few seconds and each steps at most 1/6 s.
      for (let i = 0; i < 40 && !(w.mission.ended && w.t >= w.mission.endAt); i++) ci.advance(0.25);
    },
    [seed, officers] as const,
  );
  await page.locator('#review').waitFor({ state: 'visible' });
}
