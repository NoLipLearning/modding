import * as THREE from 'three';
import { buildCatalog } from '@ci/shared';
import { expect, it, vi } from 'vitest';
import { contentFolder } from '../../sim/test/content';
import { Batch } from '../src/render/batch';
import { setRenderTime } from '../src/render/timeOfDay';
import { buildWorldDetail, frontWindows } from '../src/render/worldDetail';

/**
 * The front of a house you can walk into (picture check, Dec 24): its window frames hung up and to the
 * right of the real holes in the wall, and its porch lamp glared at two in the afternoon.
 */
const catalog = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const g: object = new Proxy(() => {}, {
  get: (_, k) => (k === 'then' ? undefined : () => g),
  set: () => true,
});
vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });

const fronts = Object.values(catalog.levels).flatMap((level) =>
  level.props
    .filter((p) => p.kind === 'house' && (p.params as { inside?: boolean }).inside)
    .map((p) => ({ level, p, ...(p.params as { w: number; d: number }) })),
);

it('every window in the front wall has a frame round it, and there is none beside one', () => {
  expect(fronts.length).toBeGreaterThan(0);
  for (const { level, p, w, d } of fronts) {
    const wins = frontWindows(level, p.pos, w, d);
    expect(wins.length, level.id).toBeGreaterThan(0);
    const solid = new Batch();
    const bars: { y: number; z: number }[] = [];
    const box = solid.box.bind(solid);
    // The bars of a frame are the only 5 cm deep boxes on the front wall.
    solid.box = (...a: Parameters<Batch['box']>) => {
      const [, deep, , , x, y, z, f] = a;
      if (deep === 0.05 && Math.abs(x - w / 2) < 0.2 && f?.x === p.pos.x && f.z === p.pos.z)
        bars.push({ y, z });
      box(...a);
    };
    buildWorldDetail(level, new THREE.Group(), 1, solid);
    expect(bars.length, level.id).toBe(wins.length * 4);
    for (const b of bars)
      expect(
        wins.some(
          (v) => Math.abs(b.z - v.wz) < v.wide / 2 + 0.05 && Math.abs(b.y - v.wy) < v.high / 2 + 0.05,
        ),
        `a bar at ${b.y.toFixed(2)}, ${b.z.toFixed(2)}`,
      ).toBe(true);
  }
});

it('porch lamps are off by day and on at night', () => {
  const glow = (time: 'day' | 'night') => {
    setRenderTime(time);
    const town = new THREE.Group();
    buildWorldDetail(catalog.levels.neighborhood!, town, 1).update(0);
    let most = 0;
    town.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m?.type === 'MeshBasicMaterial' && m.blending === THREE.AdditiveBlending)
        most = Math.max(most, m.opacity);
    });
    return most;
  };
  expect(glow('night')).toBeGreaterThan(0.3);
  expect(glow('day')).toBe(0);
  setRenderTime(null);
});

it('the light a lamp over an outside door throws is off by day too', () => {
  const lamps = Object.values(catalog.levels)
    .flatMap((l) => l.lights ?? [])
    .filter((l) => /porch|door/i.test(l.id));
  expect(lamps.length).toBeGreaterThan(2);
  expect(lamps.filter((l) => !l.nightOnly).map((l) => l.id)).toEqual([]);
});
