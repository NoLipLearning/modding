import { drawnFrames, expect, openGame, test } from './fixtures';
import { aimStep, faceDriver, settled, type Taser, type TW } from './handHelpers';

test('the taser: wires stay in him as long as the sim says, the readout counts the cycle, a miss leaves wires', async ({
  page,
  errors,
}) => {
  test.setTimeout(300_000);
  await openGame(page);
  await faceDriver(page);
  const look = () =>
    page.evaluate(() => {
      const ci = window.__ci;
      const w = ci.world() as unknown as TW;
      const chest = (ci as unknown as Taser).driverHitParts()[1]!;
      const left = w.driver.state === 'tased' ? w.equipment.taser.tasedFor - w.driver.t : 0;
      return { ...(ci as unknown as Taser).taserLook(), chest, state: w.driver.state, left };
    });
  const dist = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  await aimStep(page, { aim: true }, 0.8);
  await settled(page, 2);
  expect(await look()).toMatchObject({ readout: 'RDY', doors: true, wires: [], lying: 0 });

  // A hit: within a few drawn frames the wires run from the front of the taser into his body.
  await aimStep(page, { aim: true, fire: true }, 1 / 30);
  await aimStep(page, { aim: true }, 1 / 30);
  await expect.poll(async () => (await look()).wires[0]?.attached, { timeout: 15_000 }).toBe(true);
  const hit = await look();
  expect(hit.state).toBe('tased');
  expect(hit.wires).toHaveLength(1);
  expect(hit.wires[0]).toMatchObject({ oi: 0, held: true, live: true });
  expect(dist(hit.wires[0]!.a, hit.muzzle)).toBeLessThan(0.05);
  expect(dist(hit.wires[0]!.b, [hit.chest.x, hit.chest.y, hit.chest.z])).toBeLessThan(0.45);
  expect(hit.doors).toBe(false);
  // The readout is the sim's own count of the cycle (the screen is a drawn frame or two behind).
  expect(Math.abs(Number(hit.readout) - hit.left)).toBeLessThan(0.5);

  // They follow him down and stay in for the whole cycle.
  await aimStep(page, {}, 2);
  await drawnFrames(page, 2);
  const mid = await look();
  expect(mid.state).toBe('tased');
  expect(mid.wires[0]).toMatchObject({ attached: true, live: true });
  expect(dist(mid.wires[0]!.b, [mid.chest.x, mid.chest.y, mid.chest.z])).toBeLessThan(0.45);
  expect(Math.abs(Number(mid.readout) - mid.left)).toBeLessThan(0.5);

  // The cycle ends: the current stops and the readout shows zero.
  await expect
    .poll(
      async () => {
        await aimStep(page, {}, 0.5);
        return (await look()).state;
      },
      { timeout: 30_000 },
    )
    .not.toBe('tased');
  await drawnFrames(page, 2);
  const after = await look();
  if (after.wires[0]?.attached) expect(after).toMatchObject({ readout: '0.0', arc: false });
  expect(after.wires.every((w) => !w.live)).toBe(true);

  // Out of reach of the wires: the sim lets go, so they come off and are left lying on the ground.
  await page.evaluate(() => ((window.__ci.world() as unknown as TW).officer.pos.z += 30));
  await aimStep(page, {}, 0.2);
  await expect.poll(async () => (await look()).wires.length, { timeout: 15_000 }).toBe(0);
  expect((await look()).lying).toBe(1);

  // A fresh cartridge: the readout says so while it goes on, then it is ready with its doors shut.
  await aimStep(page, { reload: true }, 1 / 30);
  await aimStep(page, {}, 0.2);
  await expect.poll(async () => (await look()).readout, { timeout: 15_000 }).toBe('LOAD');
  await aimStep(page, {}, 2.2);
  await expect.poll(async () => (await look()).readout, { timeout: 15_000 }).toBe('RDY');
  expect((await look()).doors).toBe(true);

  // A miss into the sky: the wires hang from the taser to the ground until it is put away.
  await aimStep(page, { aim: true, fire: true }, 1 / 30, 0.5);
  await aimStep(page, { aim: true }, 0.5, 0.5);
  await expect.poll(async () => (await look()).wires[0]?.held, { timeout: 15_000 }).toBe(true);
  const miss = await look();
  expect(miss.wires[0]).toMatchObject({ attached: false, live: false });
  expect(miss.readout).toBe('---');
  await page.evaluate(() => {
    window.__ci.input({ yaw: 0, pitch: 0, weapon: 0 });
    window.__ci.advance(0.3);
  });
  await expect.poll(async () => (await look()).wires.length, { timeout: 15_000 }).toBe(0);
  expect((await look()).lying).toBe(2);
  expect(errors).toEqual([]);
});
