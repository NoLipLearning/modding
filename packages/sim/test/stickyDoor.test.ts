import { describe, expect, test } from 'vitest';
import { buildCatalog, type Incident } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import houseCallJson from '../../../content/incidents/barricaded-man.json';
import { addOfficer, createWorld, emptyInput, useHint, stepAll, type World } from '../src/index';
import { WEDGE_S } from '../src/stickyDoors';

/**
 * The barricaded man's side door will not stay open (Eric, Dec 24: "have a partner always optional and
 * let it always be able to play by yourself").
 */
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
  [houseCallJson],
);
const call: Incident = cat.incidents[0]!;
const OUTSIDE = { x: -33.55, y: 0, z: 48.7 };
const INSIDE = { x: -36.6, y: 0, z: 46.6 };

function atTheDoor(partner = false): { w: World; door: number; run(s: number, press?: number): void } {
  const w = createWorld(cat.levels.neighborhood!, call, {
    seed: 5,
    driverMode: 'asHappened',
    twists: 'none',
  });
  if (partner) addOfficer(w);
  w.officers.forEach((o, i) => (o.pos = { ...OUTSIDE, x: OUTSIDE.x + i * 0.6 }));
  const door = w.level.doors!.findIndex((d) => d.id === 'park-lane:sideDoor');
  const run = (s: number, press = -1): void => {
    const end = w.t + s;
    for (let n = 0; w.t < end; n++)
      stepAll(
        w,
        w.officers.map((_, i) => ({ ...emptyInput(w, i), interact: i === press && n === 0 })),
      );
  };
  return { w, door, run };
}
const heard = (w: World, how: string): number =>
  w.events.filter((e) => e.type === 'door' && e.how === how).length;

describe('a door that will not stay open', () => {
  test('it stays open while an officer stands at it, and slams when he walks off', () => {
    const { w, door, run } = atTheDoor();
    run(0.2);
    expect(useHint(w)).toContain("won't stay open");
    run(6, 0);
    expect(w.doors[door]!.open).toBe(true);
    expect(useHint(w)).toContain('Kick a wedge under it');
    w.officer.pos = { ...INSIDE };
    run(1.5);
    expect(w.doors[door]!.open).toBe(false);
    expect(w.doors[door]!.angle).toBeCloseTo(0);
    expect(heard(w, 'slam')).toBe(1);
    // He heard that.
    expect(w.events.some((e) => e.type === 'speak' && e.text === 'Whoa! What the hell!')).toBe(true);
  });

  test('two officers: one holds it for as long as it takes while the other goes in', () => {
    const { w, door, run } = atTheDoor(true);
    run(1, 0);
    w.officers[0]!.pos = { ...INSIDE };
    run(60);
    expect(w.doors[door]!.open).toBe(true);
    expect(heard(w, 'slam')).toBe(0);
    w.officers[1]!.pos = { x: -28, y: 0, z: 50 };
    run(1.5);
    expect(w.doors[door]!.open).toBe(false);
  });

  test('alone: a wedge holds it, creaks, and slips out in the end', () => {
    const { w, door, run } = atTheDoor();
    run(1, 0);
    run(0.2, 0);
    expect(heard(w, 'wedge')).toBe(1);
    w.officer.pos = { ...INSIDE };
    run(WEDGE_S - 2);
    expect(w.doors[door]!.open).toBe(true);
    expect(heard(w, 'creak')).toBeGreaterThan(4);
    run(4);
    expect(w.doors[door]!.open).toBe(false);
    // And it still opens from the inside.
    w.officer.pos = { ...OUTSIDE, z: 47.4 };
    run(1, 0);
    expect(w.doors[door]!.open).toBe(true);
  });

  test('Unit 14 comes and holds it, if he was called', { timeout: 30_000 }, () => {
    const { w, door, run } = atTheDoor();
    run(0.1);
    w.backup = { calledAt: 0, dueAt: 1, spawned: false };
    run(1, 0);
    run(0.2, 0);
    w.officer.pos = { ...INSIDE };
    run(WEDGE_S + 40);
    const him = w.officers.find((o) => o.ai)!;
    expect(him.ai!.phase).toBe('onFoot');
    expect(w.doors[door]!.open).toBe(true);
    expect(heard(w, 'slam')).toBe(0);
  });

  test('once he is in cuffs, or it is kicked in, it is a door like any other', () => {
    const { w, door, run } = atTheDoor();
    run(1, 0);
    w.driver.state = 'cuffed';
    w.officer.pos = { ...INSIDE };
    run(5);
    expect(w.doors[door]!.open).toBe(true);

    const b = atTheDoor();
    b.run(0.2);
    stepAll(b.w, [{ ...emptyInput(b.w, 0), kick: true }]);
    b.w.officer.pos = { ...INSIDE };
    b.run(5);
    expect(b.w.doors[door]!.open).toBe(true);
    expect(heard(b.w, 'slam')).toBe(0);
  });
});
