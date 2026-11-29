import { expect, openGame, test } from './fixtures';

type V = { x: number; y: number; z: number };
/** The parts of the world this test reads and sets. */
type EW = {
  t: number;
  officer: { pos: V; yaw: number };
  driver: { state: string; wounded: boolean; hp: number; exitAt: number; pos: V };
  cars: { id: string; pos: V; lights: boolean }[];
  ems?: { phase: string; held: boolean; medics: { pos: V }[]; gurney: { pos: V } };
  events: { type: string; who?: string; text?: string }[];
};

/**
 * E.M.S. end to end: call it for a wounded suspect, and the ambulance drives up with its lights
 * on, two medics come over with the gurney, treat him, load him and wheel him away.
 */
test('the ambulance comes, and its medics put the patient on a gurney and take him', async ({
  page,
  errors,
}) => {
  test.slow();
  await openGame(page);
  await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply' });
    const w = ci.world() as unknown as EW;
    w.driver.exitAt = 0;
    for (let i = 0; i < 100 && w.driver.state !== 'standing'; i++) ci.advance(0.1);
    // Shot and down (the test is about the ambulance, not the shooting).
    w.driver.state = 'down';
    w.driver.wounded = true;
    w.driver.hp = 70;
    w.officer.pos = { x: w.driver.pos.x + 3, y: 0, z: w.driver.pos.z - 2 };
    ci.input({ command: 'ems' });
    ci.advance(1 / 30);
    ci.input({});
  });
  /** Runs until `phase`, then looks at `what` from where the officer stands. */
  const until = (phase: string, what: 'ambulance' | 'patient' | 'gurney', after = 0) =>
    page.evaluate(
      ({ phase, what, after }) => {
        const ci = window.__ci;
        const w = ci.world() as unknown as EW;
        for (let i = 0; i < 1200 && w.ems?.phase !== phase; i++) ci.advance(0.1);
        ci.advance(after);
        const amb = w.cars.find((c) => c.id === 'ambulance');
        const at =
          what === 'ambulance' && amb
            ? amb.pos
            : what === 'gurney' && w.ems
              ? w.ems.gurney.pos
              : w.driver.pos;
        // Stand back a few metres to see the whole crew.
        if (what !== 'ambulance') {
          const dx = w.officer.pos.x - at.x;
          const dz = w.officer.pos.z - at.z;
          const l = Math.hypot(dx, dz) || 1;
          w.officer.pos = { x: at.x + (dx / l) * 4.5, y: 0, z: at.z + (dz / l) * 4.5 };
        }
        const yaw = Math.atan2(-(at.x - w.officer.pos.x), -(at.z - w.officer.pos.z));
        ci.input({ yaw, pitch: what === 'ambulance' ? -0.02 : -0.3 });
        ci.advance(0.4);
        return {
          phase: w.ems?.phase,
          lights: amb?.lights,
          held: w.ems?.held,
          medics: w.ems?.medics.length ?? 0,
          said: w.events.filter((e) => e.type === 'speak' && e.who === 'medic').map((e) => e.text),
          radio: w.events.filter((e) => e.type === 'radio').map((e) => e.text),
          y: w.driver.pos.y,
        };
      },
      { phase, what, after },
    );

  const arrived = await until('approach', 'ambulance');
  expect(arrived.phase).toBe('approach');
  expect(arrived.lights).toBe(true);
  expect(arrived.radio.some((t) => /Medic 7 is en route/.test(t ?? ''))).toBe(true);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/ems-arrived.png' });

  const treating = await until('treat', 'patient');
  expect(treating.medics).toBe(2);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/ems-treat.png' });

  await until('load', 'patient', 0.8);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/ems-lift.png' });

  const wheeling = await until('wheel', 'gurney', 2.5);
  expect(wheeling.held).toBe(true);
  expect(wheeling.y).toBeGreaterThan(0.5);
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/ems-gurney.png' });

  const gone = await until('gone', 'ambulance');
  expect(gone.phase).toBe('gone');
  expect(gone.y).toBeLessThan(-1);
  expect(errors).toEqual([]);
});
