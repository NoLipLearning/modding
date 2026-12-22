import { expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, step, type World } from '../src/index';
import { sanity } from '../src/chaos';
import { CATALOG } from '../test/content';

/**
 * Dec 22: the ambulance drove at full speed straight through anyone who walked into its way (the
 * cartel shootout showed it). It must brake and wait for them, then carry on to the patient.
 */
test('the ambulance stops for someone standing in the road, then carries on when they move', () => {
  const incident = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w: World = createWorld(CATALOG.levels[incident.level]!, incident, {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
  });
  const tick = () => {
    step(w, emptyInput(w));
    expect(sanity(w).filter(([kind]) => kind === 'carThroughPerson')).toEqual([]);
  };
  for (let i = 0; i < 60; i++) tick();
  Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
  issueCommand(w, 'ems');
  const ambulance = () => w.cars.find((c) => c.ambulance);
  for (let i = 0; i < 30 * 60 && !ambulance(); i++) tick();
  const car = ambulance()!;
  expect(car).toBeDefined();
  // The officer walks into the road once it is up to speed, 14 m in front of it.
  for (let i = 0; i < 300 && car.speed < 8; i++) tick();
  const aside = { ...w.officer.pos };
  w.officer.seated = false;
  w.officer.pos = { x: car.pos.x + Math.sin(car.yaw) * 14, y: 0, z: car.pos.z + Math.cos(car.yaw) * 14 };
  for (let i = 0; i < 30 * 6; i++) tick();
  expect(Math.abs(car.speed)).toBeLessThan(0.5);
  expect(w.events.some((e) => e.type === 'emsArrived')).toBe(false);
  w.officer.pos = aside;
  for (let i = 0; i < 30 * 30 && !w.events.some((e) => e.type === 'emsArrived'); i++) tick();
  expect(w.events.some((e) => e.type === 'emsArrived')).toBe(true);
});
