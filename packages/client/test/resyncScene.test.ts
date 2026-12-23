import { describe, expect, it } from 'vitest';
import { createWorld, emptyInput, restore, snapshot, step, type World } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { eventsPast, sameScene } from '../src/net/sameScene';
import { waypointFor } from '../src/hud/waypoint';

/** What the screen keeps when the server's copy replaces ours: everything, if it is still the same call. */
const level = CATALOG.levels['neighborhood']!;
const call = (id: string) => CATALOG.incidents.find((i) => i.id === id)!;
const make = (id = 'grill-incident', seed = 3) =>
  createWorld(level, call(id), { seed, driverMode: 'comply' });
const run = (w: World, seconds: number) => {
  for (let i = 0; i < seconds * 30; i++) step(w, emptyInput(w));
  return w;
};
/** As the client does it (net/coop.ts): the server's world, with our own recording. */
const resync = (w: World) => {
  const fresh = restore(level, w.incident, JSON.parse(JSON.stringify(snapshot(w))));
  fresh.frames = w.frames;
  return fresh;
};

describe('a resync', () => {
  it('is the same scene, so blood, wires, mist and hands stay as they are', () => {
    const w = run(make(), 5);
    expect(sameScene(w, resync(w))).toBe(true);
    expect(sameScene(w, make('grill-incident', 4))).toBe(false);
    expect(sameScene(w, make('traffic-stop', 3))).toBe(false);
    expect(sameScene(null, w)).toBe(false);
  });

  it('into another call that is well under way does not play all of its past at once', () => {
    const w = run(make(), 5);
    expect(eventsPast(w, true)).toBe(w.events.length);
    expect(eventsPast(w, false)).toBe(0);
    expect(eventsPast(run(make(), 0.5), true)).toBe(0);
  });

  it('does not bring the SCENE marker back once you have been there', () => {
    const w = run(make(), 1);
    w.officer.pos = { ...w.driver.pos };
    expect(waypointFor(w)).toBeNull();
    w.officer.pos = { x: w.driver.pos.x + 30, y: 0, z: w.driver.pos.z };
    expect(waypointFor(w)).toBeNull();
    expect(waypointFor(resync(w))).toBeNull();
  });
});
