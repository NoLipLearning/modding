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
  createShift,
  emptyInput,
  pursuitCars,
  spikePoints,
  startPursuit,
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
const patrol = (seed: number): World => createShift(hood, { seed, incidents: cat.incidents }).patrol;
const tick = (w: World) => stepAll(w, [emptyInput(w, 0)]);

describe('ordinary traffic and the chase', () => {
  type Box = { pos: { x: number; z: number }; yaw: number };
  const corners = (c: Box) =>
    [
      [0.95, 2.4],
      [-0.95, 2.4],
      [-0.95, -2.4],
      [0.95, -2.4],
    ].map(([lx, lz]) => ({
      x: c.pos.x + lx! * Math.cos(c.yaw) + lz! * Math.sin(c.yaw),
      z: c.pos.z - lx! * Math.sin(c.yaw) + lz! * Math.cos(c.yaw),
    }));
  function overlap(a: Box, b: Box): boolean {
    const A = corners(a);
    const B = corners(b);
    for (const c of [a, b])
      for (const ax of [
        { x: Math.cos(c.yaw), z: -Math.sin(c.yaw) },
        { x: Math.sin(c.yaw), z: Math.cos(c.yaw) },
      ]) {
        const pa = A.map((p) => p.x * ax.x + p.z * ax.z);
        const pb = B.map((p) => p.x * ax.x + p.z * ax.z);
        if (Math.max(...pa) <= Math.min(...pb) || Math.max(...pb) <= Math.min(...pa)) return false;
      }
    return true;
  }

  test('24 chases through a busy town: no chase car is ever inside another car, and traffic moves on after', () => {
    let hits = 0;
    let yielded = 0;
    for (let seed = 1; seed <= 4; seed++)
      for (const p of POINTS) {
        const w = patrol(seed);
        for (let i = 0; i < 30 * (seed * 3); i++) tick(w);
        startPursuit(w, { point: p.id, seed: seed * 31, countdown: 1 });
        for (let i = 0; i < 30 * 150 && w.pursuit!.phase !== 'over'; i++) {
          tick(w);
          if (w.cars.some((c) => c.ai?.mode === 'yield')) yielded++;
          for (const r of pursuitCars(w)) {
            if (r.speed < 1) continue;
            for (const c of w.cars) if (c.rail === undefined && overlap(r, c)) hits++;
          }
        }
        for (let i = 0; i < 30 * 3; i++) tick(w);
        expect(w.cars.some((c) => c.ai?.mode === 'yield')).toBe(false);
      }
    expect(hits).toBe(0);
    expect(yielded).toBeGreaterThan(0);
  }, 120_000);
});
