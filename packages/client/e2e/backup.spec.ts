import { expect, openGame, test } from './fixtures';

test('call for backup: Unit 14 drives up, gets out and stands cover where you can see him', async ({
  page,
  errors,
}) => {
  await openGame(page);
  const r = await page.evaluate(() => {
    const ci = window.__ci;
    ci.start({ seed: 3, mission: 'traffic-stop', driverMode: 'comply' });
    type O = { pos: { x: number; z: number }; seated?: boolean; ai?: { phase: string }; name?: string };
    const w = ci.world() as unknown as {
      officers: O[];
      cars: { id: string; speed: number; lights: boolean }[];
      events: { type: string; text?: string }[];
    };
    ci.input({ command: 'backup' });
    ci.advance(1 / 30);
    // Look back down the road the car comes up.
    ci.input({ yaw: 0, pitch: -0.02 });
    ci.advance(17);
    const driving = w.officers[1]?.ai?.phase;
    return {
      driving,
      lights: w.cars.find((c) => c.id === 'backup')?.lights,
      radio: w.events.filter((e) => e.type === 'radio').map((e) => e.text),
    };
  });
  expect(r.driving).toBe('driving');
  expect(r.lights).toBe(true);
  expect(r.radio.some((t) => /Unit 14 is en route/.test(t ?? ''))).toBe(true);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/backup-arriving.png' });

  const r2 = await page.evaluate(() => {
    const ci = window.__ci;
    type O = { pos: { x: number; z: number }; ai?: { phase: string } };
    const w = ci.world() as unknown as { officers: O[]; driver: { pos: { x: number; z: number } } };
    ci.advance(12);
    // Face the stopped car and the suspect: Unit 14 should be in view, covering.
    const b = w.officers[1]!;
    const me = w.officers[0]!;
    const yaw = Math.atan2(-(b.pos.x - me.pos.x), -(b.pos.z - me.pos.z));
    ci.input({ yaw, pitch: -0.05 });
    ci.advance(0.5);
    return { phase: b.ai?.phase, d: Math.hypot(b.pos.x - w.driver.pos.x, b.pos.z - w.driver.pos.z) };
  });
  expect(r2.phase).toBe('onFoot');
  expect(r2.d).toBeLessThan(11);
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-results/backup-cover.png' });
  expect(errors).toEqual([]);
});
