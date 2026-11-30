import { openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
type W = {
  t: number;
  officer: { pos: V; yaw?: number; weapon: number; seated?: boolean };
  driver: { pos: V; state: string; exitAt: number };
};

/** In-game shots of the chunky faceted look (saved to test-results/style-*.png for review). */
test('style shots', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const shot = async (name: string) => {
    await page.keyboard.press('Tab'); // each new call shows the controls list again: hide it
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/style-${name}.png` });
  };
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 999;
    ci.input({ yaw: w.officer.yaw ?? 0, pitch: -0.05 });
    ci.advance(0.5);
  });
  await shot('street');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    const d = w.driver.pos;
    w.officer.pos.x = d.x + 0.4;
    w.officer.pos.z = d.z + 2.2;
    const dx = d.x - w.officer.pos.x;
    const dz = d.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: -0.02 });
    ci.advance(0.6);
  });
  await shot('driver');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as W;
    w.officer.pos.x = -24;
    w.officer.pos.z = 62;
    ci.input({ yaw: 0, pitch: 0.02 });
    ci.advance(0.5);
  });
  await shot('house');
  await page.evaluate(() => {
    const ci = window.__ci;
    const w2 = ci.world() as unknown as W;
    w2.officer.pos.x = -24;
    w2.officer.pos.z = 94;
    ci.input({ yaw: Math.PI, pitch: 0.02 });
    ci.advance(0.5);
  });
  await shot('house2');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, mission: 'bar-fight' });
    ci.advance(1.5);
  });
  await shot('bar');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    const w = ci.world() as unknown as W;
    w.officer.pos.x = 6.45;
    w.officer.pos.z = -93.15;
    const look = { yaw: Math.PI, pitch: -0.05 };
    ci.input({ ...look, interact: true });
    ci.advance(1 / 30);
    ci.input(look);
    ci.advance(0.5);
  });
  await shot('patrol');
  void errors;
});

/** The world: a street of houses, a house front, interiors, items and the far road (test-results/world-*.png). */
test('world', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  let first = true;
  const shot = async (name: string) => {
    if (first) await page.keyboard.press('Tab'); // each new call shows the controls list again: hide it
    first = false;
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/world-${name}.png` });
  };
  /** Stands the officer at (x, z) looking at (tx, th, tz). */
  const look = (from: [number, number], to: [number, number, number], secs = 0.4) =>
    page.evaluate(
      ([from, to, secs]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as W;
        w.officer.pos.x = from[0];
        w.officer.pos.z = from[1];
        const dx = to[0] - from[0];
        const dz = to[2] - from[1];
        ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(to[1] - 1.38, Math.hypot(dx, dz)) });
        ci.advance(secs);
      },
      [from, to, secs] as const,
    );
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    ci.advance(0.3);
  });
  await look([32, 60], [25, 1.5, 78]);
  await shot('street');
  await look([-13.5, 80.5], [-19.5, 2.4, 77]);
  await shot('house');
  await look([30, 72], [24.5, 2, 77]);
  await shot('house2');
  await look([3, -70], [0, 1, 30]);
  await shot('road');
  await page.evaluate(() => {
    const ci = window.__ci as unknown as { showItems(x: number, y: number, z: number): void };
    ci.showItems(28, 0, 72);
  });
  await look([28.2, 72.75], [28.2, 0.05, 72]);
  await shot('items');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 2, mission: 'bar-fight' });
    ci.advance(1.5);
  });
  await page.keyboard.press('Tab');
  await look([-16, -31], [-24, 1, -32]);
  await shot('bar');
  await look([-24.4, -31.8], [-26, 0.95, -33]);
  await shot('bar-counter');
  await look([16.5, 13.2], [21, 0.7, 17]);
  await shot('kitchen');
  await look([19.2, 13.4], [14.6, 0.8, 16.4]);
  await shot('living');
  void errors;
});

/** The cars: the patrol car (front three-quarter and the door lettering), a stopped car and a street. */
test('cars', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const shot = async (name: string, hide = false) => {
    if (hide) await page.keyboard.press('Tab'); // each new call shows the controls list again: hide it
    await page.waitForTimeout(500);
    await page.screenshot({ path: `test-results/style-cars-${name}.png` });
  };
  /** Stands the officer at (x, z) looking at (tx, th, tz). */
  const look = (from: [number, number], to: [number, number, number], standing = false) =>
    page.evaluate(
      ([from, to, standing]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as W;
        w.officer.pos.x = from[0];
        w.officer.pos.z = from[1];
        const dx = to[0] - from[0];
        const dz = to[2] - from[1];
        ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(to[1] - 1.38, Math.hypot(dx, dz)) });
        ci.advance(standing ? 0.6 : 0.4);
      },
      [from, to, standing] as const,
    );
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 999;
    ci.advance(0.5);
  });
  await look([-1.4, 1.2], [-4.4, 0.9, -2.4]);
  await shot('patrol-front', true);
  await look([-0.2, -5.6], [-4.4, 0.75, -3.0]);
  await shot('patrol-side');
  await look([-9.5, -9], [-6, 0.9, 6]);
  await shot('street');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as W;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
  });
  await look([-0.6, 11.5], [-4.6, 0.95, 7.2], true);
  await shot('stop', true);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 3,
      mission: 'traffic-stop',
      levelId: 'neighborhood',
      site: 'main-st-north',
      driverMode: 'comply',
      car: true,
    });
    ci.advance(0.3);
  });
  await look([-1.5, 62], [3, 0.9, 82]);
  await shot('street-two', true);
  await look([-49.2, -26], [-52.9, 0.95, -21]);
  await shot('pickup');
  void errors;
});

/** The chest-cam hands and weapons (saved to test-results/hands-*.png for review). */
test('hands and weapons', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const prep = (weapon: number, aim: boolean) =>
    page.evaluate(
      ([weapon, aim]) => {
        const ci = window.__ci;
        ci.start({ seed: 5, mission: 'traffic-stop', driverMode: 'comply' });
        const w = ci.world() as unknown as W;
        w.driver.exitAt = 0;
        for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
        const d = w.driver.pos;
        w.officer.pos.x = d.x + 0.4;
        w.officer.pos.z = d.z + 3;
        w.officer.weapon = weapon as number;
        const dx = d.x - w.officer.pos.x;
        const dz = d.z - w.officer.pos.z;
        ci.input({ yaw: Math.atan2(-dx, -dz), pitch: -0.05, aim: aim as boolean });
        ci.advance(1);
      },
      [weapon, aim] as const,
    );
  const shot = async (name: string) => {
    await page.keyboard.press('Tab');
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/hands-${name}.png` });
  };
  await prep(1, true);
  await shot('pistol-aim');
  await prep(1, false);
  await shot('pistol-low');
  await prep(2, true);
  await shot('taser-aim');
  await prep(1, true);
  await page.evaluate(() => {
    const ci = window.__ci;
    const w = ci.world() as unknown as W & { officer: { ammo: number } };
    w.officer.ammo = 6;
    const look = { yaw: w.officer.yaw ?? 0, pitch: -0.05, aim: true };
    ci.input({ ...look, reload: true });
    ci.advance(0.1);
    ci.input(look);
    ci.advance(0.4);
  });
  await shot('pistol-reload');
  void errors;
});

/** People close up, officer full body and a civilian at mid range (test-results/people-*.png). */
test('people shots', async ({ page, errors }) => {
  test.slow();
  await openGame(page);
  const aimAt = (
    who: 'driver' | 'officer1' | 'civ',
    dist: number,
    height: number,
    side: number,
    fromBehind = false,
  ) =>
    page.evaluate(
      ([who, d, h, s, behind]) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as W & {
          officers: { pos: V }[];
          civilians: { pos: V }[];
        };
        const t =
          who === 'driver' ? w.driver.pos : who === 'officer1' ? w.officers[1]!.pos : w.civilians[0]!.pos;
        w.officer.pos.x = t.x + s;
        w.officer.pos.z = t.z + (behind ? -d : d);
        const dx = t.x - w.officer.pos.x;
        const dz = t.z - w.officer.pos.z;
        ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(h - 1.38, Math.hypot(dx, dz)) });
        ci.advance(0.35);
      },
      [who, dist, height, side, fromBehind] as const,
    );
  const shot = async (name: string, hide = false) => {
    if (hide) await page.keyboard.press('Tab'); // each new call shows the controls list again: hide it
    await page.waitForTimeout(400);
    await page.screenshot({ path: `test-results/people-${name}.png` });
  };
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'fight' });
    const w = ci.world() as unknown as W & {
      officer: { hp: number; fl?: boolean };
      driver: { beatAt: number };
    };
    w.officer.hp = 100000;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    w.driver.beatAt = ci.world().t + 1000;
    if (w.officer.fl) {
      ci.input({ flashlightToggle: true });
      ci.advance(1 / 30);
      ci.input({});
    }
  });
  await aimAt('driver', 1.1, 1.68, 0.1);
  await shot('face-close', true);
  await aimAt('driver', 3.2, 1.6, 0.4);
  await shot('face-mid');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply', officers: ['Reyes'] });
    ci.advance(0.5);
  });
  await aimAt('officer1', 2.6, 1.0, 0.7);
  await shot('officer', true);
  await aimAt('officer1', 2.2, 1.0, -0.5, true);
  await shot('officer-back');
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({
      seed: 1,
      driverMode: 'comply',
      levelId: 'apartment',
      suspectAt: 'suspectStart',
      civilians: [
        {
          id: 'neighbor',
          name: 'Neighbor',
          start: 'neighborStart',
          exit: 'hallExit',
          odds: { calm: 1 },
          asHappened: 'calm' as const,
        },
      ],
    });
    ci.advance(0.5);
    const w = ci.world() as unknown as W & { civilians: { pos: V }[] };
    const c = w.civilians[0]!;
    const dx = c.pos.x - w.officer.pos.x;
    const dz = c.pos.z - w.officer.pos.z;
    ci.input({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(1.2 - 1.38, Math.hypot(dx, dz)) });
    ci.advance(0.3);
  });
  await shot('civilian', true);
  void errors;
});
