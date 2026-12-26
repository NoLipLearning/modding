import { describe, expect, test } from 'vitest';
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
import { buildCatalog } from '@ci/shared';

const hood = buildCatalog(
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
  [],
).levels.neighborhood!;

/**
 * Cars drive on the RIGHT (US). In this game a car's right-hand side is (-cos yaw, sin yaw), so a car
 * heading (dx, dz) has its right at (-dz, dx). The car must sit on its own right of the road's
 * centre line, so the centre line is on its left. (Playtest Dec 13: traffic drove on the wrong side.)
 */
describe('ambient traffic keeps right', () => {
  test('every route leg on a straight road sits right of the centre line', () => {
    const roads = (hood.surfaces ?? []).filter((s) => s.kind === 'road');
    let checked = 0;
    const wrong: string[] = [];
    for (const route of hood.routes ?? []) {
      const pts = route.points;
      pts.forEach((a, i) => {
        const b = pts[(i + 1) % pts.length]!;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const len = Math.hypot(dx, dz);
        if (len < 10) return;
        const mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
        const alongX = Math.abs(dx) > Math.abs(dz);
        for (const r of roads) {
          const { minX, maxX, minZ, maxZ } = r.area;
          if (mid.x < minX || mid.x > maxX || mid.z < minZ || mid.z > maxZ) continue;
          // Only a road that runs the same way as the leg (not a cross street).
          if (alongX !== maxX - minX > maxZ - minZ) continue;
          const centre = alongX ? (minZ + maxZ) / 2 : (minX + maxX) / 2;
          const off = (alongX ? mid.z : mid.x) - centre;
          if (Math.abs(off) < 1) continue;
          checked++;
          const right = { x: -dz / len, z: dx / len };
          const toCar = alongX ? { x: 0, z: off } : { x: off, z: 0 };
          if (toCar.x * right.x + toCar.z * right.z <= 0) wrong.push(`${route.id} leg ${i}`);
        }
      });
    }
    expect(checked).toBeGreaterThanOrEqual(8);
    expect(wrong).toEqual([]);
  });
});

test('curbside cars face the right way and the Cedar crossing stays clear', () => {
  const cars = hoodJson.props.filter((p) => p.kind === 'car');
  expect(cars.length).toBeGreaterThanOrEqual(4);
  for (const p of cars) {
    const { x, z } = p.pos;
    const street = hoodJson.surfaces.find((s) => {
      const a = s.area;
      return (
        s.kind === 'road' &&
        a.maxZ - a.minZ > a.maxX - a.minX &&
        x > a.minX &&
        x < a.maxX &&
        z > a.minZ &&
        z < a.maxZ
      );
    })!;
    const offset = x - (street.area.minX + street.area.maxX) / 2;
    expect(-Math.cos(p.rotY ?? 0) * offset, street.name).toBeGreaterThan(0);
    if (street.name === 'Main St' && z > 65) {
      expect(z - 2.4 - 68).toBeGreaterThan(4);
      expect(hoodJson.colliders.some((c) => c.tag === 'car' && c.center.x === x && c.center.z === z)).toBe(
        true,
      );
      expect(hoodJson.solids.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ)).toBe(true);
    }
  }
});
