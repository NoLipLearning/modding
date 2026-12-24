import * as THREE from 'three';
import { RIG } from '@ci/sim';
import { lay, patch, shove, type BodyFit } from './bodyFit';
import type { SetParams, SetView } from './setKit';
import { paint, PartKit } from './partKit';

/**
 * What the four chase endings are about: the gnomes out of the trunk, the flip-flop and the glass,
 * the bag of nuggets and the headphones, the folder. And what three days of sleeping in a car leaves. Pieces and held things stand on the ground at
 * the origin, facing +z.
 */
const H = Math.PI / 2;
const BLUE = 0x2f5fa8;
const GREEN = 0x3f7a3a;
const RED = 0xc23028;
const BEARD = 0xf0ece0;
const SKIN = 0xe0a884;

/** The same small spread every time. */
const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 263.3) * 43758.5453;
  return v - Math.floor(v);
};

/** One garden gnome, 32 cm, put into `k` where `m` says. Few triangles: they come by the dozen. */
function gnome(k: PartKit, m: THREE.Matrix4, coat = BLUE): void {
  const put = (hex: number, g: THREE.BufferGeometry, x: number, y: number, z: number) =>
    k.add(paint(hex, 0.6), g.translate(x, y, z).applyMatrix4(m), [0, 0, 0]);
  put(coat, new THREE.CylinderGeometry(0.05, 0.075, 0.13, 8), 0, 0.065, 0);
  put(SKIN, new THREE.IcosahedronGeometry(0.05, 0), 0, 0.165, 0.005);
  put(SKIN, new THREE.IcosahedronGeometry(0.014, 0), 0, 0.165, 0.057);
  put(BEARD, new THREE.ConeGeometry(0.042, 0.1, 6).rotateX(Math.PI), 0, 0.115, 0.038);
  put(RED, new THREE.ConeGeometry(0.058, 0.14, 8), 0, 0.25, -0.004);
}
const upright = (x: number, z: number, ry: number) =>
  new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
/** On its side: pointing anywhere along the ground, resting on the coat. */
const lying = (x: number, z: number, ry: number) =>
  new THREE.Matrix4()
    .makeRotationY(ry)
    .multiply(new THREE.Matrix4().makeRotationX(H))
    .setPosition(x, 0.075, z);

function flipFlop(k: PartKit): PartKit {
  k.box(0x1f9a8a, [0.1, 0.022, 0.27], [0, 0.012, 0]);
  k.tube(0x1f9a8a, [0.05, 0.05, 0.022], [0, 0.012, 0.13], [0, 0, 0], 10);
  k.box(0xf2ead2, [0.088, 0.006, 0.26], [0, 0.026, 0.005]);
  for (const s of [-1, 1])
    k.box(0xe05a2a, [0.014, 0.012, 0.12], [s * 0.024, 0.045, 0.045], [0.25, -s * 0.42, 0]);
  return k;
}

export const CRASH_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** Fourteen gnomes over about 3 by 3 metres, most of them lying down. `params.mix` spreads them another way. */
  gnomeSpill: (p) => {
    const k = new PartKit();
    const mix = Number(p.mix ?? 0) * 40;
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4 + mix;
      const r = 0.35 + 1.25 * Math.sqrt((i + 0.5) / 14);
      const x = Math.cos(a) * r + (jitter(i + mix, 1) - 0.5) * 0.3;
      const z = Math.sin(a) * r + (jitter(i + mix, 2) - 0.5) * 0.3;
      const ry = jitter(i + mix, 3) * 6.28;
      gnome(k, i % 4 === 0 ? upright(x, z, ry) : lying(x, z, ry), i % 3 === 1 ? GREEN : BLUE);
    }
    return k.build('set:gnomeSpill');
  },
  /** One gnome, standing. */
  gnome: () => {
    const k = new PartKit();
    gnome(k, upright(0, 0, 0));
    return k.build('set:gnome');
  },
  /** Bits of a headlight and a window over about 2 metres of road. */
  carGlass: () => {
    const k = new PartKit();
    const clear = paint(0xb8d4dc, 0.25);
    const amber = paint(0xd8782a, 0.3);
    for (let i = 0; i < 46; i++) {
      const a = i * 2.4;
      const r = 1.05 * Math.sqrt((i + 0.5) / 46);
      const s = 0.018 + 0.034 * jitter(i, 4);
      k.add(
        i % 9 === 4 ? amber : clear,
        new THREE.ConeGeometry(s, s * 1.4, 3),
        [Math.cos(a) * r, 0.022, Math.sin(a) * r],
        [H * (0.8 + 0.3 * jitter(i, 5)), jitter(i, 6) * 6.28, 0],
      );
    }
    return k.build('set:carGlass');
  },
  /** One flip-flop, the right way up. */
  /** In a stopped car (stand it on `suspectCar`): dealer balloons on the mirror, three days old. */
  carBalloons: () => {
    const k = new PartKit();
    const all: [number, number, number, number, number][] = [
      [RED, -0.2, 1.33, 0.5, 0.105],
      [0xf4c430, 0.02, 1.2, 0.42, 0.088],
      [BLUE, -0.32, 1.17, 0.46, 0.078],
    ];
    for (const [hex, x, y, z, r] of all) {
      k.add(paint(hex, 0.35), new THREE.SphereGeometry(r, 10, 8).scale(1, 0.86, 1), [x, y, z]);
      k.add(paint(hex, 0.35), new THREE.ConeGeometry(0.02, 0.03, 5), [x, y - r * 0.9, z]);
      const mirror = new THREE.Vector3(0, 1.46, 0.62);
      const tie = new THREE.Vector3(x, y - r * 0.9, z);
      const mid = mirror.clone().add(tie).multiplyScalar(0.5);
      const g = new THREE.CylinderGeometry(0.003, 0.003, mirror.distanceTo(tie), 4).applyQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, 1, 0),
          mirror.clone().sub(tie).normalize(),
        ),
      );
      k.add(paint(BEARD, 0.7), g, [mid.x, mid.y, mid.z]);
    }
    return k.build('set:carBalloons');
  },
  /** In a stopped car: a pillow and a blanket that has been slept under, on the back seat. */
  carBed: () => {
    const k = new PartKit();
    /** Something soft: a ball pressed flat. */
    const soft = (hex: number, size: number[], at: [number, number, number], rot: [number, number, number]) =>
      k.add(
        paint(hex, 0.9),
        new THREE.SphereGeometry(0.5, 12, 8).scale(size[0]!, size[1]!, size[2]!),
        at,
        rot,
      );
    soft(0xf6f2e6, [0.5, 0.19, 0.42], [0.45, 1.13, -0.95], [0, 0.1, 0.14]);
    soft(0x7a4a6a, [0.95, 0.15, 0.56], [-0.2, 1.07, -0.93], [0, -0.08, 0.02]);
    soft(0x8f5a7e, [0.5, 0.22, 0.36], [-0.42, 1.12, -0.9], [0.1, 0.4, -0.1]);
    soft(0x7a4a6a, [0.42, 0.42, 0.07], [-0.34, 0.95, -0.66], [0.1, 0, 0.06]);
    return k.build('set:carBed');
  },
  /** In a stopped car: a cup with a toothbrush in it, between the front seats. */
  carToothbrush: () =>
    new PartKit()
      .tube(0xe9e2d3, [0.042, 0.034, 0.12], [0, 0.95, 0.05])
      .box(0x2fb0a0, [0.014, 0.2, 0.012], [0.014, 1.06, 0.05], [0, 0, -0.16])
      .box(0xffffff, [0.016, 0.045, 0.026], [0.03, 1.15, 0.062], [0, 0, -0.16])
      .build('set:carToothbrush'),
  flipFlop: () => {
    const g = flipFlop(new PartKit()).build('set:flipFlop');
    g.scale.setScalar(2.1); // the size of the feet here
    return g;
  },
};

/** Where its handles are gripped, above its bottom. */
export const BAG_HANDLE = 0.345;
function groceryBag(k: PartKit): PartKit {
  const [W, H, D] = [0.205, 0.235, 0.125];
  const [KRAFT, SHADE, INSIDE, CORD] = [0xb39674, 0x97795a, 0x6a5039, 0xa08058];
  // Four walls and a bottom, a little wider at the mouth, so you look into it.
  const wall = (w: number) => {
    const g = new THREE.BoxGeometry(w, H, 0.006, 1, 1, 1);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setX(i, p.getX(i) * 1.05);
    return g;
  };
  const paper = paint(KRAFT, 0.35);
  k.add(paper, wall(W), [0, H / 2, D / 2 + 0.003], [0.03, 0, 0]);
  k.add(paper, wall(W), [0, H / 2, -D / 2 - 0.003], [-0.03, 0, 0]);
  // The sides are folded in down the middle, as these bags are.
  for (const s of [-1, 1])
    for (const f of [-1, 1])
      k.add(
        paint(f > 0 ? SHADE : KRAFT, 0.35),
        new THREE.BoxGeometry(0.006, H, D / 2 + 0.006),
        [s * (W / 2 - 0.006), H / 2, (f * D) / 4],
        [0, s * f * 0.22, -s * 0.024],
      );
  // Nothing shows through the folds.
  for (const s of [-1, 1]) k.box(SHADE, [0.004, H * 0.98, D], [s * (W / 2 - 0.014), H * 0.49, 0]);
  k.box(SHADE, [W, 0.008, D], [0, 0.004, 0]);
  k.box(INSIDE, [W * 0.96, 0.004, D * 0.94], [0, H * 0.8, 0]);
  // The turned-over edge, a crease across the front, and the shop's green label.
  for (const s of [-1, 1]) {
    k.box(SHADE, [W * 1.055, 0.02, 0.005], [0, H - 0.012, s * (D / 2 + 0.01)]);
    k.box(SHADE, [W * 1.01, 0.003, 0.004], [0, 0.052, s * (D / 2 + 0.0045)], [0.03 * s, 0, 0]);
    k.tube(0x4a7f50, [0.044, 0.044, 0.004], [0, 0.128, s * (D / 2 + 0.0075)], [Math.PI / 2, 0, 0], 16);
    k.tube(0xf6f2e6, [0.03, 0.03, 0.005], [0, 0.128, s * (D / 2 + 0.008)], [Math.PI / 2, 0, 0], 16);
    // Its handle: up from the paper, together where the hand is.
    const z = s * (D / 2 + 0.006);
    const loop = new THREE.CatmullRomCurve3(
      [
        [-0.052, H - 0.03, z],
        [-0.054, H + 0.02, z],
        [-0.05, BAG_HANDLE - 0.02, s * 0.018],
        [-0.034, BAG_HANDLE, s * 0.007],
        [0.034, BAG_HANDLE, s * 0.007],
        [0.05, BAG_HANDLE - 0.02, s * 0.018],
        [0.054, H + 0.02, z],
        [0.052, H - 0.03, z],
      ].map((p) => new THREE.Vector3(...(p as [number, number, number]))),
    );
    k.add(paint(CORD, 0.5), new THREE.TubeGeometry(loop, 26, 0.0062, 6), [0, 0, 0]);
  }
  // The shopping: a baguette, a carton of milk, a bunch of greens and a box of nuggets.
  k.add(
    paint(0xd89a4a, 0.4),
    new THREE.CapsuleGeometry(0.021, 0.2, 4, 10),
    [-0.074, 0.232, 0.018],
    [0, 0, 0.16],
  );
  for (const y of [0.25, 0.285, 0.32])
    k.box(0xf0cf94, [0.03, 0.007, 0.006], [-0.076 - (y - 0.232) * 0.16, y, 0.036], [0, 0, 0.6]);
  k.box(0xf4f6fa, [0.05, 0.13, 0.05], [0.056, 0.2, -0.018], [0, 0.2, 0]);
  k.box(0x3f7fd0, [0.052, 0.022, 0.052], [0.056, 0.247, -0.018], [0, 0.2, 0]);
  k.box(0xe8ecf4, [0.05, 0.026, 0.008], [0.056, 0.276, -0.018], [0, 0.2, 0]);
  k.box(0xd23a2a, [0.066, 0.07, 0.045], [0.018, 0.212, 0.03], [0.1, 0.1, 0.12]);
  k.box(0xf4c430, [0.04, 0.02, 0.046], [0.018, 0.228, 0.031], [0.1, 0.1, 0.12]);
  for (const [x, y, z, r] of [
    [-0.02, 0.25, -0.03, 0.3],
    [-0.045, 0.245, -0.036, 0.6],
    [0.006, 0.246, -0.036, -0.1],
    [-0.022, 0.262, -0.044, 0.1],
  ] as const)
    // prettier-ignore
    k.add(paint(0x6c9456, 0.6), new THREE.IcosahedronGeometry(0.026, 1).scale(0.75, 1.2, 0.6), [x, y, z], [0, 0, r]);
  return k;
}

export const CRASH_HOLDS: Record<string, () => THREE.Group> = {
  flipFlop: () => flipFlop(new PartKit()).build('hold:flipFlop'),
  /** A brown paper grocery bag, hanging from its two twisted handles, the shopping sticking out of the top. */
  foodBag: () => groceryBag(new PartKit()).bake('hold:foodBag'),
  /** A manila folder with neat tabs and papers in it. */
  folder: () =>
    new PartKit()
      .box(0xdcc07a, [0.3, 0.004, 0.22], [0.1, 0.002, 0])
      .box(0xf6f2e6, [0.28, 0.012, 0.205], [0.1, 0.01, 0])
      .box(0xdcc07a, [0.3, 0.004, 0.22], [0.1, 0.018, 0])
      .box(0x2f5fa8, [0.05, 0.005, 0.02], [0.02, 0.01, -0.115])
      .box(RED, [0.05, 0.005, 0.02], [0.09, 0.01, -0.115])
      .box(GREEN, [0.05, 0.005, 0.02], [0.16, 0.01, -0.115])
      .build('hold:folder'),
  gnome: () => {
    const k = new PartKit();
    gnome(k, upright(0, 0, 0));
    return k.build('hold:gnome');
  },
};

/** Big headphones pushed down round the neck: on the shoulders, the cups in front. In the chest's space. */
export function headphones(fit: BodyFit): THREE.Group {
  const k = new PartKit();
  const r = 0.17;
  // The band round the back of the neck, open at the front and hanging lower there.
  const line = (z: number) => RIG.neckY + 0.02 - 0.4 * z;
  const band = new THREE.TorusGeometry(r, 0.018, 7, 26, Math.PI * 1.25).rotateZ(-Math.PI * 0.125).rotateX(-H);
  const p = band.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + line(p.getZ(i)));
  k.add(
    paint(0x1c1c22, 0.4),
    lay(fit, band, 0.02, (v) => {
      const a = Math.atan2(v.x, v.z);
      const z = Math.cos(a) * r;
      return v.set(Math.sin(a) * r, line(z), z);
    }),
    [0, 0, 0],
  );
  for (const s of [-1, 1]) {
    // A cup rests at the collar, under the jaw.
    const [x, y, z] = [s * 0.1, RIG.neckY - 0.03, 0.12];
    const out = z + shove(fit, patch(x, y, z, 0.07, 0.07), [0, 0, 1], 0.012);
    const turn: [number, number, number] = [H - 0.25, 0, -s * 0.5];
    k.tube(0x1c1c22, [0.056, 0.056, 0.044], [x, y, out], turn, 14);
    k.tube(0xc23028, [0.046, 0.046, 0.048], [x, y, out], turn, 14);
    k.tube(0x2e2e36, [0.036, 0.036, 0.052], [x, y, out], turn, 14);
  }
  return k.build('wear:headphones');
}
