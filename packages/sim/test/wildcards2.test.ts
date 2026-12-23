import { describe, expect, test } from 'vitest';
import { step, emptyInput, type World } from '../src/index';
import { setWildcard, WILD } from '../src/driver/wildcards';
import { damageDriver } from '../src/combat';
import { aimAtDriver, makeWorld, run, runUntil } from './helpers';
import { createWorld } from '../src/index';
import { CATALOG } from './content';

/** Plan 13 step 12: wildcards v2 are telegraphed and can be countered. */

function out(seed = 3, mode: 'fight' | 'flee' | 'comply' = 'fight'): World {
  const w = makeWorld({ driverMode: mode, seed });
  w.officer.hp = 10_000;
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  w.driver.beatAt = 1e9;
  return w;
}
const phase = (w: World, p: string) => w.events.find((e) => e.type === 'wildcard' && e.phase === p);
const backTo = (w: World) => ({ ...aimAtDriver(w), yaw: aimAtDriver(w).yaw + Math.PI });

describe('wildcards v2 (plan 13 step 12)', () => {
  test('plays dead: drops with no blood, gets up reaching once your back is turned', () => {
    const w = out(3, 'comply');
    setWildcard(w, 'playsDead');
    w.officer.pos = { x: w.driver.pos.x, y: 0, z: w.driver.pos.z + 4 };
    damageDriver(w, 'torso');
    expect(w.driver.state).toBe('down');
    const down = [...w.events].reverse().find((e) => e.type === 'down');
    expect(down && down.type === 'down' && down.dead).toBe(false);
    // Watched, he stays down for good.
    run(w, 6, aimAtDriver(w));
    expect(w.driver.state).toBe('down');
    expect(w.driver.bleed).toBe(0);
    // Turn your back: after the 1.5 s he gets up reaching.
    run(w, WILD.away + 0.5, backTo(w));
    expect(phase(w, 'fire')).toBeTruthy();
    expect(w.driver.state).toBe('reaching');
  });

  test('plays dead: cuffing him while he fakes it counters it', () => {
    const w = out(3, 'comply');
    setWildcard(w, 'playsDead');
    damageDriver(w, 'torso');
    w.officer.pos = { x: w.driver.pos.x, y: 0, z: w.driver.pos.z + 1.2 };
    for (let i = 0; i < 30 * 3; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), interact: true });
    expect(w.driver.state).toBe('cuffed');
    expect(phase(w, 'countered')).toBeTruthy();
    expect(phase(w, 'fire')).toBeFalsy();
  });

  test('runs for a weapon: two looks first, then a bolt; standing on it counters it', () => {
    const bolted = out(5, 'fight');
    setWildcard(bolted, 'runsForWeapon');
    bolted.officer.pos = { x: bolted.driver.pos.x, y: 0, z: bolted.driver.pos.z + 5 };
    run(bolted, 0.2, aimAtDriver(bolted));
    const tell = phase(bolted, 'tell');
    expect(tell).toBeTruthy();
    run(bolted, WILD.tell + 0.2, aimAtDriver(bolted));
    const f = phase(bolted, 'fire');
    expect(f).toBeTruthy();
    expect(f!.t - tell!.t).toBeGreaterThanOrEqual(WILD.tell);

    const guarded = out(5, 'fight');
    setWildcard(guarded, 'runsForWeapon');
    guarded.officer.pos = { x: guarded.driver.pos.x, y: 0, z: guarded.driver.pos.z + 5 };
    run(guarded, 0.2, aimAtDriver(guarded));
    const at = guarded.wildcard!.at!;
    guarded.officer.pos = { x: at.x, y: 0, z: at.z + 0.5 };
    run(guarded, 0.2);
    expect(phase(guarded, 'countered')).toBeTruthy();
    expect(phase(guarded, 'fire')).toBeFalsy();
  });

  test('friend: creeps in behind; an order while looking at him sends him back', () => {
    // One of the calls where it can happen. He waits while people talk, so play it with no conversation.
    const call = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
    const quiet = { ...call, scenes: undefined };
    const w = createWorld(CATALOG.levels.neighborhood!, quiet, { seed: 3, driverMode: 'fight' });
    w.officer.hp = 10_000;
    w.driver.exitAt = 0;
    w.driver.beatAt = 1e9;
    expect(w.civilians.length).toBeGreaterThan(0);
    w.officer.seated = false;
    setWildcard(w, 'friend');
    w.officer.pos = { x: w.driver.pos.x, y: 0, z: w.driver.pos.z + 3 };
    run(w, 0.2, aimAtDriver(w));
    expect(phase(w, 'tell')).toBeTruthy();
    const c = w.civilians.find((x) => x.id === w.wildcard!.civ)!;
    const d0 = Math.hypot(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z);
    run(w, 2, aimAtDriver(w));
    const d1 = Math.hypot(c.pos.x - w.officer.pos.x, c.pos.z - w.officer.pos.z);
    expect(d1).toBeLessThan(d0);
    const o = w.officer;
    const yaw = Math.atan2(-(c.pos.x - o.pos.x), -(c.pos.z - o.pos.z));
    step(w, { ...emptyInput(w), yaw, command: 'getBack' });
    expect(phase(w, 'countered')).toBeTruthy();
  });

  test('friend: never the clerk who has a part of her own in the call', () => {
    const gas = CATALOG.incidents.find((i) => i.id === 'gas-station-armed')!;
    const w = createWorld(CATALOG.levels.neighborhood!, gas, { seed: 3, driverMode: 'fight' });
    setWildcard(w, 'friend');
    expect(w.wildcard!.civ).toBeUndefined();
  });
});
