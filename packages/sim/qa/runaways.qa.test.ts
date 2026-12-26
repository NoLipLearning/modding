// Runaway drivers with a style (Eric, Dec 25): each one plays its scene on every road it fits, reaches
// the strip on time, and no car is ever inside another ("the rammer looked buggy").
import { levelGeometry } from '@ci/shared';
import { expect, it } from 'vitest';
import {
  createShift,
  emptyInput,
  lawnFor,
  planOf,
  pursuitCars,
  spikePoints,
  startPursuit,
  stateHash,
  stepAll,
  type Style,
  type Vehicle,
  type World,
} from '../src/index';
import { railOf } from '../src/pursuitRail';
import { CAR_HALF } from '../src/vehicle';
import { CATALOG } from '../test/content';

const level = CATALOG.levels.neighborhood!;
const POINTS = spikePoints(level);
const patrol = (seed = 1): World => {
  const w = createShift(level, { seed, incidents: CATALOG.incidents }).patrol;
  w.cars = w.cars.filter((c) => !c.ai);
  w.walkers = [];
  return w;
};
const tick = (w: World) =>
  stepAll(
    w,
    w.officers.map((_o, i) => emptyInput(w, i)),
  );
/** How far one car's body is into another's (m; below 0 is clear). */
function into(a: Vehicle, b: Vehicle): number {
  const ax = (c: Vehicle) => [
    { x: Math.cos(c.yaw), z: -Math.sin(c.yaw), h: CAR_HALF.x },
    { x: Math.sin(c.yaw), z: Math.cos(c.yaw), h: CAR_HALF.z },
  ];
  const [A, B] = [ax(a), ax(b)];
  const reach = (box: typeof A, n: { x: number; z: number }) =>
    box.reduce((s, e) => s + e.h * Math.abs(e.x * n.x + e.z * n.z), 0);
  return Math.min(
    ...[...A, ...B].map(
      (n) => reach(A, n) + reach(B, n) - Math.abs((a.pos.x - b.pos.x) * n.x + (a.pos.z - b.pos.z) * n.z),
    ),
  );
}
const STYLES: Style[] = ['hider', 'rammer', 'polite', 'lawn', 'lot', 'wrong'];

it('every style reaches the strip on time, moves like a car, and no two cars overlap', () => {
  const played: Record<string, number> = {};
  for (const style of STYLES)
    for (const p of POINTS)
      for (const seed of [3, 4]) {
        const w = patrol();
        startPursuit(w, { point: p.id, seed, countdown: 1, style });
        const units = w.pursuit!.units.length;
        if (!planOf(level, p, style, units)) continue;
        played[style] = (played[style] ?? 0) + 1;
        const label = `${style} at ${p.id}, ${units} units`;
        let deepest = -9;
        let leap = 0;
        let near = 99;
        let nearT = 0;
        const was = new Map<string, { x: number; z: number }>();
        while (w.pursuit!.phase !== 'over' && w.t < 90) {
          tick(w);
          const cars = pursuitCars(w).filter((c) => c.rail! > 6);
          for (const c of cars) {
            const b = was.get(c.id);
            if (b) leap = Math.max(leap, Math.hypot(c.pos.x - b.x, c.pos.z - b.z));
            was.set(c.id, { x: c.pos.x, z: c.pos.z });
          }
          const line = w.pursuit!.crash ? cars.filter((c) => c.id !== 'runner') : cars;
          line.forEach((a, i) => line.slice(i + 1).forEach((b) => (deepest = Math.max(deepest, into(a, b)))));
          const r = cars.find((c) => c.id === 'runner');
          const d = r ? Math.hypot(r.pos.x - p.at.x, r.pos.z - p.at.z) : 99;
          if (d < near) [near, nearT] = [d, w.t];
        }
        // The bump is bumper to bumper, with the metal giving a little.
        expect(deepest, `${label}: cars inside each other`).toBeLessThan(style === 'rammer' ? 0.35 : 0);
        expect(leap, `${label}: jumped`).toBeLessThan(1);
        expect(near, label).toBeLessThan(1.5);
        expect(Math.abs(nearT - w.pursuit!.hitAt), label).toBeLessThan(0.6);
        expect(w.pursuit!.outcome, label).toBe('missed');
      }
  for (const s of STYLES) expect(played[s], s).toBeGreaterThanOrEqual(s === 'wrong' ? 8 : 3);
}, 60_000);

it('the rammer hits hard, once, and both cars keep the dents', () => {
  const w = patrol();
  startPursuit(w, { point: 'alder-main', seed: 3, countdown: 1, style: 'rammer' });
  while (w.pursuit!.phase !== 'over' && w.t < 90) tick(w);
  const hits = w.events.flatMap((e) => (e.type === 'rammed' ? [e] : []));
  expect(hits).toHaveLength(1);
  expect(hits[0]!.speed).toBeGreaterThan(8);
  const by = (id: string) => w.cars.find((c) => c.id === id)!.dents!;
  expect(by('chase0')[0]!.z).toBeGreaterThan(2);
  expect(by('runner')[0]!.z).toBeLessThan(-2);
});

it('he only crosses lawns with nothing in the way', () => {
  let n = 0;
  for (const p of POINTS) {
    const l = lawnFor(level, railOf(level, p));
    if (!l) continue;
    n += 1;
    const w = patrol();
    startPursuit(w, { point: p.id, seed: 3, countdown: 1, style: 'lawn' });
    let mud = 0;
    while (w.pursuit!.phase !== 'over' && w.t < 90) {
      tick(w);
      const r = w.cars.find((c) => c.id === 'runner');
      if (!r?.mud) continue;
      mud += 1;
      for (const b of [...levelGeometry(level).solids, ...(level.buildings ?? []).map((x) => x.area)]) {
        const dx = Math.max(b.minX - r.pos.x, 0, r.pos.x - b.maxX);
        const dz = Math.max(b.minZ - r.pos.z, 0, r.pos.z - b.maxZ);
        expect(Math.hypot(dx, dz), `${p.id} at ${r.pos.x.toFixed(1)}, ${r.pos.z.toFixed(1)}`).toBeGreaterThan(
          2,
        );
      }
    }
    expect(mud).toBeGreaterThan(30);
  }
  expect(n).toBeGreaterThanOrEqual(2);
});

it('through a parking lot he is on its ground, and hits nothing that stands there', () => {
  const lots = (level.surfaces ?? []).filter((s) => s.kind === 'concrete' || s.kind === 'gravel');
  let n = 0;
  for (const p of POINTS) {
    if (!lawnFor(level, railOf(level, p), 'lot')) continue;
    n += 1;
    const w = patrol();
    startPursuit(w, { point: p.id, seed: 3, countdown: 1, style: 'lot' });
    let inLot = 0;
    while (w.pursuit!.phase === 'coming' || w.pursuit!.phase === 'chase') {
      tick(w);
      const r = w.cars.find((c) => c.id === 'runner');
      if (!r || r.rail! < 20) continue;
      const wide = lots.filter((s) => Math.min(s.area.maxX - s.area.minX, s.area.maxZ - s.area.minZ) > 6);
      if (
        wide.some(
          ({ area: a }) => r.pos.x > a.minX && r.pos.x < a.maxX && r.pos.z > a.minZ && r.pos.z < a.maxZ,
        )
      )
        inLot += 1;
      for (const b of [...levelGeometry(level).solids, ...(level.buildings ?? []).map((x) => x.area)]) {
        const dx = Math.max(b.minX - r.pos.x, 0, r.pos.x - b.maxX);
        const dz = Math.max(b.minZ - r.pos.z, 0, r.pos.z - b.maxZ);
        expect(Math.hypot(dx, dz), `${p.id} at ${r.pos.x.toFixed(1)}, ${r.pos.z.toFixed(1)}`).toBeGreaterThan(
          1.2,
        );
      }
    }
    expect(inLot).toBeGreaterThan(10);
  }
  expect(n).toBeGreaterThanOrEqual(2);
});

it('on the wrong side, whoever is coming the other way gets out of it in time', () => {
  // (Heading for him in their own lane, all along the stretch.)
  for (const p of POINTS) {
    const w = patrol();
    startPursuit(w, { point: p.id, seed: 3, countdown: 1, style: 'wrong' });
    const plan = planOf(level, p, 'wrong', w.pursuit!.units.length);
    if (!plan) continue;
    const s0 = createShift(level, { seed: 5, incidents: CATALOG.incidents }).patrol;
    w.cars.push(...s0.cars.filter((c) => c.ai));
    let left = 0;
    let deepest = -9;
    while (w.pursuit!.phase === 'coming' || w.pursuit!.phase === 'chase') {
      tick(w);
      const r = w.cars.find((c) => c.id === 'runner');
      if (!r) continue;
      left = Math.max(left, plan.runner.side(r.rail!, false));
      for (const c of w.cars) if (c.rail === undefined) deepest = Math.max(deepest, into(r, c));
    }
    expect(left, p.id).toBeGreaterThan(1.5);
    expect(deepest, p.id).toBeLessThan(0.1);
  }
}, 60_000);

it('both co-op players see the same chase', () => {
  const go = () => {
    const w = patrol(2);
    startPursuit(w, { point: 'fifth-main', seed: 8, countdown: 1, style: 'hider' });
    for (let i = 0; i < 30 * 20; i++) tick(w);
    return stateHash(w);
  };
  expect(go()).toBe(go());
});
