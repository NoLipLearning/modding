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
import welfareJson from '../../../content/incidents/welfare-check.json';
import { createWorld, type World, type WorldOpts } from '../src/index';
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
  [welfareJson],
);
const hood = cat.levels.neighborhood!;
const welfare = cat.incidents[0]!;

const world = (opts: Partial<WorldOpts> = {}): World =>
  createWorld(hood, welfare, {
    seed: 3,
    driverMode: 'asHappened',
    twists: 'none',
    site: 'alder-court',
    ...opts,
  });
const objective = (w: World, id: string) =>
  w.mission.objectives[welfare.objectives!.findIndex((o) => o.id === id)];

describe('welfare check', () => {
  test('the officer knocks, the door is locked, and the resident is found down and hurt', () => {
    const w = world();
    expect(w.site?.id).toBe('alder-court');
    expect(w.driver.state).toBe('down');
    expect(w.driver.wounded).toBe(true);
    const front = w.level.doors!.findIndex((d) => d.id === 'alder-court:frontDoor');
    expect(w.doors[front]!.locked).toBe(true);
    heard(w, 5);
    expect(
      w.events.some((e) => e.type === 'speak' && e.who === 'officer' && /welfare check/i.test(e.text)),
    ).toBe(true);
    expect(objective(w, 'contact')).toBe('done');
    expect(w.civilians).toEqual([]);
    // The officer walks up to the man on the floor: found.
    w.officer.pos = { x: w.driver.pos.x - 1.2, y: 0, z: w.driver.pos.z };
    run(w, 0.5);
    expect(objective(w, 'resident')).toBe('done');
  });

  test('first aid and an E.M.S. call get him help, and dispatch gives the address and says who is coming', () => {
    const w = world();
    w.officer.pos = { x: w.driver.pos.x - 1.2, y: 0, z: w.driver.pos.z };
    run(w, 0.2, { command: 'ems' });
    expect(objective(w, 'help')).toBe('active');
    run(w, 0.2, { aid: true });
    expect(w.driver.aided).toBe(true);
    expect(objective(w, 'help')).toBe('done');
    heard(w, 0, true);
    const lines = w.events.flatMap((e) => (e.type === 'radio' ? [e.text] : []));
    expect(lines.some((t) => /12 Alder Court/.test(t))).toBe(true);
    expect(lines.some((t) => /Medic 7 is en route/.test(t))).toBe(true);
    expect(lines.some((t) => /\{address\}/.test(t))).toBe(false);
  });

  test('a seeded twist puts his grandson, who works nights, inside', () => {
    const w = world({ twists: ['grandson'] });
    expect(w.civilians.map((c) => [c.id, c.behavior])).toEqual([['grandson', 'calm']]);
    w.officer.pos = { x: w.driver.pos.x - 1.2, y: 0, z: w.driver.pos.z };
    expect(runUntil(w, (x) => x.twistsFired.includes('grandson'), 3)).toBe(true);
    expect(
      runUntil(w, (x) => x.events.some((e) => e.type === 'speak' && e.who === 'civilian'), 200, answering),
    ).toBe(true);
  });

  test('left alone he slowly gets worse', () => {
    const w = world();
    run(w, 20);
    expect(w.driver.hp).toBeLessThan(97);
    expect(w.driver.hp).toBeGreaterThan(90);
  });
});

describe('the first look', () => {
  test('starts on the door, not on the wall beside it', () => {
    const w = world();
    const o = w.officer;
    const def = w.level.doors!.find((d) => d.id === 'alder-court:frontDoor')!;
    const dx = def.hinge.x + def.width / 2 - o.pos.x;
    const dz = def.hinge.z - o.pos.z;
    // Forward is -z at a yaw of 0. The panel fills the middle of the picture.
    const off = Math.abs(Math.atan2(-dx, -dz) - o.yaw);
    expect(Math.min(off, Math.PI * 2 - off)).toBeLessThan(0.05);
  });
});
