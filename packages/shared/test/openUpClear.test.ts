import { describe, expect, it } from 'vitest';
import { decorateLevel, loadLevel, type Level } from '../src';
import hoodJson from '../../../content/levels/neighborhood.json';

// The rooms people can walk into were photographed one by one on Dec 27: a garbage truck stood in the
// laundromat, hedges and a tree grew through house walls, and televisions stood on the floor.
const level: Level = decorateLevel(loadLevel(hoodJson));
const rooms = level.interior!.floors.map((f) => f.area);
const within = (x: number, z: number, r = 0) =>
  rooms.filter((b) => x > b.minX - r && x < b.maxX + r && z > b.minZ - r && z < b.maxZ + r);

describe('opened buildings', () => {
  it('there are buildings to check', () => expect(rooms.length).toBeGreaterThan(20));

  it('nothing big from the street stands or grows indoors', () => {
    const bad: string[] = [];
    for (const p of level.props) {
      const params = (p.params ?? {}) as { type?: string; model?: string; len?: number };
      const what = params.type ?? params.model ?? p.kind;
      if (p.kind === 'tree' && within(p.pos.x, p.pos.z, 1).length) bad.push(`${what} ${p.pos.x},${p.pos.z}`);
      if (/hedge/i.test(what)) {
        const half = (params.len ?? 3) / 2;
        for (const s of [-1, 0, 1]) {
          const x = p.pos.x + Math.sin(p.rotY ?? 0) * half * s;
          const z = p.pos.z + Math.cos(p.rotY ?? 0) * half * s;
          if (within(x, z).length) bad.push(`${what} ${x},${z}`);
        }
      }
      if (/truck|van/i.test(what)) {
        for (const s of [-1, 1])
          for (const c of [-1, 1]) {
            const a = p.rotY ?? 0;
            const [fx, fz] = [Math.cos(a) * 3.3 * s, -Math.sin(a) * 3.3 * s];
            const [rx, rz] = [Math.sin(a) * 1.39 * c, Math.cos(a) * 1.39 * c];
            if (within(p.pos.x + fx + rx, p.pos.z + fz + rz).length)
              bad.push(`${what} ${p.pos.x},${p.pos.z}`);
          }
      }
    }
    expect(bad).toEqual([]);
  });

  it('rooms do not stand in each other', () => {
    const bad: string[] = [];
    rooms.forEach((a, i) =>
      rooms.slice(i + 1).forEach((b) => {
        const x = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
        const z = Math.min(a.maxZ, b.maxZ) - Math.max(a.minZ, b.minZ);
        if (x > 0.3 && z > 0.3) bad.push(`${a.minX},${a.minZ} in ${b.minX},${b.minZ}`);
      }),
    );
    expect(bad).toEqual([]);
  });

  it('a television stands on something, except among the junk in a storage unit', () => {
    const storage = level.interior!.rooms.filter((r) => /stor|unit/i.test(r.name)).flatMap((r) => r.areas);
    const junk = (x: number, z: number) =>
      storage.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ);
    const things = level.interior!.furniture;
    const low = things.filter((f) => f.kind === 'tv' && (f.pos.y ?? 0) < 0.3 && !junk(f.pos.x, f.pos.z));
    expect(low.map((f) => `${f.pos.x},${f.pos.z}`)).toEqual([]);
  });
});
