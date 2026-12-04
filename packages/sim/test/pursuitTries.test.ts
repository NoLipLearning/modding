import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import {
  createShift,
  emptyInput,
  LEFT_AFTER,
  LEFT_AFTER_IDLE,
  layStrip,
  pursuitCars,
  restore,
  snapshot,
  spikePoints,
  startPursuit,
  stateHash,
  stepAll,
  TRIES,
  tryNotes,
  type World,
} from '../src/index';

const cat = buildCatalog([route9Json, apartmentJson, houseJson, donutJson, hoodJson], [trafficJson]);
const hood = cat.levels.neighborhood!;
const POINTS = spikePoints(hood);

function patrol(seed = 1): World {
  const w = createShift(hood, { seed, incidents: cat.incidents }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  return w;
}
const tick = (w: World) =>
  stepAll(
    w,
    w.officers.map((_o, i) => emptyInput(w, i)),
  );
const own = (w: World) => w.cars.find((c) => c.police && !c.ai && c.rail === undefined)!;
const radios = (w: World) => w.events.filter((e) => e.type === 'radio').map((e) => e.text);
/** Runs until the pursuit is over (or far too long). */
function toTheEnd(w: World, each?: () => void): void {
  for (let i = 0; i < 30 * 240 && w.pursuit?.phase !== 'over'; i++) {
    each?.();
    tick(w);
  }
}
/** A strip thrown across the road at the spike point, whichever way the road runs. */
function layAt(w: World, id: string): void {
  const p = POINTS.find((x) => x.id === id)!;
  const o = w.officer;
  const a = p.path[0]!;
  const alongX = Math.abs(p.at.z - a.z) < Math.abs(p.at.x - a.x) && Math.abs(p.at.z - a.z) < 1;
  o.strip = true;
  if (alongX) {
    o.pos.x = p.at.x;
    o.pos.z = p.at.z + 4.4;
    o.yaw = 0;
  } else {
    o.pos.x = p.at.x + 4.4;
    o.pos.z = p.at.z;
    o.yaw = Math.PI / 2;
  }
  expect(layStrip(w)).toBe(true);
}

describe('things players will try (K6)', () => {
  for (const point of POINTS.slice(0, 3)) {
    test(`a patrol car parked across the road at ${point.id} is pushed aside and the chase still ends`, () => {
      const w = patrol(3);
      const car = own(w);
      car.pos.x = point.at.x;
      car.pos.z = point.at.z;
      car.yaw += Math.PI / 2;
      car.speed = 0;
      w.officer.pos.x = point.at.x + 30;
      w.officer.pos.z = point.at.z + 30;
      expect(startPursuit(w, { point: point.id, seed: 5 })).toBe(true);
      const at = { x: car.pos.x, z: car.pos.z };
      toTheEnd(w);
      expect(w.pursuit!.phase).toBe('over');
      expect(w.tries).toContain('roadblock');
      expect(Math.hypot(car.pos.x - at.x, car.pos.z - at.z)).toBeGreaterThan(0.5);
      expect(radios(w)).toContain(TRIES.roadblock.radio);
      expect(tryNotes(w)).toContain(TRIES.roadblock.review);
      // Said once, however many cars of the chase bump it.
      expect(radios(w).filter((t) => t === TRIES.roadblock.radio)).toHaveLength(1);
    });

    test(`an officer standing in the road at ${point.id} is knocked aside, alive, and the chase still ends`, () => {
      const w = patrol(4);
      expect(startPursuit(w, { point: point.id, seed: 6 })).toBe(true);
      const o = w.officer;
      const hp = o.hp;
      // They keep walking back into the middle of the road, as stubborn as a player.
      toTheEnd(w, () => {
        if (w.pursuit!.phase === 'chase' && !w.tries?.includes('inRoad')) {
          o.pos.x = point.at.x;
          o.pos.z = point.at.z;
        }
      });
      expect(w.pursuit!.phase).toBe('over');
      expect(w.tries).toContain('inRoad');
      expect(o.alive).toBe(true);
      expect(o.hp).toBe(hp);
      // Never left inside a chase car.
      for (const c of pursuitCars(w))
        expect(Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z)).toBeGreaterThan(0.9);
      expect(tryNotes(w)).toContain(TRIES.inRoad.review);
    });
  }

  test('driving over your own strip is noted, and the car is fixed in the end', () => {
    const w = patrol(2);
    const car = own(w);
    car.flats = 1;
    tick(w);
    expect(w.tries).toEqual(['ownStrip']);
    for (let i = 0; i < 30 * 50; i++) tick(w);
    expect(car.flats).toBeUndefined();
    expect(w.tries).toEqual(['ownStrip']);
  });

  test('a strip left in the road after the chase gets the bus line a minute later; picked up, it does not', () => {
    const point = POINTS[0]!;
    for (const leave of [true, false]) {
      const w = patrol(7);
      expect(startPursuit(w, { point: point.id, seed: 9 })).toBe(true);
      layAt(w, point.id);
      toTheEnd(w);
      expect(w.pursuit!.outcome).toBe('spiked');
      if (leave) {
        w.officer.pos.x += 60;
      } else w.strips = [];
      for (let i = 0; i < 30 * (LEFT_AFTER + 2); i++) tick(w);
      expect(!!w.tries?.includes('leftStrip')).toBe(leave);
      expect(radios(w).includes(TRIES.leftStrip.radio!)).toBe(leave);
    }
  });

  test('standing by your strip is not leaving it, and with no chase it takes two minutes', () => {
    const w = patrol(8);
    layAt(w, POINTS[0]!.id);
    for (let i = 0; i < 30 * (LEFT_AFTER_IDLE + 2); i++) tick(w);
    expect(w.tries ?? []).not.toContain('leftStrip');
    w.officer.pos.x += 60;
    tick(w);
    expect(w.tries).toContain('leftStrip');
  });

  test('a saved and restored world agrees about what was tried', () => {
    const point = POINTS[1]!;
    const w = patrol(3);
    const car = own(w);
    car.pos.x = point.at.x;
    car.pos.z = point.at.z;
    startPursuit(w, { point: point.id, seed: 5 });
    for (let i = 0; i < 30 * 40; i++) tick(w);
    const copy = restore(hood, w.incident, snapshot(w));
    toTheEnd(w);
    toTheEnd(copy);
    expect(copy.tries).toEqual(w.tries);
    expect(stateHash(copy)).toBe(stateHash(w));
  });
});
