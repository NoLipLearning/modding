import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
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
import slumpedJson from '../../../content/incidents/slumped-driver.json';
import { createWorld, pointAt, type DriverMode, type World } from '../src/index';
import { answering, heard, run, runUntil } from './helpers';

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
const hood = cat.levels.neighborhood!;
const slumped = cat.incidents[0]!;

const world = (driverMode: DriverMode): World =>
  createWorld(hood, slumped, { seed: 5, driverMode, twists: 'none' });
const toDoor = (w: World) => {
  w.officer.pos = { ...pointAt(w, 'driverDoor')!, x: pointAt(w, 'driverDoor')!.x + 0.6 };
};

describe('slumped driver', () => {
  test('the variant follows the seed: overdose, drunk or startled', () => {
    expect(world('flee').driver.slump).toBe('overdose');
    expect(world('comply').driver.slump).toBe('drunk');
    expect(world('fight').driver.slump).toBe('startled');
    expect(world('comply').site?.id).toBe('birch-ave');
  });

  test('the seed picks which of the roadside spots the car is parked at', () => {
    const sites = new Set<string>();
    for (let seed = 1; seed <= 12; seed++)
      sites.add(createWorld(hood, slumped, { seed, driverMode: 'comply', twists: 'none' }).site!.id);
    expect([...sites].sort()).toEqual([
      'birch-ave',
      'elm-harbor',
      'elm-motel',
      'main-st-north',
      'main-st-south',
      'pine-court',
    ]);
  });

  test('an overdose does not wake; first aid and an E.M.S. call get him help', () => {
    const w = world('flee');
    toDoor(w);
    run(w, 10);
    expect(w.driver.state).toBe('in_car');
    run(w, 0.2, { command: 'ems' });
    run(w, 0.2, { aid: true });
    expect(w.driver.aided).toBe(true);
    const outcome = w.mission.objectives[slumped.objectives!.findIndex((o) => o.id === 'outcome')];
    expect(outcome).toBe('done');
    heard(w, 0, true);
    expect(w.events.some((e) => e.type === 'radio' && /Medic 7 is en route/.test(e.text))).toBe(true);
  });

  test('a drunk driver wakes at the door, gets out and can be arrested', () => {
    const w = world('comply');
    run(w, 5);
    expect(w.driver.state).toBe('in_car');
    toDoor(w);
    expect(runUntil(w, (x) => x.driver.state === 'standing', 200, answering)).toBe(true);
    expect(w.driver.slump).toBeNull();
  });

  test('a startled driver wakes and reaches for a phone, not a weapon', () => {
    const w = world('fight');
    toDoor(w);
    expect(runUntil(w, (x) => x.driver.phoneOut, 300, answering)).toBe(true);
    expect(w.driver.gunOut || w.driver.knifeOut).toBe(false);
  });
});
