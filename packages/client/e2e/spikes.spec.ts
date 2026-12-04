import { expect, openGame, test } from './fixtures';

type SW = {
  officer: { pos: { x: number; z: number }; seated?: boolean; strip?: boolean };
  cars: { pos: { x: number; z: number }; speed: number; flats?: number; strips?: number }[];
  strips?: unknown[];
  events: { type: string }[];
};

/** Trunk and spikes plan, K2: take a strip from the patrol car, throw it across the road, drive over it. */
test('a spike strip: take it from the car, see where it will land, throw it, and flatten your own tyres', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const r = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as SW;
    const car = w.cars[0]!;
    const tap = (look: { yaw: number; pitch: number }) => {
      ci.input({ ...look, interact: true });
      ci.advance(1 / 30);
      ci.input(look);
      ci.advance(0.1);
    };
    // Behind the car (it faces +z).
    w.officer.pos.x = car.pos.x;
    w.officer.pos.z = car.pos.z - 2.95;
    tap({ yaw: Math.PI, pitch: -0.3 });
    const took = !!w.officer.strip;
    const left = car.strips;
    // To the side of the road ahead of the car, facing across it.
    w.officer.pos.x = car.pos.x + 3;
    w.officer.pos.z = car.pos.z + 9;
    ci.input({ yaw: Math.PI / 2, pitch: -0.4 });
    ci.advance(0.2);
    return { took, left };
  });
  expect(r.took).toBe(true);
  expect(r.left).toBe(1);
  // The outline is drawn with the next frame.
  await expect.poll(() => page.evaluate(() => window.__ci.strips())).toEqual({ laid: 0, ghost: true });
  await page.screenshot({ path: 'test-results/spikes-ghost.png' });
  const laid = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as SW;
    ci.input({ yaw: Math.PI / 2, pitch: -0.4, interact: true });
    ci.advance(1 / 30);
    ci.input({ yaw: Math.PI / 2, pitch: -0.4 });
    ci.advance(0.3);
    return { n: w.strips?.length ?? 0, carrying: !!w.officer.strip };
  });
  expect(laid).toEqual({ n: 1, carrying: false });
  await expect.poll(() => page.evaluate(() => window.__ci.strips())).toEqual({ laid: 1, ghost: false });
  await page.screenshot({ path: 'test-results/spikes-laid.png' });
  const drove = await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as SW;
    const car = w.cars[0]!;
    w.officer.pos.x = car.pos.x + 1.45;
    w.officer.pos.z = car.pos.z - 0.15;
    const look = { yaw: Math.PI, pitch: -0.05 };
    ci.input({ ...look, interact: true });
    ci.advance(1 / 30);
    ci.input({ ...look, move: { x: 0, z: 1 } });
    ci.advance(6);
    return {
      seated: !!w.officer.seated,
      flats: car.flats ?? 0,
      speed: car.speed,
      spiked: w.events.some((e) => e.type === 'spiked'),
    };
  });
  expect(drove.seated).toBe(true);
  expect(drove.spiked).toBe(true);
  expect(drove.flats).toBeGreaterThan(0);
  // Walking pace, however hard you press.
  expect(drove.speed).toBeLessThan(1.7);
  await page.screenshot({ path: 'test-results/spikes-flat.png' });
  expect(errors).toEqual([]);
});
