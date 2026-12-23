import * as THREE from 'three';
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

export const CRASH_HOLDS: Record<string, () => THREE.Group> = {
  flipFlop: () => flipFlop(new PartKit()).build('hold:flipFlop'),
  /** A paper bag from the drive-through, with a box of nuggets sticking out of the top. */
  foodBag: () =>
    new PartKit()
      .box(0xc89a62, [0.16, 0.2, 0.1], [0, 0.1, 0])
      .box(0xb58750, [0.162, 0.03, 0.102], [0, 0.185, 0])
      .box(0xd23a2a, [0.1, 0.07, 0.004], [0, 0.1, 0.052])
      .box(0xf4c430, [0.06, 0.03, 0.005], [0, 0.1, 0.053])
      .box(0xf6f2e6, [0.09, 0.06, 0.06], [-0.02, 0.21, 0], [0, 0, 0.15])
      .add(paint(0xd89a3a, 0.7), new THREE.IcosahedronGeometry(0.02, 0), [-0.04, 0.245, 0])
      .add(paint(0xd89a3a, 0.7), new THREE.IcosahedronGeometry(0.019, 0), [0, 0.25, 0.01])
      .build('hold:foodBag'),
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

/** Big headphones pushed down round the neck, in the neck joint's own space. */
export function headphones(): THREE.Group {
  const k = new PartKit();
  k.add(
    paint(0x1c1c22, 0.4),
    new THREE.TorusGeometry(0.115, 0.013, 6, 14, Math.PI * 1.25),
    [0, 0.03, -0.01],
    [H, 0, -H * 1.75],
  );
  for (const s of [-1, 1]) {
    k.tube(0x1c1c22, [0.05, 0.05, 0.035], [s * 0.095, 0.0, 0.1], [H, 0, s * 0.35], 12);
    k.tube(0xc23028, [0.03, 0.03, 0.04], [s * 0.095, 0.0, 0.1], [H, 0, s * 0.35], 12);
  }
  return k.build('wear:headphones');
}

/**
 * The sole of a sandal cut to the drawn bare foot (`LAST.bare` in anatomy.ts): round at the heel, wider at
 * the ball. Square ones met in the middle, so a man lying face down had one plank across both feet.
 */
export function footSole(y: number, thick: number): THREE.BufferGeometry {
  const [heel, ball, back, front] = [0.092, 0.108, -0.035, 0.222];
  const s = new THREE.Shape();
  s.absarc(0, front, ball, 0, Math.PI, false);
  s.absarc(0, back, heel, Math.PI, 2 * Math.PI, false);
  const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 10 });
  return g.rotateX(Math.PI / 2).translate(0, y + thick / 2, 0);
}

/** A flip-flop on a bare foot, in the knee joint's own space (the drawn foot is big and round). */
export function wornFlipFlop(): THREE.Group {
  const k = new PartKit();
  k.add(paint(0x1f9a8a), footSole(-0.283, 0.03), [0, 0, 0]);
  for (const s of [-1, 1])
    k.box(0xe05a2a, [0.026, 0.024, 0.16], [s * 0.036, -0.212, 0.125], [0.3, -s * 0.5, 0]);
  return k.build('wear:flipFlop');
}
