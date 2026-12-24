import { ballOnCar, UP_MOST, type Loose } from '@ci/sim';
import { carsNow, wallsBy, type Solid } from './offWalls';
import { groundY } from './terrain';

/**
 * What a falling animal's loose body (`flop.ts`) runs into: the cars in the shape they are drawn in, and the
 * boxes of the level. People have always landed on the hood and folded over things; the animals went straight
 * through (Eric, Dec 24: "These aren't as good").
 */
export type Meets = {
  /** Once a frame. True: a moving car is upon it, so it must not sleep. */
  look(x: number, z: number, y: number, awake: boolean): boolean;
  /** Once a small step. `h`: how long that is; `left`: how much of the frame is still to come (s). */
  push(p: Float64Array, o: Float64Array, r: readonly number[], h: number, left: number): void;
};

/** Lower than this the car's nose goes over it (m). */
const UNDER = 0.42;
const RUB = 0.02;

export function flopMeets(from: { x: number; z: number }, size: number): Meets {
  const b: Loose = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 };
  const base = groundY(from.x, from.z);
  let boxes: Solid[] = [];
  let cars: ReturnType<typeof carsNow> = [];
  let low = false;
  return {
    look(x, z, y, awake) {
      const [wx, wz, wy] = [from.x + x * size, from.z + z * size, base + y * size];
      cars = carsNow().filter((c) => Math.hypot(c.x - wx, c.z - wz) < c.long + 1.6);
      low = y * size < UNDER;
      boxes = (awake ? wallsBy(wx, wz) : []).filter(
        (s) =>
          Math.abs(s.x - wx) < s.hx + 1.2 && Math.abs(s.z - wz) < s.hz + 1.2 && Math.abs(s.y - wy) < s.hy + 1,
      );
      return cars.some((c) => Math.abs(c.speed) > 0.3);
    },
    push(p, o, r, h, left) {
      if (!cars.length && !boxes.length) return;
      const v = size / h;
      for (let i = 0; i < r.length; i++) {
        const [a, n, d] = [i * 3, i * 3 + 1, i * 3 + 2];
        const ball = r[i]! * size;
        b.x = from.x + p[a]! * size;
        b.z = from.z + p[d]! * size;
        // Counted from the ground, like the cars here: the hill is put under both when they are drawn.
        b.y = p[n]! * size;
        b.vx = (p[a]! - o[a]!) * v;
        b.vy = (p[n]! - o[n]!) * v;
        b.vz = (p[d]! - o[d]!) * v;
        let hit = false;
        if (!(low && b.y < UNDER))
          for (const c of cars) {
            const back = left * c.speed;
            const at = { ...c, x: c.x - Math.sin(c.yaw) * back, z: c.z - Math.cos(c.yaw) * back, y: 0 };
            if (!ballOnCar(at, b, ball)) continue;
            hit = true;
            b.vy = Math.min(b.vy, UP_MOST);
            const [cx, cz] = [Math.sin(c.yaw) * c.speed, Math.cos(c.yaw) * c.speed];
            b.vx += (cx - b.vx) * RUB;
            b.vz += (cz - b.vz) * RUB;
          }
        for (const s of boxes) hit = offBox(s, b, ball, h, base) || hit;
        if (!hit) continue;
        p[a] = (b.x - from.x) / size;
        p[n] = b.y / size;
        p[d] = (b.z - from.z) / size;
        o[a] = p[a]! - b.vx / v;
        o[n] = p[n]! - b.vy / v;
        o[d] = p[d]! - b.vz / v;
      }
    },
  };
}

const AXES = ['x', 'y', 'z'] as const;
const SPEED = { x: 'vx', y: 'vy', z: 'vz' } as const;
const HALF = { x: 'hx', y: 'hy', z: 'hz' } as const;
/** Out of the side of a box it came in by, with a small bounce. */
export function offBox(s: Solid, b: Loose, r: number, h: number, base = 0): boolean {
  let best = Infinity;
  let way: (typeof AXES)[number] | null = null;
  let side = 1;
  for (const k of AXES) {
    const at = b[k] - (k === 'y' ? s.y - base : s[k]);
    const was = at - b[SPEED[k]] * h;
    const room = s[HALF[k]] + r;
    const deep = room - Math.abs(at);
    if (deep <= 0) return false;
    const sign = Math.sign(was) || 1;
    // The side it was still clear of a moment ago is the one it came in by.
    const cost = Math.abs(was) >= room - 0.02 ? deep - 9 : room - at * sign;
    if (cost < best) [best, way, side] = [cost, k, sign];
  }
  if (!way) return false;
  const speed = SPEED[way];
  b[way] = (way === 'y' ? s.y - base : s[way]) + side * (s[HALF[way]] + r);
  if (b[speed] * side < 0) b[speed] *= -0.3;
  for (const k of AXES) if (k !== way) b[SPEED[k]] *= 0.985;
  return true;
}
