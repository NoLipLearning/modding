// Walls have no pinholes (dots that flickered beside the donut shop's door, Dec 26). A wall is built of
// blocks: where a door's or window's block ends halfway up its neighbour's edge, a graphics chip leaves
// single dots open along that edge, and the lit end of the block behind shows through them.
import { decorateLevel, levelGeometry, type Level } from '@ci/shared';
import { describe, expect, it } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { wallShapes } from '../src/render/wallShape';

type P = [number, number, number];
type Wall = NonNullable<Level['interior']>['walls'][number];

/** The triangles of one wall by itself, as they are sent to the graphics chip. */
function triangles(level: Level, wall: Wall): [P, P, P][] {
  const alone = { ...level, interior: { ...level.interior!, walls: [wall], furniture: [] } } as Level;
  return wallShapes(levelGeometry(alone).pieces).flatMap((shape) => {
    const g = shape.index ? shape.toNonIndexed() : shape;
    const a = g.attributes.position!.array;
    return Array.from({ length: a.length / 9 }, (_, t) =>
      [0, 3, 6].map((k) => [a[t * 9 + k], a[t * 9 + k + 1], a[t * 9 + k + 2]] as P),
    ) as [P, P, P][];
  });
}

/** Corners that lie part way along another triangle's edge: a dot can stay open there. */
function halfway(tris: [P, P, P][]): string[] {
  const corners = [...new Map(tris.flat().map((p) => [p.join(), p])).values()];
  const bad = new Set<string>();
  for (const t of tris)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k]!, t[(k + 1) % 3]!];
      const ab = b.map((v, i) => v - a[i]!);
      const len = Math.hypot(...ab);
      for (const c of corners) {
        const ac = c.map((v, i) => v - a[i]!);
        const along = ab.reduce((s, v, i) => s + v * ac[i]!, 0) / len;
        if (along < 1e-3 || along > len - 1e-3) continue;
        if (Math.hypot(...ac.map((v, i) => v - (ab[i]! * along) / len)) < 1e-4) bad.add(c.join(' '));
      }
    }
  return [...bad];
}

/** Edges without exactly one triangle on either side, to the last digit. */
function open(tris: [P, P, P][]): string[] {
  const edges = new Map<string, number>();
  for (const t of tris)
    for (let k = 0; k < 3; k++) {
      const [a, b] = [t[k]!.join(' '), t[(k + 1) % 3]!.join(' ')];
      edges.set(`${a} > ${b}`, (edges.get(`${a} > ${b}`) ?? 0) + 1);
    }
  return [...edges].filter(([e, n]) => n !== 1 || edges.get(e.split(' > ').reverse().join(' > ')) !== 1).map(([e]) => e); // prettier-ignore
}

describe('walls have no pinholes', () => {
  // Dressed as the game does it, which opens up every shop, motel room and house in town.
  const levels = Object.values(CATALOG.levels)
    .map(decorateLevel)
    .filter((l) => l.interior?.walls.length);
  it.each(levels.map((l) => [l.id, l] as const))('%s', (_id, level) => {
    const faults = level.interior!.walls.flatMap((w) => {
      const tris = triangles(level, w);
      const [t, o] = [halfway(tris), open(tris)];
      return t.length || o.length
        ? [
            `wall ${w.from.x},${w.from.z} to ${w.to.x},${w.to.z}: ${t.length} loose corners, ${o.length} open edges`,
          ]
        : [];
    });
    expect(faults).toEqual([]);
  });

  it('a window and a door side by side: every face points out, nothing is left inside', () => {
    const level = levels[0]!;
    const wall: Wall = {
      from: { x: 0, z: 0 },
      to: { x: 0, z: 6 },
      openings: [
        { at: 1, width: 1, kind: 'window' },
        { at: 2, width: 1, kind: 'door' },
      ],
    } as Wall;
    const alone = { ...level, interior: { ...level.interior!, walls: [wall], furniture: [] } } as Level;
    const solid = levelGeometry(alone).pieces.reduce((s, p) => s + 8 * p.half.x * p.half.y * p.half.z, 0);
    const tris = triangles(level, wall);
    // The room its faces shut in is the room of the blocks (it would be less with one turned the wrong way).
    const shut = tris.reduce(
      (s, [a, b, c]) =>
        s +
        (a[0] * (b[1] * c[2] - b[2] * c[1]) -
          a[1] * (b[0] * c[2] - b[2] * c[0]) +
          a[2] * (b[0] * c[1] - b[1] * c[0])) /
          6,
      0,
    );
    expect(shut).toBeCloseTo(solid, 4);
    expect(open(tris)).toEqual([]);
  });

  // The kitchen wall of the donut shop came out flush with the outside of the shop: a grey stripe on pink.
  it.each(levels.map((l) => [l.id, l] as const))(
    'no wall ends in the very face of another: %s',
    (_id, level) => {
      const blocks = levelGeometry(level).pieces.filter((p) => p.kind !== 'furniture');
      const boxes = wallShapes(blocks).map((g) => {
        g.computeBoundingBox();
        return g.boundingBox!;
      });
      const same = (a: number, b: number) => Math.abs(a - b) < 1e-4;
      const flush = boxes.filter((a) =>
        (['x', 'z'] as const).some((along) => {
          const across = along === 'x' ? 'z' : 'x';
          // The two halves of a wall that runs on through a party wall: that end is never seen.
          const goesOn = boxes.some(
            (b) =>
              (same(b.max[along], a.min[along]) || same(b.min[along], a.max[along])) &&
              same(b.min[across], a.min[across]) &&
              same(b.max[across], a.max[across]),
          );
          if (goesOn) return false;
          return boxes.some(
            (b) =>
              b !== a &&
              b.max[along] - b.min[along] < a.max[along] - a.min[along] - 1e-4 &&
              (same(a.min[along], b.min[along]) || same(a.max[along], b.max[along])) &&
              b.min[across] < a.min[across] + 1e-4 &&
              b.max[across] > a.max[across] - 1e-4 &&
              b.min.y < a.min.y + 1e-4 &&
              b.max.y > a.max.y - 1e-4,
          );
        }),
      );
      expect(flush.map((b) => `x ${b.min.x} to ${b.max.x}, z ${b.min.z} to ${b.max.z}`)).toEqual([]);
    },
  );
});
