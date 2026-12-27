import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decorateLevel, FURNITURE, loadLevel, quarterTurns, type Furniture } from '../src';

// Dec 27: a full-height table stood jammed against the couch in the apartments, a kitchen table was sunk
// into the worktop at Cobbler Court, and the strip mall laundromat had nothing in it at all.
const dir = 'content/levels';
const levels = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => ({
    name: f,
    level: decorateLevel(loadLevel(JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')))),
  }));

const gap = (a: Furniture, b: Furniture) => {
  const half = (f: Furniture) => {
    const { w, d } = FURNITURE[f.kind];
    return quarterTurns(f.rotY) % 2 ? [d / 2, w / 2] : [w / 2, d / 2];
  };
  const [ax, az] = half(a);
  const [bx, bz] = half(b);
  return Math.max(Math.abs(a.pos.x - b.pos.x) - ax! - bx!, Math.abs(a.pos.z - b.pos.z) - az! - bz!);
};
const pairs = (all: Furniture[]) =>
  all.flatMap((a, i) => all.slice(i + 1).map((b) => [a, b] as const)).filter(([a, b]) => gap(a, b) < 0.5);
const at = (f: Furniture) => `${f.kind} ${f.pos.x.toFixed(1)},${f.pos.z.toFixed(1)}`;

describe('furniture', () => {
  it.each(levels)('stands clear of other furniture: $name', ({ level }) => {
    const bad: string[] = [];
    for (const [a, b] of pairs(level.interior?.furniture ?? [])) {
      const kinds = [a.kind, b.kind].sort().join('+');
      // A chair is pushed in under its table, counters run into one another, a television stands on its dresser.
      const pushedIn = kinds === 'chair+table' ? -0.36 : kinds === 'counter+counter' ? -9 : -0.03;
      if (Math.abs(a.pos.y - b.pos.y) < 0.2 && gap(a, b) < pushedIn) bad.push(`${at(a)} in ${at(b)}`);
    }
    expect(bad).toEqual([]);
  });

  it.each(levels)('no dining table in front of a couch: $name', ({ name, level }) => {
    const bad = pairs(level.interior?.furniture ?? []).filter(
      ([a, b]) => [a.kind, b.kind].sort().join('+') === 'sofa+table',
    );
    // The booths at the donut shop are couches at a table on purpose.
    if (name !== 'donut-shop.json') expect(bad.map(([a, b]) => `${at(a)} by ${at(b)}`)).toEqual([]);
  });

  it('every laundromat in town has washers to walk between', () => {
    const inside = levels.find((l) => l.name === 'neighborhood.json')!.level.interior!;
    const rooms = inside.rooms.filter((r) => /laundr|spin cycle shop/i.test(r.name));
    expect(rooms.length).toBe(2);
    for (const r of rooms) {
      const n = inside.furniture.filter(
        (f) =>
          f.kind === 'washers' &&
          r.areas.some((a) => f.pos.x > a.minX && f.pos.x < a.maxX && f.pos.z > a.minZ && f.pos.z < a.maxZ),
      ).length;
      expect(n, r.name).toBeGreaterThanOrEqual(5);
    }
  });
});
