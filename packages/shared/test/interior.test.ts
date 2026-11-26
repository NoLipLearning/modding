import { describe, expect, test } from 'vitest';
import apartmentJson from '../../../content/levels/apartment.json';
import { levelGeometry, loadLevel, roomAt, saveLevel, surfaceAt, type Level } from '../src/index';

const apartment = loadLevel(apartmentJson);
const inSolid = (lv: Level, x: number, z: number) =>
  levelGeometry(lv).solids.some((s) => x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ);

/** A 4 m room: a wall along X with a door at 1-2 m and a window at 2.5-3.5 m. */
function room(): Level {
  return loadLevel({
    id: 'box',
    bounds: { minX: -5, maxX: 5, minZ: -5, maxZ: 5 },
    solids: [],
    colliders: [],
    props: [],
    points: { playerStart: { x: 0, y: 0, z: -1 } },
    interior: {
      height: 2.5,
      ceiling: true,
      walls: [
        {
          from: { x: 0, z: 0 },
          to: { x: 4, z: 0 },
          openings: [
            { at: 1, width: 1, kind: 'door' },
            { at: 2.5, width: 1, kind: 'window' },
          ],
        },
      ],
      floors: [{ area: { minX: 0, maxX: 4, minZ: 0, maxZ: 3 }, kind: 'tile' }],
      rooms: [{ id: 'r', name: 'Room', areas: [{ minX: 0, maxX: 4, minZ: 0, maxZ: 3 }] }],
      furniture: [{ kind: 'sofa', pos: { x: 2, y: 0, z: 2 }, rotY: Math.PI / 2 }],
    },
  });
}

describe('interior kit', () => {
  test('the apartment loads and saves back byte for byte', () => {
    expect(saveLevel(apartment)).toBe(`${JSON.stringify(apartmentJson, null, 1)}\n`);
  });

  test('walls block walking except at doors; windows block walking too', () => {
    const lv = room();
    expect(inSolid(lv, 0.5, 0)).toBe(true);
    expect(inSolid(lv, 1.5, 0)).toBe(false); // door gap
    expect(inSolid(lv, 3, 0)).toBe(true); // window: can't climb through
    expect(inSolid(lv, 3.9, 0)).toBe(true);
    // Wall ends grow by half the thickness so corners close.
    expect(inSolid(lv, -0.05, 0)).toBe(true);
  });

  test('a door gets a lintel, a window a sill, header and glass', () => {
    const g = levelGeometry(room());
    const kinds = g.pieces.map((p) => p.kind);
    expect(kinds.filter((k) => k === 'wall')).toHaveLength(3);
    expect(kinds).toContain('lintel');
    expect(kinds).toContain('sill');
    expect(kinds).toContain('header');
    expect(g.glass).toHaveLength(1);
    const lintel = g.pieces.find((p) => p.kind === 'lintel')!;
    expect(lintel.center.y - lintel.half.y).toBeCloseTo(2.1);
    // Glass is not a collider: the window's colliders are only the sill and header.
    expect(g.colliders.filter((c) => c.tag === 'wall')).toHaveLength(6);
  });

  test('furniture footprints turn with quarter turns', () => {
    const sofa = levelGeometry(room()).pieces.find((p) => p.kind === 'furniture')!;
    expect(sofa.turns).toBe(1);
    expect(sofa.half.x).toBeCloseTo(0.45);
    expect(sofa.half.z).toBeCloseTo(1);
    expect(inSolid(room(), 2, 2.9)).toBe(true);
  });

  test('floors set footstep surfaces and rooms are found by point', () => {
    expect(surfaceAt(room(), 1, 1)).toBe('tile');
    expect(surfaceAt(apartment, 2, 2)).toBe('wood');
    expect(surfaceAt(apartment, 2, 7)).toBe('carpet');
    expect(roomAt(apartment, 8, 2)).toBe('kitchen');
    expect(roomAt(apartment, 1.9, -1)).toBe('hall');
    expect(roomAt(apartment, 12, 5)).toBe(null);
  });

  test('every apartment door sits in a door opening, and spawn points are walkable', () => {
    for (const d of apartment.doors ?? []) {
      const mid = {
        x: d.hinge.x + (Math.cos(d.rotY) * d.width) / 2,
        z: d.hinge.z - (Math.sin(d.rotY) * d.width) / 2,
      };
      expect(inSolid(apartment, mid.x, mid.z), d.id).toBe(false);
    }
    for (const [name, p] of Object.entries(apartment.points))
      if (name !== 'menuCam' && name !== 'menuLook') expect(inSolid(apartment, p.x, p.z), name).toBe(false);
  });

  test('walls that are not along X or Z are rejected', () => {
    const raw = JSON.parse(JSON.stringify(apartmentJson)) as { interior: { walls: unknown[] } };
    raw.interior.walls.push({ from: { x: 0, z: 0 }, to: { x: 1, z: 1 } });
    expect(() => loadLevel(raw)).toThrow(/along X or Z/);
  });
});
