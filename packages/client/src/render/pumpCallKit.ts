import * as THREE from 'three';
import { lay, patch, shove, type BodyFit } from './bodyFit';
import type { SetParams, SetView } from './setKit';
import { paint, PartKit } from './partKit';

/**
 * The two calls about pump three: four crumpled dollars on a shop counter, and a man with a binder
 * who has locked himself to the pump. Pieces and held things stand at the origin, facing +z.
 */
const H = Math.PI / 2;
const BILL = 0x8fb087;
const PAPER = 0xf6f2e6;
const COPPER = 0xb8733a;
const STEEL = 0x9aa0a8;
const CABLE = 0x2b6fd0;

/** The same small spread every time. */
const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 77.3 + k * 191.9) * 43758.5453;
  return v - Math.floor(v);
};

export const PUMP_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** Four one-dollar bills that have been in a fist. */
  crumpledOnes: () => {
    const k = new PartKit();
    for (let i = 0; i < 4; i++) {
      const at = [-0.15 + i * 0.1, 0.018 + (i % 2) * 0.008, (jitter(i, 1) - 0.5) * 0.12] as const;
      const ry = jitter(i, 2) * 3;
      k.box(BILL, [0.15, 0.006, 0.07], at, [0.16, ry, 0.12]);
      k.box(BILL, [0.075, 0.006, 0.07], [at[0], at[1] + 0.014, at[2]], [-0.2, ry, -0.55]);
      k.box(0x55754e, [0.04, 0.007, 0.035], [at[0], at[1] + 0.003, at[2]], [0.16, ry, 0.12]);
    }
    return k.build('set:crumpledOnes');
  },
  /** A dime and two pennies. */
  twelveCents: () =>
    new PartKit()
      .tube(0xc8ccd4, [0.02, 0.02, 0.006], [0, 0.003, 0], [0, 0, 0], 12)
      .tube(COPPER, [0.022, 0.022, 0.006], [0.06, 0.003, 0.02], [0, 0, 0], 12)
      .tube(COPPER, [0.022, 0.022, 0.006], [0.035, 0.003, -0.045], [0, 0, 0], 12)
      .build('set:twelveCents'),
  /** The take-a-penny dish. */
  pennyDish: () =>
    new PartKit()
      .tube(0xc23028, [0.085, 0.06, 0.035], [0, 0.018, 0], [0, 0, 0], 14)
      .tube(0x7a1c18, [0.07, 0.07, 0.004], [0, 0.036, 0], [0, 0, 0], 14)
      .box(PAPER, [0.13, 0.075, 0.004], [0, 0.075, -0.075], [-0.15, 0, 0])
      .build('set:pennyDish'),
  /** A fat ring binder, open on the ground, with receipts taped to every page. */
  binderOpen: () => {
    const k = new PartKit();
    k.box(0x26304a, [0.86, 0.02, 0.52], [0, 0.01, 0]);
    for (const s of [-1, 1]) {
      k.box(PAPER, [0.38, 0.07 - s * 0.02, 0.47], [s * 0.215, 0.05, 0], [0, 0, s * 0.05]);
      for (let i = 0; i < 6; i++)
        k.box(
          i % 3 === 1 ? 0xf4e08a : 0xdfe6ee,
          [0.1, 0.006, 0.16],
          [s * 0.215 + ((i % 3) - 1) * 0.12, 0.094 - s * 0.01, i < 3 ? -0.11 : 0.11],
          [0, (jitter(i, s + 4) - 0.5) * 0.25, s * 0.05],
        );
    }
    for (const z of [-0.15, 0, 0.15])
      k.add(paint(STEEL), new THREE.TorusGeometry(0.045, 0.007, 5, 10), [0, 0.07, z]);
    return k.build('set:binderOpen');
  },
  /** Receipts that have got away, over about 3 metres of ground. */
  receipts: () => {
    const k = new PartKit();
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const r = 0.4 + 1.3 * Math.sqrt((i + 0.5) / 16);
      k.box(
        PAPER,
        [0.075, 0.005, 0.15 + jitter(i, 3) * 0.1],
        [Math.cos(a) * r, 0.012 + jitter(i, 1) * 0.012, Math.sin(a) * r],
        [(jitter(i, 5) - 0.5) * 0.25, jitter(i, 2) * 6, 0],
      );
    }
    return k.build('set:receipts');
  },
  /** The bike lock's far half: a cable round a petrol pump (1 by 0.7 metres) at waist height. */
  pumpLock: () => {
    const k = new PartKit();
    const y = 0.72;
    for (const z of [-0.39, 0.39]) k.tube(CABLE, [0.028, 0.028, 1.08], [0, y, z], [0, 0, H], 8);
    for (const x of [-0.54, 0.54]) k.tube(CABLE, [0.028, 0.028, 0.78], [x, y, 0], [H, 0, 0], 8);
    return k.build('set:pumpLock');
  },
  /** One big old sneaker, and a small key beside it. */
  sneaker: () =>
    new PartKit()
      .box(0xe8e4da, [0.24, 0.06, 0.52], [0, 0.03, 0])
      .add(paint(0x9aa4ae, 0.4), new THREE.SphereGeometry(0.5, 10, 8).scale(0.23, 0.26, 0.3), [0, 0.13, 0.09])
      .add(
        paint(0x9aa4ae, 0.4),
        new THREE.SphereGeometry(0.5, 10, 8).scale(0.22, 0.4, 0.28),
        [0, 0.18, -0.11],
      )
      .box(0x23262c, [0.13, 0.02, 0.13], [0, 0.3, -0.11])
      .box(0xd8b040, [0.03, 0.012, 0.1], [0.24, 0.01, 0.05], [0, 0.5, 0])
      .build('set:sneaker'),
};

/** Lying along z, its top up. */
function hotDog(k: PartKit): PartKit {
  const Y = 0.05;
  const line = (pts: [number, number, number][]) =>
    new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  // The bun: a base and two soft sides, paler where it was cut open.
  for (const s of [-1, 1]) {
    k.add(
      paint(0xd9964a, 0.45),
      new THREE.CapsuleGeometry(0.03, 0.17, 6, 12).scale(0.86, 1, 1.12),
      [s * 0.029, Y + 0.01, 0],
      [H, 0, 0],
    );
    k.add(
      paint(0xf6dfae, 0.3),
      new THREE.CapsuleGeometry(0.022, 0.168, 4, 10),
      [s * 0.0215, Y + 0.021, 0],
      [H, 0, 0],
    );
  }
  k.add(paint(0xc98440, 0.45), new THREE.CapsuleGeometry(0.03, 0.165, 6, 12), [0, Y - 0.014, 0], [H, 0, 0]);
  // The sausage, curling up at its ends, with the marks of the grill on it.
  const dog = line([[0, Y + 0.03, -0.142], [0, Y + 0.022, -0.09], [0, Y + 0.019, 0], [0, Y + 0.022, 0.09], [0, Y + 0.03, 0.142]]); // prettier-ignore
  const skin = paint(0xb8452a, 0.7);
  k.add(skin, new THREE.TubeGeometry(dog, 16, 0.0215, 12), [0, 0, 0]);
  for (const z of [-0.142, 0.142]) {
    k.add(skin, new THREE.SphereGeometry(0.0215, 12, 8), [0, Y + 0.03, z]);
    k.add(paint(0x7c2a1a, 0.4), new THREE.SphereGeometry(0.006, 6, 5), [0, Y + 0.031, z * 1.15]);
  }
  for (const z of [-0.126, -0.112, 0.112, 0.126])
    k.add(
      paint(0x6e2416, 0.4),
      new THREE.TorusGeometry(0.0212, 0.0022, 5, 14),
      [0, Y + 0.027, z],
      [0, 0.3, 0],
    );
  // Mustard, squeezed on in a wave.
  const wave = Array.from({ length: 23 }, (_, i): [number, number, number] => {
    const x = 0.0125 * (i % 2 ? 1 : -1);
    return [x, Y + 0.0385 + Math.abs(i / 11 - 1) ** 2 * 0.007, -0.115 + i * 0.01045];
  });
  k.add(paint(0xf5c21c, 0.8), new THREE.TubeGeometry(line(wave), 88, 0.0052, 6), [0, 0, 0]);
  // The paper: white with red checks, folded up round the end it is held by.
  const [FROM, LONG, N, ROWS] = [-0.125, 0.15, 12, 6];
  for (let r = 0; r < ROWS; r++)
    for (let i = 0; i < N; i++) {
      const step = (Math.PI * 1.24) / N;
      const g = new THREE.CylinderGeometry(
        0.0605, 0.0605, LONG / ROWS, 1, 1, true, -Math.PI * 0.62 + i * step, step,
      ).scale(1, 1, 0.86); // prettier-ignore
      const inside = g.clone();
      inside.index!.array.reverse(); // seen from the other side too
      for (const side of [g, inside])
        k.add(paint((r + i) % 2 ? 0xd23a2a : 0xfbf8f0, 0.2), side, [0, Y + 0.006, FROM + (r + 0.5) * (LONG / ROWS)], [H, 0, 0]); // prettier-ignore
    }
  return k;
}

export const PUMP_HOLDS: Record<string, () => THREE.Group> = {
  /** A gas station hot dog in its checked paper: a split bun, a sausage longer than it, mustard on top. */
  hotDog: () => hotDog(new PartKit()).bake('hold:hotDog'),
};

/** The bike lock's near half: round his waist, with the lock itself on the hip. In the hips' own space. */
export function bikeLock(fit: BodyFit): THREE.Group {
  const k = new PartKit();
  // Round the belly and the belt, however wide they are.
  const cable = new THREE.TorusGeometry(0.27, 0.032, 7, 28)
    .scale(1.12, 1, 1)
    .rotateX(H)
    .translate(0, 0.1, 0.01);
  k.add(
    paint(CABLE, 0.35),
    lay(fit, cable, 0.036, (p) => {
      const a = Math.atan2(p.x / 1.12, p.z - 0.01);
      return p.set(Math.sin(a) * 0.27 * 1.12, 0.1, Math.cos(a) * 0.27 + 0.01);
    }),
    [0, 0, 0],
  );
  const z = 0.27 + shove(fit, patch(0.12, 0.09, 0.27, 0.15, 0.13), [0, 0, 1], 0.05);
  k.box(0x23262c, [0.15, 0.13, 0.08], [0.12, 0.09, z], [0, 0.35, 0]);
  k.box(0xd8b040, [0.045, 0.045, 0.012], [0.135, 0.09, z + 0.042], [0, 0.35, 0]);
  return k.build('wear:bikeLock');
}
