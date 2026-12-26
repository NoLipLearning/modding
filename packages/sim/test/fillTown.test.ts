import { existsSync, writeFileSync } from 'node:fs';
import { buildCatalog, type Level } from '@ci/shared';
import { expect, test } from 'vitest';
import { findPath } from '../src/nav';
import { CATALOG, contentFolder } from './content';

/**
 * Dec 25: seventy things that had been drawn and never placed got a spot around town (`tools/fill-town.py`).
 * They may not stand where a call puts somebody, in a door, or on the street.
 */
const town = CATALOG.levels.neighborhood!;
const things = town.colliders.filter((c) => c.tag === 'townprop');
/** How far a spot is from the nearest side of it (m), below 0 inside. */
const gap = (c: (typeof things)[number], p: { x: number; z: number }) =>
  Math.max(Math.abs(p.x - c.center.x) - c.half.x, Math.abs(p.z - c.center.z) - c.half.z);

test('there are plenty, and each has its model', () => {
  const placed = town.props.filter((p) => p.params?.fill);
  expect(placed.length).toBeGreaterThan(65);
  expect(things.length).toBeGreaterThan(50);
  for (const p of placed) {
    // (Fruit stands are built in code: they come apart. See `messView.ts`.)
    if (p.params!.model === 'fruit_stand') continue;
    const file = `packages/client/public/models/street/${String(p.params!.model)}.glb`;
    expect(existsSync(file), file).toBe(true);
  }
});

test('none stands where a call puts somebody, in a door or on the street', () => {
  const bad: string[] = [];
  for (const c of things) {
    const at = `${c.center.x},${c.center.z}`;
    for (const s of town.sites ?? [])
      for (const [k, p] of Object.entries(s.points ?? {}))
        if (gap(c, p) < 0.35) bad.push(`${at} on ${s.id} ${k}`);
    for (const d of town.doors ?? []) if (gap(c, d.hinge) < 0.6) bad.push(`${at} at door ${d.id}`);
    for (const s of town.surfaces ?? []) {
      const { minX, maxX, minZ, maxZ } = s.area;
      const over = (a: number, h: number, lo: number, hi: number) =>
        Math.min(a + h, hi) - Math.max(a - h, lo);
      if (s.kind === 'road' && Math.min(over(c.center.x, c.half.x, minX, maxX), over(c.center.z, c.half.z, minZ, maxZ)) > 0.1) bad.push(`${at} on the road`); // prettier-ignore
    }
  }
  expect(bad).toEqual([]);
});

test('from where the officer starts there is still a way to everybody', () => {
  const lost: string[] = [];
  for (const s of town.sites ?? []) {
    const { playerStart, ...rest } = s.points ?? {};
    if (!playerStart) continue;
    for (const k of ['suspectStart', 'otherManStart', 'bartenderStart', 'clerkStart', 'patronStart'])
      if (rest[k] && !findPath(town, playerStart, rest[k])) lost.push(`${s.id} ${k}`);
  }
  expect(lost).toEqual([]);
});

/** The town the way it was decorated before anything was added. */
const block = (l: Level) => (s: Level['solids'][number]) =>
  l.colliders.some(
    (c) =>
      c.tag === 'townprop' &&
      Math.abs(c.center.x - c.half.x - s.minX) < 0.01 &&
      Math.abs(c.center.z - c.half.z - s.minZ) < 0.01,
  );
const levels = (contentFolder('levels') as Level[]).map((l) =>
  !['neighborhood', 'donut-shop'].includes(l.id)
    ? l
    : {
        ...l,
        props: l.props.filter((p) => !p.params?.fill),
        colliders: l.colliders.filter((c) => c.tag !== 'townprop'),
        solids: l.solids.filter((s) => !block(l)(s)),
      },
);
const bare = buildCatalog(levels, contentFolder('incidents')).levels.neighborhood!;

test('they leave every hedge, sign and parked car of the town where it was', () => {
  expect(town.props.filter((p) => !p.params?.fill)).toEqual(bare.props);
  expect(town.colliders.filter((c) => c.tag !== 'townprop')).toEqual(bare.colliders);
  // And no invisible block is left where one of them used to stand.
  expect(town.solids.length - bare.solids.length).toBe(things.length);
});

test('none stands in one of those', () => {
  if (process.env.AROUND) writeFileSync(process.env.AROUND, JSON.stringify(bare.colliders));
  const bad: string[] = [];
  for (const c of things)
    for (const b of bare.colliders) {
      const over = (k: 'x' | 'z') => c.half[k] + b.half[k] - Math.abs(c.center[k] - b.center[k]);
      if (b.center.y - b.half.y < 1.6 && Math.min(over('x'), over('z')) > 0.12)
        bad.push(`${c.center.x},${c.center.z} in ${b.tag} ${b.center.x},${b.center.z}`);
    }
  expect(bad).toEqual([]);
});
