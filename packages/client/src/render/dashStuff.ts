import * as THREE from 'three';
import { putTheirs } from './carKit';
import { mesh, std } from './materials';
import type { MotionState } from './carMotion';

/**
 * Loose things on a patrol car's dashboard: a coffee, two donuts and a ticket nobody wrote up. They slide
 * across in a corner, bunch up at the end and slide back (Eric, Dec 25). Drawn only.
 */

export type Loose = {
  /** Along the dashboard (m, + is the car's left), how fast, and how much room it takes either side. */
  x: number;
  v: number;
  r: number;
  /** Sideways push it stands before it lets go (m/s²), and how it slows while sliding. */
  grip: number;
  /** How far it has turned as it slid, and how far it tips (rad). */
  turn: number;
  tip: number;
  /** Off the dash after a bump (m), and how fast. */
  y: number;
  vy: number;
};

/** The dashboard ends here either side. */
export const DASH_END = 0.7;
const G = 9.8;

export const looseThings = (): Loose[] =>
  [
    [-0.5, 0.075, 7],
    [-0.08, 0.04, 5],
    [0.06, 0.055, 3.5],
    [0.18, 0.055, 4],
  ].map(([x, r, grip]) => ({ x: x!, v: 0, r: r!, grip: grip!, turn: 0, tip: 0, y: 0, vy: 0 }));

/** Moves them on by `dt` in a car that pulls `lat` m/s² toward its left; `bump` is how hard it was hit (m/s). */
export function stepLoose(things: Loose[], lat: number, dt: number, bump = 0): void {
  const n = Math.max(1, Math.ceil(dt / (1 / 120)));
  const h = dt / n;
  for (const o of things) {
    if (bump > 0.4) o.vy = Math.max(o.vy, Math.min(1.1, bump * (0.5 + o.r * 4)));
  }
  for (let i = 0; i < n; i++) {
    for (const o of things) {
      // They keep going straight while the car turns under them.
      const push = -lat;
      if (o.y <= 0) {
        if (Math.abs(o.v) < 0.02 && Math.abs(push) < o.grip) o.v = 0;
        else {
          o.v += push * h;
          const slow = o.grip * 0.7 * h;
          o.v -= Math.sign(o.v) * Math.min(Math.abs(o.v), slow);
        }
      }
      o.v = Math.max(-1.6, Math.min(1.6, o.v));
      o.x += o.v * h;
      o.turn += (o.v / o.r) * h * 0.5;
      o.vy -= G * h;
      o.y += o.vy * h;
      if (o.y < 0) {
        o.y = 0;
        o.vy = o.vy < -0.4 ? -o.vy * 0.3 : 0;
      }
      o.tip += (Math.max(-0.14, Math.min(0.14, push * 0.012)) - o.tip) * Math.min(1, 9 * h);
      const end = DASH_END - o.r;
      if (Math.abs(o.x) > end) {
        o.x = Math.sign(o.x) * end;
        if (o.v * o.x > 0) o.v *= -0.3;
      }
    }
    // Nothing slides through its neighbour: they always stay in the same order.
    for (let k = 0; k < things.length; k++)
      for (let j = 0; j + 1 < things.length; j++) {
        const [a, b] = [things[j]!, things[j + 1]!];
        const over = a.x + a.r + b.r - b.x;
        if (over <= 0) continue;
        a.x -= over / 2;
        b.x += over / 2;
        if (a.v > b.v) [a.v, b.v] = [b.v * 0.7, a.v * 0.7];
        a.x = Math.max(a.x, a.r - DASH_END);
        b.x = Math.min(b.x, DASH_END - b.r);
      }
  }
}

/** Height of the dashboard's top and the free strip behind the gauge hood (car space). */
const TOP = 1.06;
const LANE = 0.8;

export function createDashStuff(car: THREE.Object3D) {
  const things = looseThings();
  const cup = new THREE.Group();
  if (!putTheirs('dash cup', cup)) {
    mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.1, 12), std(0x86603c, 0.8), v(0, 0.05, 0), cup, false);
    mesh(new THREE.CylinderGeometry(0.039, 0.039, 0.014, 12), std(0x2e2119, 0.7), v(0, 0.105, 0), cup, false);
  }
  const donut = (icing: number) => {
    const g = new THREE.Group();
    if (putTheirs('dash donut', g, { icing: std(icing, 0.6) })) return g;
    const ring = () => new THREE.TorusGeometry(0.034, 0.02, 8, 16).rotateX(Math.PI / 2);
    mesh(ring(), std(0xc98a45, 0.8), v(0, 0.02, 0), g, false);
    mesh(ring().scale(1.02, 0.8, 1.02), std(icing, 0.6), v(0, 0.028, 0), g, false);
    return g;
  };
  const paper = new THREE.Group();
  if (!putTheirs('dash paper', paper))
    mesh(new THREE.BoxGeometry(0.14, 0.004, 0.1), std(0x9c935f, 0.9), v(0, 0.002, 0), paper, false);
  const shapes = [paper, cup, donut(0xf07fb4), donut(0x5b3420)];
  for (const s of shapes) car.add(s);
  const place = () =>
    things.forEach((o, i) => {
      shapes[i]!.position.set(o.x, TOP + o.y, LANE);
      // Tipped about the car's length; a flat sheet stays flat.
      shapes[i]!.rotation.set(0, i === 0 ? 0.3 + o.turn * 0.15 : o.turn, i === 1 ? -o.tip : 0, 'ZYX');
    });
  place();
  let last: number | undefined;
  let drop = 0;
  return {
    things,
    /** Where they are when somebody else works it out (`elsewhere.cars.dash`). */
    put(all: ArrayLike<number>): void {
      things.forEach((o, i) => {
        [o.x, o.y, o.turn, o.tip] = [all[i * 4]!, all[i * 4 + 1]!, all[i * 4 + 2]!, all[i * 4 + 3]!];
      });
      place();
    },
    update(m: MotionState, t: number): void {
      const dt = last === undefined ? 0 : t - last;
      last = t;
      if (dt <= 0 || dt > 0.5) return;
      // The body's bounce dropping suddenly is a hit (see `stepMotion`).
      stepLoose(things, m.lat, dt, Math.max(0, drop - m.vh) * 3);
      drop = m.vh;
      place();
    },
  };
}

function v(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, y, z);
}
