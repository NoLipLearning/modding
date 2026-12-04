import { expect, openGame, test } from './fixtures';

// Places-and-calls plan, step P2: Probable Cause Donuts is a room you can walk into, day and night.
for (const time of ['day', 'night'] as const)
  test(`the donut shop has an inside at ${time}`, async ({ page }, info) => {
    await openGame(page);
    await page.evaluate((t) => {
      const ci = window.__ci;
      ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', time: t });
      // Out front on the pavement, looking in through the door (yaw π looks toward +z).
      const o = ci.world()!.officer;
      o.pos.x = 17.4;
      o.pos.z = -77;
      ci.input({ yaw: Math.PI });
      ci.advance(0.5);
    }, time);
    await page.screenshot({ path: info.outputPath(`front-${time}.png`) });
    // Walk in: stand at the counter, then go through to the back door.
    const inside = await page.evaluate(() => {
      const ci = window.__ci;
      const o = ci.world()!.officer;
      o.pos.x = 13.2;
      o.pos.z = -70.5;
      ci.input({ yaw: Math.PI });
      ci.advance(0.5);
      return { x: o.pos.x, z: o.pos.z };
    });
    // Nothing pushed the officer back out of a solid block.
    expect(inside.x).toBeCloseTo(13.2, 0);
    expect(inside.z).toBeCloseTo(-70.5, 0);
    await page.screenshot({ path: info.outputPath(`inside-${time}.png`) });
  });
