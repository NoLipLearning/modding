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
  CRASH_CLEAR,
  crashTargets,
  createShift,
  emptyInput,
  IMPACT_SPEED,
  pursuitCars,
  restore,
  snapshot,
  spikePoints,
  startPursuit,
  stateHash,
  stepAll,
  type World,
} from '../src/index';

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
const POINTS = spikePoints(hood);
const TARGETS = crashTargets(hood);
/** Buildings and houses: what a car must never be inside. */
const WALLS = [
  ...hood.solids.filter((s) => s.maxX - s.minX >= 6 && s.maxZ - s.minZ >= 6),
  ...(hood.buildings ?? []).map((b) => b.area),
];

function chase(point: (typeof POINTS)[number], seed: number, strip: boolean): World {
  const w = createShift(hood, { seed, incidents: cat.incidents }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  w.officer.pos = { x: 300, y: 0, z: 300 };
  startPursuit(w, { point: point.id, seed, countdown: 1 });
  // A strip across the road at the point, whichever way the road runs.
  if (strip)
    w.strips = [
      {
        a: { x: point.at.x - 4, z: point.at.z - 4 },
        b: { x: point.at.x + 4, z: point.at.z + 4 },
        by: 0,
        t: 0,
      },
    ];
  return w;
}
const tick = (w: World) => stepAll(w, [emptyInput(w, 0)]);
const crashOf = (w: World) => {
  const e = w.events.find((x) => x.type === 'crash');
  return e?.type === 'crash' ? e : undefined;
};

describe('the crash', () => {
  test('every target is a real front: a point on a wall with the way in', () => {
    expect(TARGETS.length).toBeGreaterThanOrEqual(18);
    expect(new Set(TARGETS.map((t) => t.id)).size).toBe(TARGETS.length);
    for (const t of TARGETS) expect(Math.hypot(t.into.x, t.into.z)).toBeCloseTo(1);
  });

  test('300 seeded chases: the runner always ends up in a building, never short and never through a wall', () => {
    const hit = new Set<string>();
    let runs = 0;
    for (let seed = 1; seed <= 25; seed++)
      for (const p of POINTS)
        for (const strip of [true, false]) {
          const w = chase(p, seed * 7 + (strip ? 0 : 3), strip);
          let inside = 0;
          for (let i = 0; i < 30 * 200 && w.pursuit!.phase !== 'over'; i++) {
            tick(w);
            const r = pursuitCars(w)[0];
            if (!r || w.pursuit!.crashed) continue;
            const target = TARGETS.find((t) => t.id === w.pursuit!.crash?.target);
            // Its middle is never inside a building on the way (its nose goes into the one it hits).
            const nearEnd = target && Math.hypot(r.pos.x - target.at.x, r.pos.z - target.at.z) < 3;
            if (
              !nearEnd &&
              WALLS.some((b) => r.pos.x > b.minX && r.pos.x < b.maxX && r.pos.z > b.minZ && r.pos.z < b.maxZ)
            )
              inside++;
          }
          runs++;
          const c = crashOf(w)!;
          expect(c, `${p.id} seed ${seed} strip ${strip}`).toBeDefined();
          const target = TARGETS.find((t) => t.id === c.target)!;
          const r = pursuitCars(w)[0]!;
          // The nose is at the front it was aimed at, give or take the depth it went in.
          const nose = { x: r.pos.x + Math.sin(r.yaw) * 2.4, z: r.pos.z + Math.cos(r.yaw) * 2.4 };
          expect(Math.hypot(nose.x - target.at.x, nose.z - target.at.z)).toBeLessThan(1.6);
          expect(c.speed).toBeGreaterThanOrEqual(IMPACT_SPEED - 0.01);
          expect(inside).toBe(0);
          expect(w.pursuit!.outcome).toBe(strip ? 'spiked' : 'missed');
          // The cars behind stopped on the road, not in the building with it.
          for (const k of pursuitCars(w).slice(1))
            expect(Math.hypot(k.pos.x - r.pos.x, k.pos.z - r.pos.z)).toBeGreaterThan(5);
          hit.add(c.target);
        }
    expect(runs).toBe(300);
    expect([...TARGETS.map((t) => t.id)].filter((id) => !hit.has(id))).toEqual([]);
  }, 240_000);

  test('it never lands on an officer standing in front of a building: it picks another one', () => {
    let swerved = 0;
    for (let seed = 1; seed <= 20; seed++)
      for (const p of POINTS) {
        const free = chase(p, seed, true);
        for (let i = 0; i < 30 * 120 && free.pursuit!.phase !== 'over'; i++) tick(free);
        const first = TARGETS.find((t) => t.id === crashOf(free)!.target)!;
        // The same chase with somebody standing right where it would have gone in.
        const w = chase(p, seed, true);
        w.officer.pos = { x: first.at.x - first.into.x * 2.5, y: 0, z: first.at.z - first.into.z * 2.5 };
        const at = { ...w.officer.pos };
        let nearest = Infinity;
        for (let i = 0; i < 30 * 200 && w.pursuit!.phase !== 'over'; i++) {
          tick(w);
          const r = pursuitCars(w)[0];
          if (!r) continue;
          // Distance from the car's footprint to the officer.
          const dx = at.x - r.pos.x;
          const dz = at.z - r.pos.z;
          const side = Math.max(0, Math.abs(dx * Math.cos(r.yaw) - dz * Math.sin(r.yaw)) - 0.95);
          const along = Math.max(0, Math.abs(dx * Math.sin(r.yaw) + dz * Math.cos(r.yaw)) - 2.4);
          nearest = Math.min(nearest, Math.hypot(side, along));
        }
        expect(Math.hypot(w.officer.pos.x - at.x, w.officer.pos.z - at.z)).toBeLessThan(0.01);
        expect(nearest, `${p.id} seed ${seed}`).toBeGreaterThan(CRASH_CLEAR - 0.95 - 0.5);
        const c = crashOf(w);
        if (c) {
          expect(c.target).not.toBe(first.id);
          swerved++;
        }
      }
    // Nearly always there is another building in reach.
    expect(swerved).toBeGreaterThan(100);
  }, 240_000);

  test('the smashed front is part of the world: a snapshot and both co-op players agree on it', () => {
    const a = chase(POINTS[1]!, 5, true);
    const b = chase(POINTS[1]!, 5, true);
    for (let i = 0; i < 30 * 12; i++) tick(a);
    const mid = restore(hood, a.incident, snapshot(a));
    for (let i = 0; i < 30 * 60; i++) {
      tick(a);
      tick(mid);
    }
    for (let i = 0; i < 30 * 72; i++) tick(b);
    expect(a.crashes).toHaveLength(1);
    expect(mid.crashes).toEqual(a.crashes);
    expect(b.crashes).toEqual(a.crashes);
    expect(stateHash(mid)).toBe(stateHash(a));
    expect(stateHash(b)).toBe(stateHash(a));
    // Unit 14 says what he hit.
    const said = a.events
      .filter((e) => e.type === 'radio' && e.from === 'UNIT 14')
      .map((e) => 'text' in e && e.text);
    const target = TARGETS.find((t) => t.id === a.crashes![0]!.target)!;
    expect(said.some((s) => s === (target.line ?? s) && typeof s === 'string')).toBe(true);
  });
});
