import { describe, expect, test } from 'vitest';
import { addOfficer, canTakedown, createWorld, emptyInput, stepAll, type World } from '../src/index';
import { requestBackup } from '../src/backup';
import { CATALOG } from './content';

/** One officer at the front door, one at the back (Eric, Dec 25). */
const FRONT = { x: -30, y: 0, z: 43.4 };
const BACK = { x: -33.5, y: 0, z: 50 };
function house(): World {
  const inc = CATALOG.incidents.find((i) => i.id === 'barricaded-man')!;
  return createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'flee', twists: 'none' });
}
function run(w: World, secs: number, until: (w: World) => boolean = () => false): boolean {
  for (let i = 0; i < secs * 30; i++) {
    stepAll(
      w,
      w.officers.map((_o, oi) => emptyInput(w, oi)),
    );
    if (until(w)) return true;
  }
  return false;
}
/** He makes a run for it out of the side door. */
function bolt(w: World): void {
  w.driver.fledOnce = true;
  w.driver.state = 'flee';
  w.driver.t = 0;
  w.driver.pose = [...w.driver.pose];
}
const met = (w: World) => !!w.driver.metOne;

describe('the front door and the back door', () => {
  test('he runs out of the side door into the officer waiting there, and goes down', () => {
    const w = house();
    addOfficer(w, 'Partner');
    w.officers[0]!.pos = { ...FRONT };
    w.officers[1]!.pos = { ...BACK };
    run(w, 0.5);
    bolt(w);
    expect(run(w, 15, met)).toBe(true);
    run(w, 1);
    expect(w.driver.state).toBe('prone');
    expect(w.driver.ragdolled).toBe(true);
    expect(w.driver.escaped).toBe(false);
  });

  test('he takes whichever door you are not at', () => {
    for (const [at, z] of [
      [FRONT, 48],
      [BACK, 43.4],
    ] as const) {
      const w = house();
      w.officers[0]!.pos = { ...at };
      run(w, 0.5);
      bolt(w);
      // The side door faces z 48, the front door x -31.5.
      const out = (x: World) => x.driver.pos.z > 48.2 || x.driver.pos.x > -31.3;
      expect(run(w, 12, out)).toBe(true);
      expect(Math.abs(w.driver.pos.z - z)).toBeLessThan(1);
    }
  });

  test('nobody at the back: he gets out and away, as before', () => {
    const w = house();
    w.officers[0]!.pos = { ...FRONT };
    run(w, 0.5);
    bolt(w);
    expect(run(w, 12, met)).toBe(false);
    expect(w.driver.state).toBe('flee');
  });

  test('alone: Unit 14 takes the side door while you are at the front', () => {
    const w = house();
    w.officers[0]!.pos = { ...FRONT };
    requestBackup(w, 4);
    run(w, 45);
    const u = w.officers.find((o) => o.ai)!;
    expect(Math.hypot(u.pos.x - BACK.x, u.pos.z - BACK.z)).toBeLessThan(2.5);
    bolt(w);
    expect(run(w, 15, met)).toBe(true);
    // And he is not left lying there: Unit 14 cuffs him.
    expect(run(w, 25, (x) => x.driver.state === 'cuffed')).toBe(true);
  });

  test('nobody is tackled through a shut door, and Unit 14 opens one to get to him', () => {
    const w = house();
    w.officers[0]!.pos = { ...FRONT };
    requestBackup(w, 4);
    run(w, 45);
    const side = w.level.doors!.findIndex((d) => d.id === 'park-lane:sideDoor');
    const u = w.officers.find((o) => o.ai)!;
    u.pos = { x: -33.5, y: 0, z: 48.6 };
    w.driver.pos = { x: -33.5, y: 0, z: 47.2 };
    w.driver.state = 'standing';
    expect(w.doors[side]!.open).toBe(false);
    w.officer = u;
    expect(canTakedown(w)).toBe(false);
    w.doors[side]!.open = true;
    expect(canTakedown(w)).toBe(true);
    w.doors[side]!.open = false;
    w.driver.state = 'prone';
    w.driver.t = 0;
    expect(run(w, 20, (x) => x.driver.state === 'cuffed')).toBe(true);
  });

  test('the officer he is running from does not count', () => {
    const w = house();
    w.officers[0]!.pos = { ...w.driver.pos, x: w.driver.pos.x - 1.5 };
    run(w, 0.2);
    bolt(w);
    expect(run(w, 3, met)).toBe(false);
  });
});
