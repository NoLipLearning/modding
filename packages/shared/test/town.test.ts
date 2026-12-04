import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  buildCatalog,
  decorateLevel,
  loadLevel,
  missingPoints,
  placeBuildings,
  solidParts,
  surfaceAt,
} from '../src/index';
import type { Level } from '../src/index';

/**
 * Guard rails for the town (the patrol map). The town is being rebuilt in many small steps; these
 * fail as soon as a step breaks something a call or co-op depends on.
 */
const dir = (name: string) => new URL(`../../../content/${name}/`, import.meta.url);
const files = (name: string) =>
  readdirSync(dir(name))
    .filter((n) => n.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(f, dir(name)), 'utf8')) as unknown);
const catalog = buildCatalog(files('levels'), files('incidents'));
const town = catalog.levels.neighborhood!;

type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const overlap = (a: Rect, b: Rect) =>
  a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
const roads = (l: Level) => (l.surfaces ?? []).filter((s) => s.kind === 'road');

describe('town guard rails', () => {
  test('every site of a kind has every point the calls of that kind use', () => {
    for (const inc of catalog.incidents.filter((i) => i.level === 'neighborhood'))
      expect(missingPoints(town, inc), inc.id).toEqual([]);
    // And every kind a town call asks for has at least one site.
    const kinds = new Set((town.sites ?? []).flatMap((s) => s.kinds));
    for (const inc of catalog.incidents.filter((i) => i.level === 'neighborhood'))
      expect(kinds.has(inc.site.kind), inc.id).toBe(true);
  });

  test('nothing solid stands in a lane, except cars parked at the kerb', () => {
    const bad: string[] = [];
    for (const s of town.solids)
      for (const r of roads(town)) {
        if (!overlap(s, r.area)) continue;
        const a = r.area;
        const wide = a.maxX - a.minX < a.maxZ - a.minZ;
        // A parked car hugs one edge of the road; anything further in blocks traffic.
        const inX = wide ? Math.min(s.maxX - a.minX, a.maxX - s.minX) : Infinity;
        const inZ = wide ? Infinity : Math.min(s.maxZ - a.minZ, a.maxZ - s.minZ);
        const atKerb = Math.min(inX, inZ) <= 2.3;
        // Inside a crossing the "edge" of one road is the middle of another.
        const crossing = roads(town).some((o) => o !== r && overlap(s, o.area));
        if (!atKerb || crossing) bad.push(`${JSON.stringify(s)} on ${r.name}`);
      }
    expect(bad).toEqual([]);
  });

  test('no scene point is inside anything solid', () => {
    const pts = [
      ...Object.entries(town.points).map(([k, p]) => [k, p] as const),
      ...(town.sites ?? []).flatMap((s) =>
        Object.entries(s.points ?? {}).map(([k, p]) => [`${s.id}.${k}`, p] as const),
      ),
    ];
    const bad = pts.filter(([, p]) =>
      town.solids.some((s) => p.x > s.minX && p.x < s.maxX && p.z > s.minZ && p.z < s.maxZ),
    );
    expect(bad.map(([k]) => k)).toEqual([]);
  });

  test('street dressing keeps 3.5 m clear of every scene point and off roads and walking lines', () => {
    const raw = Object.fromEntries(files('levels').map((f) => [loadLevel(f).id, loadLevel(f)]));
    const placed = placeBuildings(raw.neighborhood!, raw);
    // Shopfront buildings come first (whole blocks, or a motel row's closed rooms), then the dressing.
    const shells = (placed.buildings ?? []).filter((b) => !b.hollow).flatMap((b) => solidParts(b)).length;
    const added = town.solids.slice(placed.solids.length + shells);
    expect(added.length).toBeGreaterThan(10);
    const pts = (town.sites ?? []).flatMap((s) => Object.values(s.points ?? {}));
    for (const s of added) {
      for (const p of pts) {
        const dx = Math.max(s.minX - p.x, 0, p.x - s.maxX);
        const dz = Math.max(s.minZ - p.z, 0, p.z - s.maxZ);
        expect(Math.hypot(dx, dz), JSON.stringify(s)).toBeGreaterThanOrEqual(3.4);
      }
      for (const r of roads(town)) expect(overlap(s, r.area), JSON.stringify(s)).toBe(false);
    }
  });

  test('parking lots sit on pavement, clear of roads and buildings', () => {
    for (const lot of town.lots ?? []) {
      const a = lot.area;
      for (const [x, z] of [
        [a.minX + 0.1, a.minZ + 0.1],
        [a.maxX - 0.1, a.maxZ - 0.1],
        [(a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2],
      ] as const)
        expect(surfaceAt(town, x, z), JSON.stringify(a)).toBe('concrete');
      // A parked car in a bay is fine (about 9 m²); anything bigger is a building on the lot.
      const blocked = town.solids.filter((s) => overlap(s, a) && (s.maxX - s.minX) * (s.maxZ - s.minZ) > 10);
      expect(blocked, JSON.stringify(a)).toEqual([]);
    }
  });

  test('the town has a reason to stop on every side, and nothing solid past its bounds', () => {
    const kinds = new Set((town.edges ?? []).map((e) => e.kind));
    for (const k of ['water', 'rail', 'ridge', 'boardwalk', 'barricade'] as const)
      expect(kinds.has(k), k).toBe(true);
    const b = town.bounds;
    const out = town.solids.filter(
      (s) => s.minX >= b.maxX || s.maxX <= b.minX || s.minZ >= b.maxZ || s.maxZ <= b.minZ,
    );
    expect(out).toEqual([]);
    // The boardwalk rail keeps people out of the water, except onto the pier.
    expect(town.solids.some((s) => s.minX < 97 && s.maxX > 97 && s.minZ < -50 && s.maxZ > -10)).toBe(true);
  });

  // Where the officer pulls up (playerStart) is meant to be on the street.
  test('traffic keeps 3 m from every scene except the roadside ones it drives past', () => {
    const pts = (town.sites ?? [])
      .filter((s) => !s.kinds.includes('roadside'))
      .flatMap((s) =>
        Object.entries(s.points ?? {})
          .filter(([k]) => k !== 'playerStart')
          .map(([k, p]) => [`${s.id}.${k}`, p] as const),
      );
    const bad: string[] = [];
    for (const r of town.routes ?? [])
      r.points.forEach((a, i) => {
        const b = r.points[(i + 1) % r.points.length]!;
        for (let t = 0; t <= 1; t += 0.02) {
          const x = a.x + (b.x - a.x) * t;
          const z = a.z + (b.z - a.z) * t;
          for (const [k, p] of pts) if (Math.hypot(p.x - x, p.z - z) < 3) bad.push(`${r.id} near ${k}`);
        }
      });
    expect([...new Set(bad)]).toEqual([]);
  });

  test('walkers walk on pavement and traffic drives on roads', () => {
    for (const w of town.walks ?? [])
      for (const p of w.points) expect(surfaceAt(town, p.x, p.z), `${w.id} ${p.x},${p.z}`).not.toBe('grass');
    for (const r of town.routes ?? [])
      for (const p of r.points) expect(surfaceAt(town, p.x, p.z), `${r.id} ${p.x},${p.z}`).toBe('road');
  });

  test('the dressed town is the same every time it is built (co-op players match)', () => {
    const again = buildCatalog(files('levels'), files('incidents')).levels.neighborhood!;
    expect(JSON.stringify(again)).toBe(JSON.stringify(town));
    const raw = Object.fromEntries(files('levels').map((f) => [loadLevel(f).id, loadLevel(f)]));
    expect(JSON.stringify(decorateLevel(placeBuildings(raw.neighborhood!, raw)))).toBe(JSON.stringify(town));
  });

  test('every place the radio names has its name on a sign or a street blade in town', () => {
    const norm = (t: string) =>
      t
        .toUpperCase()
        .replace(/\bSTREET\b/g, 'ST')
        .replace(/\bAVENUE\b/g, 'AVE');
    const shown = [
      ...town.props.map((p) => String((p.params as { text?: unknown } | undefined)?.text ?? '')),
      ...town.props.flatMap((p) => ((p.params as { names?: string[] } | undefined)?.names ?? []) as string[]),
      ...(town.surfaces ?? []).map((s) => s.name ?? ''),
    ]
      .map(norm)
      .join('\n');
    const spoken = norm(
      [
        ...catalog.incidents.filter((i) => i.level === 'neighborhood').map((i) => JSON.stringify(i)),
        ...(town.sites ?? []).map((s) => s.address ?? ''),
      ].join('\n'),
    );
    const places = [
      'Main St',
      'Oak St',
      'Alder St',
      'Alder Court',
      'Park Lane',
      'Millbrook Park',
      'Harbor Plaza',
      'The Anchor',
      'Quik Fuel',
      'Birch Ave',
      'Birch Flats',
      'Cedar St',
      '5th St',
      'Elm St',
    ];
    const missing = places.map(norm).filter((p) => spoken.includes(p) && !shown.includes(p));
    expect(missing).toEqual([]);
    // No real fuel brand on the radio or on a sign.
    expect(spoken.includes('SHELL STATION')).toBe(false);
  });
});
