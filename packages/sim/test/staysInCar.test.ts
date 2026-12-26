import { describe, expect, test } from 'vitest';
import { buildCatalog, type CommandId, type TwistId } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import route9Json from '../../../content/levels/route9.json';
import slumpedJson from '../../../content/incidents/slumped-driver.json';
import { createWorld, emptyInput, pointAt, step, quickLines, visibleCues, type World } from '../src/index';
import { makeWorld, heard, run, runUntil } from './helpers';

const say = (w: World, command: CommandId) => {
  step(w, { ...emptyInput(w), command });
  heard(w, 1.2);
};
const atWindow = (w: World) => {
  const door = pointAt(w, 'driverDoor')!;
  w.officer.pos = { x: door.x - 0.8, y: 0, z: door.z };
};
const twistsFired = (w: World) => w.events.flatMap((e) => (e.type === 'twist' ? [e.id] : []));
const world = (twists: TwistId[], driverMode: 'comply' | 'fight' | 'flee' = 'comply') =>
  makeWorld({ driverMode, twists });

describe('traffic stop: the driver stays seated', () => {
  test('waiting at the window for a minute leaves him in the car; "out" gets him out', () => {
    const w = world([]);
    atWindow(w);
    run(w, 60);
    expect(w.driver.state).toBe('in_car');
    // The picture is told, so his head is kept under the roof.
    expect(w.frames.at(-1)!.driver.inCar).toBe(true);
    expect(w.events.some((e) => e.type === 'exit')).toBe(false);
    say(w, 'out');
    expect(['exiting', 'standing']).toContain(w.driver.state);
    expect(w.frames.at(-1)!.driver.inCar).toBeUndefined();
  });

  test('he turns toward the officer at the window and the quick list leads with a question', () => {
    const w = world([]);
    atWindow(w);
    run(w, 2);
    expect(Math.abs(w.driver.yaw)).toBeGreaterThan(0.2);
    expect(visibleCues(w)).toContain('hands on the wheel');
    expect(quickLines(w)[0]).toMatch(/^ask:/);
    expect(quickLines(w)).toContain('out');
  });

  test('a fight driver who is not told to get out stays put too (as it happened)', () => {
    const w = makeWorld({ driverMode: 'asHappened', twists: 'asHappened' });
    atWindow(w);
    run(w, 60);
    expect(w.driver.state).toBe('in_car');
  });

  test('jumpsOut: he gets out unasked, it is logged and shows as a cue', () => {
    for (const intent of ['fight', 'flee'] as const) {
      const w = world(['jumpsOut'], intent);
      atWindow(w);
      expect(runUntil(w, (x) => x.driver.state !== 'in_car', 15)).toBe(true);
      expect(twistsFired(w)).toContain('jumpsOut');
      expect(w.events.some((e) => e.type === 'exit')).toBe(true);
      expect(visibleCues(w)).toContain('got out without being told');
    }
  });

  test('jumpsOut: he bails when the officer walks away, if that is his moment', () => {
    const w = world(['jumpsOut']);
    w.driver.jumpMode = 2;
    atWindow(w);
    run(w, 10);
    expect(w.driver.state).toBe('in_car');
    w.officer.pos = { x: -2.2, y: 0, z: -12 };
    run(w, 1);
    expect(w.driver.state).not.toBe('in_car');
  });

  test('stall: the first "out" is refused with a line; explaining gets compliance', () => {
    const w = world(['stall']);
    atWindow(w);
    run(w, 20);
    expect(w.driver.state).toBe('in_car');
    say(w, 'out');
    expect(w.driver.state).toBe('in_car');
    expect(twistsFired(w)).toContain('stall');
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(true);
    say(w, 'explain');
    say(w, 'out');
    expect(['exiting', 'standing']).toContain(w.driver.state);
  });

  test('stall: two refusals and the third order works', () => {
    const w = world(['stall']);
    atWindow(w);
    say(w, 'out');
    say(w, 'out');
    expect(w.driver.state).toBe('in_car');
    say(w, 'out');
    expect(['exiting', 'standing']).toContain(w.driver.state);
  });
});

describe('other calls keep the exit timer', () => {
  const cat = buildCatalog(
    [
      route9Json,
      apartmentJson,
      houseJson,
      donutJson,
      motelJson,
      lobbyJson,
      bankJson,
      courthouseJson,
      jailJson,
      cartelJson,
      hoodJson,
    ],
    [slumpedJson],
  );
  test('a call without staysInCar still has a driver who gets out on his own', () => {
    const inc = cat.incidents[0]!;
    expect(inc.roles.driver.staysInCar).toBeUndefined();
    const w = createWorld(cat.levels.neighborhood!, inc, { seed: 5, driverMode: 'comply', twists: 'none' });
    expect(w.driver.exitAt).toBeLessThan(1e8);
  });
});
