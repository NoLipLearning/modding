import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  buildCatalog,
  decorateLevel,
  loadLevel,
  missingPoints,
  placeBuildings,
  solidParts,
  serviceAprons,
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

  // Dec 24: Town Hall stood on the gate of the commerce park, so the cartel call opened facing a wall.
  test('no building stands on a place from its own map file, or on another building', () => {
    const raw = Object.fromEntries(files('levels').map((f) => [loadLevel(f).id, loadLevel(f)]));
    // (Without a sign: the motel's closed rooms, which share a wall with the open ones on purpose.)
    const shops = (raw.neighborhood!.buildings ?? []).filter((b) => b.sign);
    const bad: string[] = [];
    for (const p of raw.neighborhood!.place ?? []) {
      // Its rooms count too: an apartment block has walls, but nothing solid of its own.
      const walls = (raw[p.level]!.interior?.walls ?? []).map(({ from, to }) => ({
        minX: Math.min(from.x, to.x),
        maxX: Math.max(from.x, to.x),
        minZ: Math.min(from.z, to.z),
        maxZ: Math.max(from.z, to.z),
      }));
      for (const s of [...raw[p.level]!.solids, ...walls]) {
        const at = {
          minX: s.minX + p.at.x,
          maxX: s.maxX + p.at.x,
          minZ: s.minZ + p.at.z,
          maxZ: s.maxZ + p.at.z,
        };
        for (const b of shops)
          if (!b.hollow && !b.cut && overlap(at, b.area)) bad.push(`${b.sign} on ${p.id}`);
      }
    }
    shops.forEach((a, i) =>
      shops.slice(i + 1).forEach((b) => overlap(a.area, b.area) && bad.push(`${a.sign} on ${b.sign}`)),
    );
    expect([...new Set(bad)]).toEqual([]);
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

test('public services have working doors, clear paths and paved frontage', () => {
  const required = [
    'POST OFFICE',
    'FIRE & EMS',
    'TOWN HALL',
    'MAIN ST CLINIC',
    'PUBLIC LIBRARY',
    'CEDAR SCHOOL',
    'PUBLIC WORKS',
  ];
  for (const name of required) {
    const matches = town.buildings!.filter((b) => b.sign === name);
    expect(matches, name).toHaveLength(1);
    const b = matches[0]!,
      a = b.area;
    const x = (a.minX + a.maxX) / 2,
      z = (a.minZ + a.maxZ) / 2;
    const front =
      b.facing === 's' ? [x, a.minZ - 0.85] : [b.facing === 'w' ? a.minX - 0.85 : a.maxX + 0.85, b.door ?? z];
    expect(surfaceAt(town, front[0]!, front[1]!), name).toBe('concrete');
    expect(b.shell, name).toBe(true);
    const dx = b.facing === 's' ? x : b.facing === 'w' ? a.minX : a.maxX;
    const dz = b.facing === 's' ? a.minZ : (b.door ?? z);
    const doors = town.doors!.filter((d) => {
      const cx = d.hinge.x + (Math.cos(d.rotY) * d.width) / 2;
      const cz = d.hinge.z - (Math.sin(d.rotY) * d.width) / 2;
      return Math.hypot(cx - dx, cz - dz) < 0.1;
    });
    expect(doors, name).toHaveLength(1);
    expect(doors[0]!.locked, name).toBeFalsy();
    // A hinge can exist even when the generated wall covers its door.
    const opening = town.interior!.walls.some(({ from, to, openings }) => {
      const vx = to.x - from.x,
        vz = to.z - from.z;
      const len = Math.hypot(vx, vz);
      return openings?.some((o) => {
        if (o.kind !== 'door' || o.width < doors[0]!.width) return false;
        const t = (o.at + o.width / 2) / len;
        return Math.hypot(from.x + t * vx - dx, from.z + t * vz - dz) < 0.1;
      });
    });
    expect(opening, name).toBe(true);
    if (name === 'FIRE & EMS' || name === 'PUBLIC WORKS') {
      expect(dz - z, name).toBeGreaterThan((a.maxZ - a.minZ) * 0.3);
    }
    expect(
      town.solids.some(
        (s) => front[0]! > s.minX && front[0]! < s.maxX && front[1]! > s.minZ && front[1]! < s.maxZ,
      ),
      name,
    ).toBe(false);
  }
});

test('both service garages have unobstructed aprons all the way to the road', () => {
  const bays = serviceAprons(town);
  expect(bays).toHaveLength(2);
  for (const a of bays) {
    expect(town.solids.filter((s) => overlap(a, s))).toEqual([]);
    const z = (a.minZ + a.maxZ) / 2;
    expect(surfaceAt(town, a.maxX + 0.1, z)).toBe('road');
    for (let x = a.minX + 0.1; x < a.maxX; x += 0.25) expect(surfaceAt(town, x, z)).toBe('concrete');
  }
});

test('street signs only name streets that actually meet', () => {
  for (const p of town.props) {
    const names = p.params?.names as string[] | undefined;
    if (!names || names.length !== 2) continue;
    const [a, b] = names.map((n) => roads(town).find((s) => s.name === n)!.area);
    expect(overlap(a!, b!), names.join(' / ')).toBe(true);
  }
});

test('walking and traffic loops clear solid objects, including their return leg', () => {
  for (const [paths, margin] of [
    [town.walks, 0.28],
    [town.routes, 0.97],
  ] as const) {
    for (const path of paths ?? []) {
      const points = path.points;
      for (let i = 0; i < points.length; i++) {
        const a = points[i]!,
          b = points[(i + 1) % points.length]!;
        const dx = b.x - a.x,
          dz = b.z - a.z;
        // Intersect the entire segment against each footprint expanded by a body or half a car.
        for (const r of town.solids) {
          let start = 0,
            end = 1;
          for (const [p, v, min, max] of [
            [a.x, dx, r.minX, r.maxX],
            [a.z, dz, r.minZ, r.maxZ],
          ] as const) {
            if (v === 0) {
              if (p <= min - margin || p >= max + margin) end = -1;
              continue;
            }
            const lo = (min - margin - p) / v,
              hi = (max + margin - p) / v;
            start = Math.max(start, Math.min(lo, hi));
            end = Math.min(end, Math.max(lo, hi));
          }
          if (start < end) throw new Error(path.id + ' segment ' + i + ' crosses ' + JSON.stringify(r));
        }
        const steps = Math.ceil(Math.hypot(dx, dz) * 4);
        for (let j = 0; j < steps; j++) {
          const t = j / steps,
            x = a.x + t * dx,
            z = a.z + t * dz;
          const surface = surfaceAt(town, x, z);
          if (surface === 'grass' || (paths === town.routes && surface !== 'road'))
            throw new Error(path.id + ' leaves pavement at ' + x + ',' + z);
        }
      }
    }
  }
});
