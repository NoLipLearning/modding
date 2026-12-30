import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createLumps, type LumpBox } from '../src/render/lumps';

const wall: LumpBox = { center: { x: 0, y: 1.5, z: 2 }, half: { x: 4, y: 1.5, z: 0.1 } };
const car: LumpBox = { center: { x: 0, y: 0.6, z: 2 }, half: { x: 0.9, y: 0.6, z: 2.2 } };
const settle = (l: ReturnType<typeof createLumps>, frame = 1 / 60) => {
  for (let i = 0; i < 60 * 8; i++) l.update(frame);
};

describe('torn lumps', () => {
  it('all come to rest on the ground or on top of something: none float, sink or end up inside a wall', () => {
    for (const boxes of [[wall], [car], []] as LumpBox[][]) {
      const l = createLumps(new THREE.Scene(), () => boxes);
      l.throw({ x: 0, y: 1.2, z: 0.6 }, { x: 0, y: 0.1, z: 1 }, 40, 7, 0x224488, true);
      settle(l);
      for (const p of l.resting()) {
        expect(p.moving).toBe(false);
        for (const b of boxes) {
          const inside =
            Math.abs(p.x - b.center.x) < b.half.x - 0.001 &&
            Math.abs(p.y - b.center.y) < b.half.y - 0.001 &&
            Math.abs(p.z - b.center.z) < b.half.z - 0.001;
          expect(inside).toBe(false);
        }
        const onTop = boxes.some(
          (b) =>
            Math.abs(p.y - (b.center.y + b.half.y)) < 0.02 &&
            Math.abs(p.x - b.center.x) <= b.half.x + 0.02 &&
            Math.abs(p.z - b.center.z) <= b.half.z + 0.02,
        );
        const stuck = boxes.some((b) => Math.abs(Math.abs(p.z - b.center.z) - b.half.z) < 0.03);
        // On the ground, on top of the box, or stuck to its side where it slid to a stop.
        expect(
          p.y < 0.02 || onTop || stuck,
          `lump at ${p.x.toFixed(2)}, ${p.y.toFixed(2)}, ${p.z.toFixed(2)}`,
        ).toBe(true);
      }
    }
  });

  it('some hit the wall and slide down it leaving a streak, and none get through', () => {
    const l = createLumps(new THREE.Scene(), () => [wall]);
    l.throw({ x: 0, y: 1.3, z: 1 }, { x: 0, y: 0.2, z: 1 }, 60, 3, 0x224488, true);
    settle(l);
    expect(l.streaks()).toBeGreaterThan(3);
    for (const p of l.resting()) expect(p.z).toBeLessThan(wall.center.z - wall.half.z + 0.001);
  });

  it('lands in the same place whatever the frame rate, and when a replay skips the flight', () => {
    const run = (frame: number | null) => {
      const l = createLumps(new THREE.Scene(), () => [wall, car]);
      l.throw({ x: 2, y: 1.2, z: 0.4 }, { x: -0.3, y: 0.1, z: 1 }, 30, 11, 0x224488, frame !== null);
      if (frame !== null) settle(l, frame);
      return l.resting().map((p) => [p.x, p.y, p.z].map((v) => Math.round(v * 1000)));
    };
    const a = run(1 / 60);
    expect(run(1 / 30)).toEqual(a);
    expect(run(null)).toEqual(a);
  });

  it('someone shot inside a car: the lumps start inside its box and are not thrown outside it', () => {
    const l = createLumps(new THREE.Scene(), () => [car]);
    l.throw({ x: 0, y: 0.9, z: 2 }, { x: 0, y: 0, z: 0 }, 1, 5, 0x224488, true);
    l.update(1 / 60);
    const p = l.resting()[0]!;
    expect(Math.abs(p.x)).toBeLessThan(0.3);
    expect(Math.abs(p.z - 2)).toBeLessThan(0.3);
  });

  it('draws the streak on the wall one sees, not on the rough box, and none where there is no wall', () => {
    const run = (at: (p: THREE.Vector3) => THREE.Vector3Like | null) => {
      const scene = new THREE.Scene();
      const l = createLumps(scene, () => [wall], at);
      l.throw({ x: 0, y: 1.2, z: 0.6 }, { x: 0, y: 0.1, z: 1 }, 40, 7, 0x224488, true);
      settle(l);
      return { l, z: scene.children.slice(1).flatMap((c) => {
        const m = c as THREE.InstancedMesh;
        return Array.from({ length: m.count }, (_, i) => m.instanceMatrix.array[i * 16 + 14]!);
      }) }; // prettier-ignore
    };
    const seen = run((p) => ({ x: p.x, y: p.y, z: 1.95 }));
    expect(seen.l.streaks()).toBeGreaterThan(0);
    expect(seen.z).toHaveLength(seen.l.streaks() * 2);
    for (const z of seen.z) expect(z).toBeCloseTo(1.95, 4);
    expect(run(() => null).l.streaks()).toBe(0);
  });
});
