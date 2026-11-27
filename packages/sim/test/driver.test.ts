import { describe, expect, test } from 'vitest';
import { aimedAtDriver, emptyInput, step, type World } from '../src/index';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';

const standNear = (w: World) => {
  w.officer.pos = { x: -2.6, y: 0, z: 2.5 };
};
function toStanding(w: World): void {
  w.driver.exitAt = 0;
  expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
}
const types = (w: World) => w.events.map((e) => e.type);

describe('driver intent', () => {
  test('"As it happened" always uses the real incident intent', () => {
    for (let s = 1; s <= 20; s++)
      expect(makeWorld({ seed: s, driverMode: 'asHappened' }).driver.intent).toBe('fight');
  });

  test('random mode follows the template odds (fight 0.4)', () => {
    let fight = 0;
    for (let s = 1; s <= 1000; s++)
      if (makeWorld({ seed: s, driverMode: 'random' }).driver.intent === 'fight') fight++;
    expect(fight / 1000).toBeGreaterThan(0.35);
    expect(fight / 1000).toBeLessThan(0.45);
  });
});

describe('driver exit', () => {
  test('exits when the officer walks up to the door', () => {
    const w = makeWorld();
    w.officer.pos = { x: -2.2, y: 0, z: 6.5 };
    run(w, 0.2);
    expect(types(w)).toContain('exit');
  });

  test('exits on the "out" command', () => {
    const w = makeWorld();
    const inp = emptyInput(w);
    inp.command = 'out';
    step(w, inp);
    expect(w.driver.state).toBe('exiting');
  });

  test('stays seated while the officer is far away and the exit timer has not run out', () => {
    const w = makeWorld();
    w.driver.exitAt = 100;
    run(w, 3);
    expect(w.driver.state).toBe('in_car');
  });
});

describe('commands', () => {
  test('two "hands" commands while aimed make a compliant driver raise his hands', () => {
    const w = makeWorld({ driverMode: 'comply' });
    standNear(w);
    toStanding(w);
    w.driver.beatAt = 999;
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    run(w, 0.6, aim());
    expect(aimedAtDriver(w)).toBe(true);
    step(w, { ...emptyInput(w), ...aim(), command: 'hands' });
    run(w, 1.2, aim());
    step(w, { ...emptyInput(w), ...aim(), command: 'hands' });
    run(w, 0.1, aim());
    expect(w.driver.state).toBe('hands_up');
  });
});

describe('the reach beat', () => {
  test('a driver already on the ground never reaches, and the beat is logged as skipped', () => {
    const w = makeWorld({ driverMode: 'fight' });
    standNear(w);
    toStanding(w);
    w.driver.state = 'prone';
    w.driver.beatAt = w.t + 0.5;
    run(w, 3);
    expect(types(w)).not.toContain('reach');
    expect(types(w)).toContain('beatSkipped');
  });

  test('an armed driver reaches and comes out with a gun', () => {
    const w = makeWorld({ driverMode: 'fight' });
    standNear(w);
    toStanding(w);
    w.driver.beatAt = w.t;
    expect(runUntil(w, (x) => x.driver.state === 'armed', 4)).toBe(true);
    expect(w.events.find((e) => e.type === 'reveal')).toMatchObject({ item: 'gun' });
    expect(w.driver.gunOut).toBe(true);
  });

  test('a compliant driver reaches and comes out with a phone', () => {
    const w = makeWorld({ driverMode: 'comply' });
    standNear(w);
    toStanding(w);
    w.driver.beatAt = w.t;
    expect(runUntil(w, (x) => x.driver.state === 'holding', 4)).toBe(true);
    expect(w.events.find((e) => e.type === 'reveal')).toMatchObject({ item: 'phone' });
  });
});

describe('flee', () => {
  test('a runner bolts when the officer gets close and escapes past 60 m', () => {
    const w = makeWorld({ driverMode: 'flee' });
    standNear(w);
    toStanding(w);
    w.driver.beatAt = 999;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    run(w, 1.5);
    expect(w.driver.state).toBe('flee');
    expect(runUntil(w, (x) => x.driver.escaped, 30)).toBe(true);
    expect(types(w)).toContain('escaped');
    expect(w.mission.ended).toBe(true);
  });
});

describe('liveness', () => {
  test.each(['fight', 'comply', 'flee'] as const)('%s: 90 s with no input never produces NaN', (intent) => {
    const w = makeWorld({ driverMode: intent, seed: 5 });
    run(w, 90);
    for (const v of [w.driver.pos.x, w.driver.pos.z, w.driver.yaw, ...w.driver.pose])
      expect(Number.isFinite(v)).toBe(true);
  });
});
