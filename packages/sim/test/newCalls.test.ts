import { HIDE_S } from '../src/k9Track';
import { describe, expect, test } from 'vitest';
import { buildCatalog, type Incident } from '@ci/shared';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import route9Json from '../../../content/levels/route9.json';
import shopJson from '../../../content/incidents/shoplifter.json';
import crisisJson from '../../../content/incidents/person-in-crisis.json';
import barJson from '../../../content/incidents/bar-fight.json';
import houseCallJson from '../../../content/incidents/barricaded-man.json';
import type { Vec3 } from '@ci/shared';
import { createWorld, type World, type WorldOpts } from '../src/index';
import { answering, runUntil } from './helpers';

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
  [shopJson, crisisJson, barJson, houseCallJson],
);
const hood = cat.levels.neighborhood!;
const call = (id: string): Incident => cat.incidents.find((i) => i.id === id)!;

const world = (id: string, opts: Partial<WorldOpts> = {}): World =>
  createWorld(hood, call(id), { seed: 5, driverMode: 'asHappened', twists: 'none', ...opts });
/** Officer `back` metres from the suspect toward `from`, facing him. */
function facing(w: World, from: Vec3, back: number): void {
  const d = w.driver.pos;
  const l = Math.hypot(from.x - d.x, from.z - d.z) || 1;
  const at = { x: d.x + ((from.x - d.x) / l) * back, y: 0, z: d.z + ((from.z - d.z) / l) * back };
  w.officer.pos = at;
  w.officer.yaw = Math.atan2(-(d.x - at.x), -(d.z - at.z));
}
const still = (w: World) => ({ yaw: w.officer.yaw, pitch: 0 });

/** Where the officer stands to face each suspect: a spot on the way in from the door. */
const APPROACH: Record<string, Vec3> = {
  shoplifter: { x: -20, y: 0, z: -15.6 },
  'person-in-crisis': { x: -28.5, y: 0, z: 20 },
  'bar-fight': { x: -17, y: 0, z: -31 },
  'barricaded-man': { x: -36.4, y: 0, z: 46.6 },
};

describe('four new calls on the neighborhood map', () => {
  test('each plays at its own site with its people', () => {
    expect(world('shoplifter').site?.id).toBe('strip-mall');
    expect(world('person-in-crisis').site?.id).toBe('park');
    expect(world('bar-fight').site?.id).toBe('harbor-bar');
    expect(world('barricaded-man').site?.id).toBe('park-lane');
    expect(world('bar-fight').civilians.map((c) => c.id)).toEqual([
      'otherMan',
      'bartender',
      'patron',
      'patron2',
      'birthdayBoy',
      'fisherman',
      'roadWorker',
    ]);
  });

  test('the daytime calls bring their own sky, but not on a Patrol Shift', () => {
    expect(world('shoplifter').level.env?.moon.intensity).toBeGreaterThan(1.5);
    expect(world('person-in-crisis').level.env?.moon.intensity).toBeGreaterThan(1.5);
    expect(world('shoplifter', { inShift: true }).level.env).toEqual(hood.env);
    expect(world('bar-fight').level.env).toEqual(hood.env);
  });

  test('the barricaded man is behind a locked front door and a locked bedroom door', () => {
    const w = world('barricaded-man');
    for (const id of ['park-lane:frontDoor', 'park-lane:bed2Door']) {
      const i = w.level.doors!.findIndex((d) => d.id === id);
      expect(i).toBeGreaterThanOrEqual(0);
      expect(w.doors[i]!.locked).toBe(true);
    }
    const side = w.level.doors!.findIndex((d) => d.id === 'park-lane:sideDoor');
    expect(w.doors[side]!.locked).toBe(false);
    // Walking up to the porch gets him shouting through the door.
    w.officer.pos = { x: -30.5, y: 0, z: 43.4 };
    expect(runUntil(w, (x) => x.events.some((e) => e.type === 'speak' && e.who === 'driver'), 3)).toBe(true);
  });

  for (const id of Object.keys(APPROACH))
    test(`${id}: every way the call can go runs 40 s without getting stuck`, { timeout: 30_000 }, () => {
      for (const driverMode of ['fight', 'comply', 'flee'] as const) {
        const w = world(id, { driverMode });
        facing(w, APPROACH[id]!, 3.6);
        runUntil(w, () => false, 40, still);
        expect(w.t).toBeGreaterThan(39);
      }
    });

  test('a suspect who runs gets away along a real path', { timeout: 30_000 }, () => {
    for (const id of ['shoplifter', 'bar-fight', 'person-in-crisis']) {
      const w = world(id, { driverMode: 'flee' });
      facing(w, APPROACH[id]!, 2.8);
      expect(
        runUntil(w, (x) => x.driver.state === 'flee', 200, still),
        id,
      ).toBe(true);
      expect(
        // He may get down behind something first, and only run on when nobody comes (k9Track.ts).
        runUntil(w, (x) => x.driver.escaped, 60 + HIDE_S, still),
        id,
      ).toBe(true);
      if (w.driver.hide) expect(w.driver.hide.phase, id).toBe('over');
    }
  });

  test('talking a man in crisis down keeps the knife in his pocket', () => {
    const w = world('person-in-crisis', { driverMode: 'fight' });
    facing(w, APPROACH['person-in-crisis']!, 5);
    let n = 0;
    runUntil(
      w,
      (x) => x.mission.flags.includes('bladeDown') || x.driver.knifeOut,
      // The whole talk: he puts it down at the end of it.
      240,
      (x) => ({ ...answering(x), ...(n++ % 90 === 0 ? { command: 'calm' } : {}) }),
    );
    expect(w.driver.knifeOut).toBe(false);
    expect(w.mission.flags).toContain('bladeDown');
  });

  test('left alone, a man in crisis who means harm pulls a knife', () => {
    const w = world('person-in-crisis', { driverMode: 'fight' });
    facing(w, APPROACH['person-in-crisis']!, 6);
    expect(runUntil(w, (x) => x.driver.knifeOut, 60, still)).toBe(true);
  });
});
