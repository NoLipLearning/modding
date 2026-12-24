import * as THREE from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { ballOnCar, carSolid } from '@ci/sim';
import { Flop } from '../src/render/flop';
import { flopMeets, offBox } from '../src/render/flopMeets';
import { setCarsAt } from '../src/render/offWalls';
import { LOOKS } from '../src/render/raccoonMesh';
import { createRaccoonFlock } from '../src/render/raccoonRig';

/** A falling animal against cars and walls (Eric, Dec 24: people land on the hood, the animals went through). */
const { spec } = createRaccoonFlock(new THREE.Scene(), Object.values(LOOKS)[0]!, 2, [3.2, 3.2, 3.2]);
const SIZE = 1.12;
const start = () => Float64Array.from(spec.rest.flatMap((p) => p.toArray()));
const car = (z: number, speed: number) => ({ pos: { x: 0, y: 0, z }, yaw: 0, speed });
afterEach(() => setCarsAt([]));

describe('a loose animal and a car', () => {
  it('dropped on the hood it lies on the metal, thirty times, and none of it sinks in', () => {
    for (let n = 0; n < 30; n++) {
      const from = { x: (n % 5) * 0.2 - 0.4, z: 1.55 };
      const c = car(0, 0);
      setCarsAt([c]);
      const f = new Flop(spec, SIZE, n * 77 + 5, 0, flopMeets(from, SIZE));
      const p = start();
      for (let i = 1; i < p.length; i += 3) p[i]! += 1.2;
      f.start(p, [0, 0, 0]);
      f.hit('body', { x: Math.sin(n), y: 0, z: Math.cos(n) }, 0.4);
      for (let i = 0; i < 45; i++) f.step(1 / 30, 0, 0);
      expect(f.middle(new THREE.Vector3()).y * SIZE).toBeGreaterThan(0.9);
      for (let i = 0; i < spec.r.length; i++) {
        const b = {
          x: from.x + f.p[i * 3]! * SIZE,
          y: f.p[i * 3 + 1]! * SIZE,
          z: from.z + f.p[i * 3 + 2]! * SIZE,
          vx: 0,
          vy: 0,
          vz: 0,
        };
        const was = { ...b };
        ballOnCar({ ...carSolid(c), y: 0 }, b, 0.01);
        expect(Math.hypot(b.x - was.x, b.y - was.y, b.z - was.z)).toBeLessThan(0.05);
      }
    }
  });
  it('rides along when the car drives on, and does not fall asleep in the air', () => {
    const from = { x: 0, z: 1.5 };
    setCarsAt([car(0, 8)]);
    const f = new Flop(spec, SIZE, 3, 0, flopMeets(from, SIZE));
    const p = start();
    for (let i = 1; i < p.length; i += 3) p[i]! += 1;
    f.start(p, [0, 0, 8]);
    for (let i = 1; i <= 240; i++) {
      const z = (i * 8) / 30;
      setCarsAt([car(z, 8)]);
      f.step(1 / 30, 0, z / SIZE, 0.95 / SIZE);
    }
    const m = f.middle(new THREE.Vector3());
    expect(m.y * SIZE).toBeGreaterThan(0.85);
    // The wind blows it back against the windshield, and no further.
    expect(Math.abs(m.z * SIZE - 64)).toBeLessThan(1.7);
    expect(f.asleep).toBe(false);
  });
});

it('a point thrown at a thin wall stays on its own side and comes off it', () => {
  const wall = { x: 0, y: 1, z: 0, hx: 0.06, hy: 1, hz: 3, sin: 0, cos: 1 };
  const b = { x: -0.02, y: 0.5, z: 0, vx: 12, vy: 0, vz: 0 };
  expect(offBox(wall, b, 0.05, 1 / 120)).toBe(true);
  expect(b.x).toBeCloseTo(-0.11);
  expect(b.vx).toBeLessThan(0);
});
