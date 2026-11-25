import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { emptyInput, step, type World } from '../src/index';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';

const shots = (w: World) =>
  w.events.filter((e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.by === 'officer');

function driverReady(intent: 'fight' | 'comply' | 'flee', state: 'armed' | 'holding'): World {
  const w = makeWorld({ driverMode: intent });
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  w.driver.beatAt = w.t;
  expect(runUntil(w, (x) => x.driver.state === state, 4)).toBe(true);
  return w;
}

/** Aims for 0.6 s, then pulls the trigger once. */
function aimAndFire(w: World, weapon: 1 | 2 = 1): void {
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon });
  step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon, fire: true });
}

describe('justification', () => {
  test('a round fired at a driver holding a phone is unjustified', () => {
    const w = driverReady('comply', 'holding');
    aimAndFire(w);
    expect(shots(w)[0]).toMatchObject({ justified: false, reason: 'driver holding a cell phone' });
  });

  test('a round fired at a driver pointing a gun is justified', () => {
    const w = driverReady('fight', 'armed');
    aimAndFire(w);
    expect(shots(w)[0]?.justified).toBe(true);
  });
});

describe('damage', () => {
  test('three torso hits put an armed driver down dead and he drops the gun', () => {
    const w = driverReady('fight', 'armed');
    w.officer.hp = 10_000;
    for (let i = 0; i < 6 && w.driver.state !== 'down'; i++) {
      aimAndFire(w);
      run(w, 0.2, { ...aimAtDriver(w), aim: true });
    }
    const down = w.events.find((e) => e.type === 'down');
    expect(down).toMatchObject({ dead: true });
    expect(w.events.some((e) => e.type === 'drop')).toBe(true);
    expect(w.groundGun.visible).toBe(true);
  });

  test('a taser hit drops the driver, who is prone after 5.5 s', () => {
    const w = driverReady('comply', 'holding');
    aimAndFire(w, 2);
    expect(w.driver.state).toBe('tased');
    run(w, 5.7);
    expect(w.driver.state).toBe('prone');
  });
});

describe('interactions', () => {
  test('holding interact for 1.6 s next to a prone driver cuffs him', () => {
    const w = makeWorld();
    w.driver.state = 'prone';
    w.driver.pos = { x: 0, y: 0, z: 5 };
    w.officer.pos = { x: 0, y: 0, z: 4 };
    run(w, 1.7, { interact: true });
    expect(w.driver.state).toBe('cuffed');
    expect(w.events.some((e) => e.type === 'cuffed')).toBe(true);
  });

  test('the officer reaching 0 hp ends the mission 5 s later', () => {
    const w = driverReady('fight', 'armed');
    w.officer.hp = 1;
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z - 2 };
    expect(runUntil(w, (x) => !x.officer.alive, 20)).toBe(true);
    const down = w.events.find((e) => e.type === 'officerDown')!;
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endAt).toBeCloseTo(down.t + 5, 5);
  });

  test('clear is ignored while the driver stands, and ends the call 0.3 s after cuffing', () => {
    const w = makeWorld();
    w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    step(w, { ...emptyInput(w), clear: true });
    expect(w.mission.ended).toBe(false);
    w.driver.state = 'cuffed';
    step(w, { ...emptyInput(w), clear: true });
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endAt).toBeCloseTo(w.t + 0.3, 5);
  });
});

describe('review fixes', () => {
  test('tasering a driver who is already down does not get him back up', () => {
    const w = driverReady('fight', 'armed');
    w.officer.hp = 10_000;
    for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 2 });
    w.driver.state = 'down'; // still upright this tick, so the probes definitely hit him
    w.driver.hp = 0;
    step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon: 2, fire: true });
    expect(w.events.find((e) => e.type === 'taser')).toMatchObject({ hit: false });
    expect(w.driver.state).toBe('down');
    run(w, 6);
    expect(w.driver.state).toBe('down');
  });

  test('pulling the trigger on an empty pistol logs a dry fire', () => {
    const w = makeWorld();
    w.officer.ammo = 0;
    step(w, { ...emptyInput(w), fire: true });
    expect(w.events.some((e) => e.type === 'dryFire')).toBe(true);
  });

  test('reloading a part-empty pistol logs a reload', () => {
    const w = makeWorld();
    w.officer.ammo = 7;
    step(w, { ...emptyInput(w), reload: true });
    expect(w.events.some((e) => e.type === 'reload')).toBe(true);
    run(w, 1.4);
    expect(w.officer.ammo).toBe(15);
  });
});
