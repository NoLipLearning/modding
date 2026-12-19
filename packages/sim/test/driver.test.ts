import { describe, expect, test } from 'vitest';
import { aimedAtDriver, emptyInput, step, type World } from '../src/index';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';
import { fightOf } from '../src/driver/fight';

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

  test('random mode follows the template odds (fight 0.25)', () => {
    let fight = 0;
    for (let s = 1; s <= 1000; s++)
      if (makeWorld({ seed: s, driverMode: 'random' }).driver.intent === 'fight') fight++;
    expect(fight / 1000).toBeGreaterThan(0.21);
    expect(fight / 1000).toBeLessThan(0.29);
  });
});

describe('driver exit', () => {
  test('stays seated when the officer walks up to the door (traffic stop)', () => {
    const w = makeWorld();
    w.officer.pos = { x: -2.2, y: 0, z: 6.5 };
    run(w, 2);
    expect(w.driver.state).toBe('in_car');
    expect(types(w)).not.toContain('exit');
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

describe('turn around and walk back', () => {
  /** A compliant driver out of the car with his hands up, the officer 7 m back covering him. */
  function handsUp(): World {
    const w = makeWorld({ driverMode: 'comply' });
    w.officer.pos = { x: -3, y: 0, z: -2 };
    toStanding(w);
    w.driver.beatAt = 999;
    w.driver.compliance = 60;
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    step(w, { ...emptyInput(w), ...aim(), command: 'hands' });
    // Orders need a moment between them.
    run(w, 1.2, aim());
    expect(w.driver.state).toBe('hands_up');
    return w;
  }
  const facing = (w: World) => {
    const d = w.driver;
    const toOfficer = Math.atan2(w.officer.pos.x - d.pos.x, w.officer.pos.z - d.pos.z);
    return Math.abs(Math.atan2(Math.sin(d.yaw - toOfficer), Math.cos(d.yaw - toOfficer)));
  };
  const dist = (w: World) => Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z);

  test('"Turn around" turns his back to the officer and keeps it there', () => {
    const w = handsUp();
    expect(facing(w)).toBeLessThan(0.5);
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    step(w, { ...emptyInput(w), ...aim(), command: 'turn' });
    run(w, 2, aim());
    expect(facing(w)).toBeGreaterThan(Math.PI - 0.4);
    expect(w.driver.state).toBe('hands_up');
  });

  test('"Walk back" backs him up to the officer, back turned, and he stops close by', () => {
    const w = handsUp();
    const start = dist(w);
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    step(w, { ...emptyInput(w), ...aim(), command: 'walkback' });
    run(w, 2, aim());
    expect(facing(w)).toBeGreaterThan(Math.PI - 0.6);
    expect(dist(w)).toBeLessThan(start - 0.5);
    run(w, 15, aim());
    expect(w.driver.walkBack).toBe(false);
    expect(dist(w)).toBeLessThan(2.8);
    expect(dist(w)).toBeGreaterThan(1.5);
    expect(w.driver.state).toBe('hands_up');
  });

  test('a driver who will not listen yet answers back and stays put', () => {
    const w = handsUp();
    w.driver.temper.kind = 'hostile';
    w.driver.compliance = 25;
    const aim = () => ({ ...aimAtDriver(w), aim: true });
    const at = { ...w.driver.pos };
    step(w, { ...emptyInput(w), ...aim(), command: 'walkback' });
    run(w, 2, aim());
    expect(w.driver.walkBack).toBe(false);
    expect(Math.hypot(w.driver.pos.x - at.x, w.driver.pos.z - at.z)).toBeLessThan(0.2);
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
    // Dec 19: some runners hold their bolt until the officer looks away (tested in suspectDynamics); this one does not.
    fightOf(w, w.driver).sly = false;
    w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
    // Plan 16 N3: he shows he is about to bolt (a 0.5 to 1.0 s wind-up) before he goes.
    run(w, 1.5);
    expect(w.events.some((e) => e.type === 'tell' && 'who' in e && e.kind === 'bolt')).toBe(true);
    run(w, 1.2);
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
