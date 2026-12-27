import * as THREE from 'three';
import { PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';

/**
 * Things for the calls at people's homes and the donut shop: the old man's phone and cane, the
 * gamer's screen and boxes, half a hedge and the cord that gives Glenn away, and a baguette.
 */
const H = Math.PI / 2;
const LEAF = [0x2f5a2c, 0x3a6b34, 0x274d26];
const ORANGE = 0xe8701c;

/** A hedge along x: tall on the left half, hacked down to knee height on the right. */
function halfHedge(): PartKit {
  const k = new PartKit();
  const bump = (x: number, y: number, z: number, s: number, i: number) =>
    k.box(LEAF[i % 3]!, [s, s * 0.8, s], [x, y, z], [i * 0.7, i * 1.3, i * 0.4]);
  k.box(LEAF[2]!, [1.8, 1.5, 0.5], [-0.9, 0.75, 0]);
  k.box(LEAF[2]!, [1.8, 0.42, 0.5], [0.9, 0.21, 0]);
  for (let i = 0; i < 44; i++) {
    const x = -1.75 + ((i * 0.618) % 1) * 1.7;
    const y = 0.15 + ((i * 0.377) % 1) * 1.35;
    bump(x, y, (i % 2 ? 1 : -1) * 0.24, 0.26, i);
  }
  for (let i = 0; i < 8; i++) bump(-1.65 + i * 0.22, 1.5, (i % 3) * 0.12 - 0.12, 0.27, i);
  for (let i = 0; i < 14; i++) bump(0.12 + ((i * 0.618) % 1) * 1.6, 0.2, (i % 2 ? 1 : -1) * 0.24, 0.24, i);
  // The cut: pale stubs, never at the same height twice.
  for (let i = 0; i < 16; i++)
    k.tube(
      0xb99a62,
      [0.014, 0.018, 0.14],
      [0.1 + i * 0.11, 0.46 + 0.06 * Math.sin(i * 2.3), (i % 3) * 0.14 - 0.14],
      [0.2 * Math.sin(i), 0, 0.2],
    );
  // What came off, all over the grass.
  for (let i = 0; i < 26; i++)
    k.box(
      LEAF[i % 2]!,
      [0.1 + (i % 3) * 0.05, 0.04, 0.09],
      [0.1 + ((i * 0.618) % 1) * 1.9, 0.02, 0.4 + ((i * 0.37) % 1) * 0.8],
      [0, i * 1.1, 0.1],
    );
  return k;
}

/** Things lie along +x in a fist (see carryKit); these are easier to draw along +z. */
function alongX(g: THREE.Group): THREE.Group {
  const out = new THREE.Group();
  out.name = g.name;
  g.rotation.y = Math.PI / 2;
  out.add(g);
  return out;
}

/** Held by the back handle, blade forward; also what lies on the step when it is put down. */
export const trimmer = (): THREE.Group =>
  alongX(
    new PartKit()
      .box(ORANGE, [0.1, 0.12, 0.24], [0, 0.06, 0.04])
      .box(0x23252a, [0.04, 0.2, 0.05], [0, 0.19, 0.02])
      .box(0x23252a, [0.04, 0.04, 0.26], [0, 0.29, 0.11])
      .box(0x23252a, [0.04, 0.2, 0.04], [0, 0.2, 0.22], [0.35, 0, 0])
      .box(0xb8bdc4, [0.05, 0.016, 0.52], [0, 0.05, 0.42])
      .box(0x6a7078, [0.085, 0.01, 0.48], [0, 0.05, 0.41])
      .build('hold:trimmer'),
  );

export const controller = (): THREE.Group =>
  new PartKit()
    .box(0x202228, [0.15, 0.035, 0.07], [0, 0.02, 0])
    .box(0x202228, [0.045, 0.03, 0.08], [-0.065, 0.012, 0.045], [0.3, 0.2, 0])
    .box(0x202228, [0.045, 0.03, 0.08], [0.065, 0.012, 0.045], [0.3, -0.2, 0])
    .tube(0x5a5e68, [0.013, 0.013, 0.02], [-0.035, 0.045, 0.01])
    .tube(0x5a5e68, [0.013, 0.013, 0.02], [0.035, 0.045, 0.01])
    .add(shine(0x59a8ff, 1.2), new THREE.BoxGeometry(0.03, 0.004, 0.008), [0, 0.04, -0.02])
    .build('hold:controller');

/** Half a metre of something hard in a paper bag. You can't see what. */
export const breadBag = (): THREE.Group =>
  alongX(
    new PartKit()
      .box(0xb98f5c, [0.09, 0.09, 0.5], [0, 0.05, 0.16], [0, 0, 0.1])
      .box(0xa57d4c, [0.11, 0.1, 0.06], [0, 0.05, 0.4], [0, 0, 0.35])
      .box(0xa57d4c, [0.075, 0.075, 0.1], [0, 0.05, -0.1], [0, 0, -0.2])
      .build('hold:breadBag'),
  );

/** Two pizzas deep, carried flat in front. */
export const pizzaBox = (): THREE.Group =>
  new PartKit()
    .box(0xd9c39a, [0.4, 0.045, 0.4], [0.16, 0.022, 0])
    .box(0xd9c39a, [0.4, 0.045, 0.4], [0.165, 0.069, 0.005])
    .box(0xc23a2a, [0.2, 0.002, 0.2], [0.165, 0.0925, 0.005])
    .box(0xf6f2e6, [0.12, 0.002, 0.07], [0.27, 0.0935, 0.13], [0, 0.2, 0])
    .build('hold:pizzaBox');
export const HOME_HOLDS = { trimmer, controller, breadBag, pizzaBox };

const baguette = (): PartKit => {
  const k = new PartKit().tube(0xc8883e, [0.042, 0.042, 0.5], [0, 0.042, 0], [H, 0, 0], 10);
  k.tube(0xb87630, [0.02, 0.042, 0.07], [0, 0.042, 0.28], [H, 0, 0], 10);
  k.tube(0xf0dcae, [0.04, 0.04, 0.01], [0, 0.042, -0.254], [H, 0, 0], 10);
  for (let i = 0; i < 5; i++) k.box(0xe8c98c, [0.05, 0.008, 0.02], [0, 0.083, -0.18 + i * 0.09], [0, 0.6, 0]);
  return k;
};

export const HOME_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** A plain old mobile phone, face down on whatever `off.y` puts it on. */
  phoneDown: () =>
    new PartKit()
      .box(0x1c1e24, [0.075, 0.012, 0.15], [0, 0.006, 0])
      .box(0x3a3d46, [0.022, 0.004, 0.022], [-0.02, 0.013, 0.05])
      .build('set:phoneDown'),
  caneDown: () =>
    new PartKit()
      .tube(0x6a4428, [0.013, 0.015, 0.82], [0, 0.016, 0], [H, 0, 0])
      .tube(0x6a4428, [0.014, 0.014, 0.12], [0.05, 0.016, 0.41], [0, 0, H])
      .tube(0x22242a, [0.019, 0.019, 0.04], [0, 0.018, -0.42], [H, 0, 0])
      .build('set:caneDown'),
  /** Boxes and bottles of somebody who hasn't got up in two days. */
  takeout: () => {
    const k = new PartKit();
    k.box(0xc9a878, [0.36, 0.045, 0.36], [0, 0.022, 0], [0, 0.3, 0]);
    k.box(0xc9a878, [0.36, 0.045, 0.36], [0.03, 0.068, 0.02], [0, 0.7, 0]);
    k.box(0xf0ece2, [0.11, 0.1, 0.11], [0.36, 0.05, 0.1], [0, 0.4, 0]);
    k.box(0xf0ece2, [0.11, 0.1, 0.11], [0.32, 0.05, -0.16], [H, 0.2, 0]);
    for (let i = 0; i < 4; i++)
      k.tube(0x9fc4dc, [0.032, 0.032, 0.2], [-0.32 - (i % 2) * 0.1, 0.1, -0.2 + i * 0.13]).tube(
        0xf4f4f0,
        [0.015, 0.015, 0.02],
        [-0.32 - (i % 2) * 0.1, 0.21, -0.2 + i * 0.13],
      );
    return k.build('set:takeout');
  },
  /** A game on the television: shapes that rush about. Stands in front of the set, facing +z. */
  tvGame: () => {
    const group = new THREE.Group();
    group.name = 'set:tvGame';
    const back = new PartKit();
    back.add(shine(0x1a3f66, 0.9), new THREE.BoxGeometry(1.0, 0.56, 0.01), [0, 0.31, 0]);
    back.add(shine(0x2e7a3a, 0.8), new THREE.BoxGeometry(1.0, 0.16, 0.012), [0, 0.11, 0]);
    for (let i = 0; i < 3; i++)
      back.add(shine(0xb8a070, 0.8), new THREE.BoxGeometry(0.06, 0.2, 0.014), [-0.36 + i * 0.36, 0.25, 0]);
    group.add(back.build('set:tvGame:back', false));
    const men = [0xff5040, 0x50b0ff, 0xffe060].map((c, i) => {
      const m = new PartKit()
        .add(shine(c, 1.5), new THREE.BoxGeometry(0.05, 0.08, 0.016), [0, 0, 0])
        .build(`set:tvGame:${i}`, false);
      m.position.y = 0.15;
      group.add(m);
      return m;
    });
    return {
      group,
      update: (_set, _since, t) =>
        men.forEach((m, i) =>
          m.position.set(
            0.42 * Math.sin(t * (1.1 + i * 0.5) + i * 2),
            0.15 + 0.05 * Math.abs(Math.sin(t * 5 + i)),
            0.004,
          ),
        ),
    };
  },
  halfHedge: () => halfHedge().build('set:halfHedge'),
  /** Runs along +z from the plug end, a few lazy bends in it (`len`). Set to `tug` it is pulled a foot and stops. */
  orangeCord: (p) => {
    const len = Number(p.len ?? 2.7);
    const k = new PartKit();
    const n = 12;
    const at = (i: number): [number, number] => [0.16 * Math.sin((i / n) * 7) * (1 - i / n), (i / n) * len];
    for (let i = 0; i < n; i++) {
      const [x0, z0] = at(i);
      const [x1, z1] = at(i + 1);
      const l = Math.hypot(x1 - x0, z1 - z0) + 0.02;
      k.box(
        ORANGE,
        [0.026, 0.02, l],
        [(x0 + x1) / 2, 0.014, (z0 + z1) / 2],
        [0, Math.atan2(x1 - x0, z1 - z0), 0],
      );
    }
    k.box(ORANGE, [0.05, 0.035, 0.08], [0, 0.02, -0.04]);
    const group = k.build('set:orangeCord');
    const inner = new THREE.Group();
    inner.name = 'set:orangeCord';
    inner.add(group);
    return {
      group: inner,
      update: (set, since) => {
        group.position.z = set === 'tug' ? 0.3 * Math.min(1, since / 0.7) : 0;
      },
    };
  },
  breadDown: () => baguette().build('set:breadDown'),
  /** Six pink ones on a tray. */
  pinkOnes: () => {
    const dough = new THREE.MeshLambertMaterial({ color: 0xd9a35c });
    const icing = new THREE.MeshLambertMaterial({ color: 0xff7fb4 });
    const k = new PartKit().box(0xd8dce2, [0.5, 0.015, 0.34], [0, 0.008, 0]);
    for (let i = 0; i < 6; i++) {
      const x = -0.16 + (i % 3) * 0.16;
      const z = i < 3 ? -0.08 : 0.08;
      k.add(dough, new THREE.TorusGeometry(0.045, 0.025, 7, 14), [x, 0.035, z], [H, 0, 0]);
      k.add(icing, new THREE.TorusGeometry(0.045, 0.021, 7, 14), [x, 0.045, z], [H, 0, 0]);
    }
    return k.build('set:pinkOnes');
  },
  /** Two fifty-pound sacks of flour, one on the other, and a dusting of it. */
  flourSacks: () =>
    new PartKit()
      .box(0xe9e2cf, [0.62, 0.2, 0.4], [0, 0.1, 0])
      .box(0xe9e2cf, [0.6, 0.2, 0.38], [0.03, 0.3, 0.01], [0, 0.12, 0.03])
      .box(0x3f6fa8, [0.3, 0.12, 0.006], [0, 0.1, 0.202])
      .box(0x3f6fa8, [0.3, 0.12, 0.006], [0.05, 0.3, 0.203], [0, 0.12, 0.03])
      .box(0xf7f4ec, [0.8, 0.004, 0.6], [0, 0.002, 0.05], [0, 0.2, 0])
      .build('set:flourSacks'),
  /** The last box: lid up, four twisted ones in it. */
  crullerBox: () => {
    const k = new PartKit()
      .box(0xf3a6c6, [0.34, 0.07, 0.24], [0, 0.035, 0])
      .box(0xf3a6c6, [0.34, 0.24, 0.01], [0, 0.18, -0.13], [-0.25, 0, 0]);
    for (let i = 0; i < 8; i++)
      k.box(
        i % 2 ? 0xc98a3c : 0xdca458,
        [0.045, 0.035, 0.06],
        [-0.11 + (i >> 1) * 0.073, 0.085, (i % 2) * 0.07 - 0.035],
        [0, 0.6, 0],
      );
    return k.build('set:crullerBox');
  },
  /** Two paper cups from a shop: somebody has been here a while. */
  coffeeCups: () => {
    const k = new PartKit();
    for (const [x, z] of [
      [0, 0],
      [0.13, 0.06],
    ] as const)
      k.tube(0xf4f1ea, [0.042, 0.03, 0.12], [x, 0.06, z])
        .tube(0x7a4a2a, [0.041, 0.036, 0.05], [x, 0.06, z])
        .tube(0x2a2c31, [0.044, 0.044, 0.014], [x, 0.126, z]);
    return k.build('set:coffeeCups');
  },
};
