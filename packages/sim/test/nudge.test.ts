import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import { createShift, emptyInput, step, stepAll } from '../src/index';
import { NUDGE_AT, nextObjective } from '../src/nudge';
import { unstick, UNSTICK_AFTER } from '../src/vehicle';
import { carPoint } from '../src/vehicle';
import { makeWorld } from './helpers';

const radioLines = (w: ReturnType<typeof makeWorld>) =>
  w.events.filter((e) => e.type === 'radio').map((e) => (e as { text: string }).text);

describe('never stuck', () => {
  test('every objective in every call has a plain line to nudge with', () => {
    for (const inc of Object.values(CATALOG.incidents))
      for (const ob of inc.objectives ?? [])
        expect((ob.nudge ?? ob.text).length, `${inc.id}/${ob.id}`).toBeGreaterThan(5);
  });

  test('doing nothing brings a line, then the pulse and marker, then an offer of help', () => {
    const w = makeWorld({ driverMode: 'comply', twists: 'none' });
    const idle = () => step(w, emptyInput(w));
    const next = nextObjective(w)!;
    expect(next).not.toBeNull();
    while (w.t < NUDGE_AT[0] + 1) idle();
    expect(w.mission.nudge!.level).toBe(1);
    expect(radioLines(w).some((l) => l.toLowerCase().includes(next.nudge.toLowerCase().slice(0, 12)))).toBe(
      true,
    );
    while (w.t < NUDGE_AT[1] + 1) idle();
    expect(w.mission.nudge!.level).toBe(2);
    while (w.t < NUDGE_AT[2] + 1) idle();
    expect(w.mission.nudge!.level).toBe(3);
    expect(radioLines(w).some((l) => l.includes('need a hand'))).toBe(true);
    step(w, { ...emptyInput(w), answer: true });
    expect(w.backup).toBeTruthy();
  });

  test('doing something starts the clock again', () => {
    const w = makeWorld({ driverMode: 'comply', twists: 'none' });
    while (w.t < 30) step(w, emptyInput(w));
    step(w, { ...emptyInput(w), command: 'engine' });
    while (w.t < 60) step(w, emptyInput(w));
    expect(w.mission.nudge!.level).toBe(0);
  });

  test('Code 4 refused says why', () => {
    const w = makeWorld({ driverMode: 'comply', twists: 'none' });
    step(w, { ...emptyInput(w), clear: true });
    expect(w.mission.ended).toBe(false);
    expect(w.mission.refused?.why).toMatch(/^Not yet/);
  });

  test('a car wedged against a wall is put back on the road', () => {
    const hood = CATALOG.levels.neighborhood!;
    const w = createShift(hood, {
      seed: 1,
      incidents: Object.values(CATALOG.incidents).filter((i) => i.site),
    }).patrol;
    w.cars = w.cars.filter((c) => !c.ai);
    w.walkers = [];
    const car = w.cars[0]!;
    car.pos = { x: 2, y: 0, z: 15 };
    car.yaw = Math.PI / 2; // at Alder Court's wall
    w.officer.pos = carPoint(car, { x: 1.45, z: -0.15 });
    const tick = (p = {}) => stepAll(w, [{ ...emptyInput(w), ...p }]);
    tick({ interact: true });
    tick();
    for (let i = 0; i < 30 * (UNSTICK_AFTER + 4) && (car.stuck ?? 0) < UNSTICK_AFTER - 0.1; i++)
      tick({ move: { x: 0, z: 1 } });
    expect(car.stuck ?? 0).toBeGreaterThan(1);
    expect(unstick(w, car)).toBe(true);
    expect(car.speed).toBe(0);
  });
});
