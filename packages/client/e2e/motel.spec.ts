import { expect, openGame, test } from './fixtures';

// Places-and-calls plan, step P4: rooms 2 and 4 of the Alibi Inn have an inside, day and night.
for (const time of ['day', 'night'] as const)
  test(`motel room 4 has an inside at ${time}`, async ({ page }, info) => {
    await openGame(page);
    await page.evaluate((t) => {
      const ci = window.__ci;
      ci.start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', time: t });
      // Out front in the car park, looking at the door of room 4 (yaw -π/2 looks toward +x).
      const o = ci.world()!.officer;
      o.pos.x = 65;
      o.pos.z = -53.6;
      ci.input({ yaw: -Math.PI / 2 });
      ci.advance(0.5);
    }, time);
    await page.screenshot({ path: info.outputPath(`front-${time}.png`) });
    // Step inside, by the bed, looking at the bathroom door.
    const inside = await page.evaluate(() => {
      const ci = window.__ci;
      const o = ci.world()!.officer;
      o.pos.x = 71.4;
      o.pos.z = -54.4;
      ci.input({ yaw: -Math.PI / 2 });
      ci.advance(0.5);
      return { x: o.pos.x, z: o.pos.z };
    });
    // Nothing pushed the officer back out of a solid block.
    expect(inside.x).toBeCloseTo(71.4, 0);
    expect(inside.z).toBeCloseTo(-54.4, 0);
    await page.screenshot({ path: info.outputPath(`inside-${time}.png`) });
  });
