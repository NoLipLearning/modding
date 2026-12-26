import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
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
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import {
  addOfficer,
  carPoint,
  createShift,
  emptyInput,
  freshGun,
  fromWire,
  gunsIn,
  nextTrunkGun,
  stateHash,
  step,
  stepAll,
  toWire,
  TRUNK,
  useHint,
  type PlayerInput,
  type World,
} from '../src/index';
import { makeWorld, run, runUntil } from './helpers';

// Trunk and long guns plan, step L2: carry rules.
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
  [trafficJson],
);
const hood = cat.levels.neighborhood!;

/** The patrol map with the unit car parked and the officer at its trunk. */
function atTrunk(n = 1): World {
  const w = createShift(hood, { seed: 1, incidents: cat.incidents }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  for (let i = 1; i < n; i++) addOfficer(w);
  const car = w.cars[0]!;
  w.officers.forEach((o, i) => (o.pos = carPoint(car, { x: TRUNK.x + (i - (n - 1) / 2) * 0.7, z: TRUNK.z })));
  return w;
}
function tick(w: World, inputs: Partial<PlayerInput>[] = []): void {
  stepAll(
    w,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(inputs[i] ?? {}) })),
  );
}

describe('long guns in the trunk', () => {
  test('a patrol car carries one of each, loaded, with spare ammunition', () => {
    const w = atTrunk();
    const guns = gunsIn(w.cars[0]!, w.equipment);
    expect(guns.map((g) => g.id)).toEqual(['beanbag', 'shotgun', 'rifle']);
    expect(freshGun('shotgun', w.equipment)).toEqual({ id: 'shotgun', mag: 6, spare: 18 });
    expect(freshGun('beanbag', w.equipment)).toEqual({ id: 'beanbag', mag: 5, spare: 10 });
    expect(freshGun('rifle', w.equipment)).toEqual({ id: 'rifle', mag: 20, spare: 60 });
  });

  test('take one at the trunk, it is in your hands; put it back and it is in the car again', () => {
    const w = atTrunk();
    tick(w, [{ trunkGun: 'shotgun' }]);
    const o = w.officer;
    expect(o.longGun?.id).toBe('shotgun');
    expect(o.weapon).toBe(4);
    expect(gunsIn(w.cars[0]!, w.equipment).map((g) => g.id)).toEqual(['beanbag', 'rifle']);
    expect(w.events.some((e) => e.type === 'longGun' && e.how === 'taken')).toBe(true);
    // Swap for the rifle: the shotgun goes back first.
    tick(w, [{ trunkGun: 'rifle' }]);
    expect(o.longGun?.id).toBe('rifle');
    expect(gunsIn(w.cars[0]!, w.equipment).map((g) => g.id)).toEqual(['beanbag', 'shotgun']);
    tick(w, [{ trunkGun: 'return' }]);
    expect(o.longGun).toBeUndefined();
    expect(o.weapon).toBe(0);
    expect(gunsIn(w.cars[0]!, w.equipment)).toHaveLength(3);
  });

  test('away from the trunk nothing happens, and weapon 4 needs a long gun', () => {
    const w = atTrunk();
    w.officer.pos.x += 6;
    tick(w, [{ trunkGun: 'rifle', weapon: 4 }]);
    expect(w.officer.longGun).toBeUndefined();
    expect(w.officer.weapon).not.toBe(4);
  });

  test('two co-op players cannot take the same gun', () => {
    const w = atTrunk(2);
    tick(w, [{ trunkGun: 'rifle' }, { trunkGun: 'rifle' }]);
    expect(w.officers.filter((o) => o.longGun?.id === 'rifle')).toHaveLength(1);
    expect(gunsIn(w.cars[0]!, w.equipment).map((g) => g.id)).toEqual(['beanbag', 'shotgun']);
  });

  test('slinging is switching to anything else; drawing it again is weapon 4', () => {
    const w = atTrunk();
    tick(w, [{ trunkGun: 'beanbag' }]);
    tick(w, [{ weapon: 1 }]);
    expect(w.officer.weapon).toBe(1);
    expect(w.officer.longGun?.id).toBe('beanbag');
    tick(w, [{ weapon: 4 }]);
    expect(w.officer.weapon).toBe(4);
  });

  test('the same inputs give the same hash (co-op stays in step)', () => {
    const a = atTrunk(2);
    const b = atTrunk(2);
    for (const w of [a, b]) {
      tick(w, [{ trunkGun: 'shotgun' }, { trunkGun: 'rifle' }]);
      tick(w, [{ weapon: 1 }]);
    }
    expect(stateHash(a)).toBe(stateHash(b));
    tick(b, [{ trunkGun: 'return' }]);
    expect(stateHash(a)).not.toBe(stateHash(b));
  });

  test('the key at the trunk takes the first gun you may, swaps along, then puts it back', () => {
    const all = ['beanbag', 'shotgun', 'rifle'] as const;
    const upToShotgun = (id: string) => id !== 'rifle';
    expect(nextTrunkGun(undefined, all, upToShotgun)).toBe('beanbag');
    expect(nextTrunkGun('beanbag', all, upToShotgun)).toBe('shotgun');
    expect(nextTrunkGun('shotgun', all, upToShotgun)).toBe('return');
    expect(nextTrunkGun(undefined, ['rifle'], upToShotgun)).toBeNull();
    expect(nextTrunkGun(undefined, all, () => false)).toBeNull();
  });

  test('the trunk key goes over the wire', () => {
    const w = atTrunk();
    expect(fromWire(toWire({ ...emptyInput(w), trunkGun: 'rifle' })).trunkGun).toBe('rifle');
    expect(fromWire(toWire({ ...emptyInput(w), trunkGun: 'return' })).trunkGun).toBe('return');
  });
});

describe('two hands', () => {
  function proneWithGun(): World {
    const w = makeWorld({ driverMode: 'comply', temper: 'calm' });
    w.officer.pos = { x: -2.6, y: 0, z: 2.5 };
    w.driver.exitAt = 0;
    expect(runUntil(w, (x) => x.driver.state === 'standing', 5)).toBe(true);
    w.driver.beatAt = 999;
    w.driver.state = 'prone';
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    w.officer.longGun = freshGun('shotgun', w.equipment);
    w.officer.weapon = 4;
    return w;
  }

  test('with a long gun in hand, cuffing is refused with a plain reason', () => {
    const w = proneWithGun();
    expect(useHint(w)).toMatch(/Sling the shotgun first/);
    run(w, 2.5, { interact: true });
    expect(w.driver.state).toBe('prone');
    expect(w.officer.refused?.why).toMatch(/Sling the shotgun/);
    // The cuff order from the wheel is refused the same way.
    step(w, { ...emptyInput(w), command: 'cuff' });
    run(w, 2.5);
    expect(w.driver.state).toBe('prone');
  });

  test('slung, cuffing works', () => {
    const w = proneWithGun();
    step(w, { ...emptyInput(w), weapon: 0 });
    run(w, 2.5, { interact: true });
    expect(w.driver.state).toBe('cuffed');
  });
});
