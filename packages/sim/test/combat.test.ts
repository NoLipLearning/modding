import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { emptyInput, step, taserLinkOf, type World } from '../src/index';
import { aimAndFire, aimAtDriver, driverReady, makeWorld, run, runUntil } from './helpers';

const shots = (w: World) =>
  w.events.filter((e): e is Extract<SimEvent, { type: 'shot' }> => e.type === 'shot' && e.by === 'officer');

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
  test('the taser link can be read without changing anything: there while he is down, gone out of reach', () => {
    const w = driverReady('comply', 'holding');
    expect(taserLinkOf(w, w.officer)).toBe(-1);
    aimAndFire(w, 2);
    expect(taserLinkOf(w, w.officer)).toBe(0);
    run(w, 2);
    expect(taserLinkOf(w, w.officer)).toBe(0);
    // Too far for the wires: reading says so, and leaves the officer's own record alone.
    w.officer.pos = { ...w.officer.pos, z: w.officer.pos.z - 40 };
    expect(taserLinkOf(w, w.officer)).toBe(-1);
    expect(w.officer.taserLink).toBe(0);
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

  test('the officer reaching 0 hp goes down; giving up (or the clock) ends the mission 5 s later', () => {
    const w = driverReady('fight', 'armed');
    w.officer.hp = 1;
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z - 2 };
    expect(runUntil(w, (x) => !x.officer.alive, 20)).toBe(true);
    expect(w.officer.down).toBeDefined();
    expect(w.mission.ended).toBe(false);
    step(w, { ...emptyInput(w), clear: true });
    const down = w.events.find((e) => e.type === 'officerDown')!;
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endAt).toBeCloseTo(down.t + 5, 5);
  });

  test('clear is ignored while the driver stands, and ends the call 2.4 s after cuffing (the bodycam switch-off)', () => {
    const w = makeWorld();
    w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
    w.driver.exitAt = 0;
    runUntil(w, (x) => x.driver.state === 'standing', 5);
    step(w, { ...emptyInput(w), clear: true });
    expect(w.mission.ended).toBe(false);
    w.driver.state = 'cuffed';
    step(w, { ...emptyInput(w), clear: true });
    expect(w.mission.ended).toBe(true);
    expect(w.mission.endAt).toBeCloseTo(w.t + 2.4, 5);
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
    w.officer.weapon = 1;
    w.officer.ammo = 0;
    step(w, { ...emptyInput(w), fire: true });
    expect(w.events.some((e) => e.type === 'dryFire')).toBe(true);
  });

  test('reloading a part-empty pistol logs a reload', () => {
    const w = makeWorld();
    w.officer.weapon = 1;
    w.officer.ammo = 7;
    step(w, { ...emptyInput(w), reload: true });
    expect(w.events.some((e) => e.type === 'reload')).toBe(true);
    run(w, 1.4);
    expect(w.officer.ammo).toBe(15);
  });
});
