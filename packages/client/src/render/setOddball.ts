import * as THREE from 'three';
import { RIG } from '@ci/sim';
import { patch, shove, strap, type BodyFit } from './bodyFit';
import { PartKit, paint, shine } from './partKit';
import type { SetParams, SetView } from './setKit';
import { paintTexture } from './signKit';

/**
 * Props for the oddball and story calls: the bake sale, the evidence slot, the pier, the motel, the
 * flamingos, the wedding by the pond, the film set, unit thirteen. Each stands on the ground at the
 * origin facing +z; things for a table top are lifted with `off.y`.
 */
const H = Math.PI / 2;
/** `loose`: only what is on the table, standing at 0, for a table the place already has. */
const lowered = (g: THREE.Group, p: SetParams): THREE.Group => {
  if (p.loose) g.children.forEach((m) => (m.position.y -= 0.74));
  return g;
};
const WOOD = 0x8a6238;
const DARK = 0x24262c;
const PAPER = 0xf2eee2;
const STEEL = 0x9aa0a8;
const WATER = 0x9fc4d0;

/** A folding table 1.5 wide in a cloth, its top at 0.74. */
const table = (cloth: number, w = 1.5, d = 0.7): PartKit => {
  const k = new PartKit()
    .box(cloth, [w, 0.03, d], [0, 0.725, 0])
    .box(cloth, [w, 0.34, 0.012], [0, 0.555, d / 2])
    .box(cloth, [0.012, 0.34, d], [w / 2, 0.555, 0])
    .box(cloth, [0.012, 0.34, d], [-w / 2, 0.555, 0]);
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      k.tube(STEEL, [0.016, 0.016, 0.72], [x * (w / 2 - 0.08), 0.36, z * (d / 2 - 0.08)], undefined, 6);
  return k;
};
const letters = (text: string, w: number, h: number, hex = 0x20242c): THREE.Mesh => {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    // (Not MeshBasic: by day that turns into a solid sign board. Tests have no canvas: no picture.)
    new THREE.MeshLambertMaterial({
      map: typeof document === 'undefined' ? null : paintTexture(text, hex, w / h),
      transparent: true,
      depthWrite: false,
    }),
  );
  m.userData.letters = true;
  return m;
};
/** A flat puddle, lying on the floor. */
const puddle = (r: number, hex: number, opacity: number): THREE.Mesh => {
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 18).rotateX(-H),
    new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity, depthWrite: false }),
  );
  m.position.y = 0.014;
  return m;
};

/** One plastic flamingo on its wire legs, `at` with a turn. */
function bird(k: PartKit, pink: THREE.Material, x: number, y: number, z: number, turn: number): void {
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  const on = (dx: number, dy: number, dz: number): [number, number, number] => [
    x + dx * c + dz * s,
    y + dy,
    z - dx * s + dz * c,
  ];
  k.add(pink, new THREE.SphereGeometry(0.17, 5, 3).scale(0.75, 0.75, 1.25), on(0, 0.6, 0), [0, turn, 0]);
  k.add(pink, new THREE.CylinderGeometry(0.025, 0.04, 0.42, 4, 1, true), on(0, 0.82, 0.2), [0.35, turn, 0]);
  k.add(pink, new THREE.SphereGeometry(0.065, 4, 3), on(0, 1.03, 0.29));
  k.box(DARK, [0.03, 0.03, 0.09], on(0, 1.0, 0.37), [0.6, turn, 0]);
  k.box(STEEL, [0.012, 0.5, 0.012], on(0.04, 0.25, 0));
  k.box(STEEL, [0.012, 0.5, 0.012], on(-0.04, 0.25, 0));
}

/** How the flock moves: shoved together, over like dominoes, and up again (s, m). */
const FLOCK = { shove: 0.7, squeeze: 0.6, wave: 1.1, fall: 0.34, rise: 0.45, gap: 0.25, lie: 1.48 };
const smooth = (k: number) => {
  const t = Math.max(0, Math.min(1, k));
  return t * t * (3 - 2 * t);
};
function flock(n: number, w: number, d: number): SetView {
  const one = new PartKit();
  bird(one, paint(0xf06aa0, 0.22), 0, 0, 0, 0);
  const group = new THREE.Group();
  group.name = 'set:flamingoFlock';
  // Every bird is the same bird, so the whole lawn is three draws however they stand.
  const parts = (one.build('bird').children as THREE.Mesh[]).map((m) => {
    const all = new THREE.InstancedMesh(m.geometry, m.material, n);
    all.castShadow = true;
    all.receiveShadow = true;
    all.frustumCulled = false; // they move about, and it is three draws
    group.add(all);
    return all;
  });
  const cols = Math.ceil(Math.sqrt((n * w) / d));
  const rows = Math.ceil(n / cols);
  const side = Math.ceil(Math.sqrt(n));
  const spots = Array.from({ length: n }, (_, i) => ({
    x: (((i % cols) + 0.5) / cols - 0.5) * w + 0.3 * Math.sin(i * 12.7),
    z: ((Math.floor(i / cols) + 0.5) / rows - 0.5) * d + 0.25 * Math.sin(i * 7.3 + 1),
    turn: 0.6 * Math.sin(i * 3.1),
    // Shoulder to shoulder, and there is always one the wrong way round.
    tx: ((i % side) - (side - 1) / 2) * FLOCK.gap,
    tz: (Math.floor(i / side) - (Math.ceil(n / side) - 1) / 2) * FLOCK.gap * 1.15,
    tturn: i === n - Math.ceil(side / 2) ? Math.PI : 0.12 * Math.sin(i * 5.3),
  }));
  const m = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const e = new THREE.Euler();
  const size = new THREE.Vector3(1, 1, 1);
  let drawn = '';
  const update = (set: string | undefined, since: number) => {
    const s = set === 'down' || set === 'tight' ? Math.min(since, 4) : 0;
    const key = `${set}:${s}`;
    if (key === drawn) return;
    drawn = key;
    spots.forEach((b, i) => {
      let [x, z, ry, over] = [b.x, b.z, b.turn, 0];
      const q = 1 - (1 - FLOCK.squeeze) * (set === 'down' ? smooth(s / FLOCK.shove) : 1);
      const wait = (b.x / w + 0.5) * FLOCK.wave;
      if (set === 'down') {
        [x, z] = [b.x * q, b.z * q];
        const k = Math.max(0, Math.min(1, (s - FLOCK.shove - wait) / FLOCK.fall));
        over = k * k;
      } else if (set === 'tight') {
        const k = smooth((s - wait * 0.7) / FLOCK.rise);
        x = b.x * q + (b.tx - b.x * q) * k;
        z = b.z * q + (b.tz - b.z * q) * k;
        ry = b.turn + (b.tturn - b.turn) * k;
        over = 1 - k;
      }
      const lean = over * (FLOCK.lie + 0.06 * Math.sin(i * 9.1));
      // On its side it lies on its belly, not in the lawn.
      at.set(x, 0.135 * Math.sin(lean), z);
      turn.setFromEuler(e.set(0, ry + over * 0.5 * Math.sin(i * 4.7), -lean, 'ZYX'));
      m.compose(at, turn, size);
      for (const q of parts) q.setMatrixAt(i, m);
    });
    for (const q of parts) q.instanceMatrix.needsUpdate = true;
  };
  update(undefined, 0);
  return { group, update };
}

const suit = (hex: number, shirt: number, floating: boolean) => {
  const k = new PartKit()
    .box(hex, [0.5, 0.05, 0.6], [0, 0.03, 0])
    .box(hex, [0.14, 0.05, 0.55], [0.38, 0.03, 0.02], [0, 0.5, 0])
    .box(hex, [0.14, 0.05, 0.55], [-0.38, 0.03, 0.02], [0, -0.6, 0])
    .box(shirt, [0.12, 0.054, 0.26], [0, 0.034, -0.16])
    .box(hex, [0.18, 0.05, 0.8], [0.14, 0.025, 0.78], [0, 0.12, 0])
    .box(hex, [0.18, 0.05, 0.8], [-0.16, 0.025, 0.76], [0, -0.25, 0]);
  const group = k.build(`set:${floating ? 'float' : 'down'}`);
  return {
    group,
    update: (_s: string | undefined, _since: number, t: number) => {
      group.children.forEach((m) => (m.position.y = 0.012 * (1 + Math.sin(t * 1.3))));
    },
  };
};

export const ODDBALL_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** Guy's table: store cookies on foil with the price sticker still on, and a jar of dollars. */
  cookieTable: (p) => {
    const k = p.loose ? new PartKit() : table(0xb8402e, 1.2, 0.6);
    k.box(STEEL, [0.56, 0.02, 0.38], [-0.12, 0.75, 0]);
    for (let i = 0; i < 12; i++)
      k.tube(
        0xb87a3a,
        [0.05, 0.055, 0.022],
        [-0.33 + (i % 4) * 0.14, 0.77, -0.12 + Math.floor(i / 4) * 0.12],
      );
    k.box(STEEL, [0.3, 0.012, 0.36], [0.05, 0.8, -0.03], [0, 0.1, 0.25]);
    k.box(0xf08a24, [0.1, 0.03, 0.008], [-0.3, 0.755, 0.194]);
    k.tube(0xcfe0e4, [0.07, 0.07, 0.17], [0.42, 0.825, 0.02]);
    k.box(0x5a8a58, [0.08, 0.09, 0.05], [0.42, 0.89, 0.02], [0.2, 0.4, 0.2]);
    return lowered(k.build('set:cookieTable'), p);
  },
  /** Delphine's table: a cake with slices out, lemon bars, the brownies, and the cash box. */
  churchTable: (p) => {
    const k = p.loose ? new PartKit() : table(PAPER, 1.7, 0.7);
    k.tube(0xf0d8e0, [0.17, 0.17, 0.13], [-0.55, 0.81, 0.02], undefined, 16);
    k.box(0x5a3420, [0.17, 0.115, 0.015], [-0.47, 0.805, 0.03], [0, 0.4, 0]);
    k.box(STEEL, [0.42, 0.018, 0.28], [-0.08, 0.75, 0.02]);
    k.box(0xf0cc48, [0.38, 0.035, 0.24], [-0.08, 0.772, 0.02]);
    k.box(STEEL, [0.38, 0.018, 0.3], [0.38, 0.75, 0.05]);
    for (let i = 0; i < 6; i++)
      k.box(0x5a3420, [0.09, 0.045, 0.1], [0.26 + (i % 3) * 0.12, 0.78, -0.02 + Math.floor(i / 3) * 0.13]);
    k.box(0x3a7a58, [0.24, 0.12, 0.17], [0.7, 0.8, -0.02]);
    return lowered(k.build('set:churchTable'), p);
  },
  /** A handful of raisins on the grass. */
  raisins: () => {
    const k = new PartKit();
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const r = 0.05 * Math.sqrt(i);
      k.box(0x3a1c24, [0.028, 0.02, 0.022], [Math.cos(a) * r, 0.012, Math.sin(a) * r], [0, a, 0]);
    }
    return k.build('set:raisins');
  },
  /** The lobby's drop box with a leaf blower jammed in its slot. `out`: on the floor beside it. */
  evidenceSlot: () => {
    const group = new PartKit()
      .box(0x3a5a86, [0.72, 1.24, 0.46], [0, 0.62, 0])
      .box(0x1c2430, [0.56, 0.11, 0.02], [0, 0.92, 0.225])
      .box(PAPER, [0.6, 0.17, 0.012], [0, 1.1, 0.232])
      .build('set:evidenceSlot');
    const sign = letters('EVIDENCE', 0.56, 0.14);
    sign.position.set(0, 1.1, 0.24);
    const blower = new PartKit()
      .box(0xf0c020, [0.24, 0.24, 0.3], [0, 0, 0.36])
      .tube(0x24262c, [0.05, 0.065, 0.62], [0, 0, 0], [H, 0, 0])
      .box(0x24262c, [0.05, 0.05, 0.22], [0, 0.17, 0.36])
      .build('set:evidenceSlot:blower');
    blower.position.set(0, 0.92, 0.3);
    group.add(blower, sign);
    return {
      group,
      update: (set) => {
        if (set === 'out') {
          blower.position.set(0.62, 0.13, 0.35);
          blower.rotation.set(0, 0.7, 0);
        } else {
          blower.position.set(0, 0.92, 0.3);
          blower.rotation.set(0.1, 0, 0);
        }
      },
    };
  },
  /** Rod in a stand with the line over the side, bucket, a wet left shoe. `caught`: the right one. */
  pierGear: () => {
    const group = new PartKit()
      .box(0x5a4632, [0.05, 0.5, 0.05], [0, 0.25, 0.1])
      .tube(0x5a4632, [0.008, 0.016, 2.3], [0, 1.25, 0.72], [0.72, 0, 0], 6)
      .tube(STEEL, [0.04, 0.04, 0.05], [0.04, 0.62, 0.18], [0, 0, H], 10)
      .tube(0x4a7a90, [0.15, 0.12, 0.26], [0.62, 0.13, -0.1], undefined, 14)
      .box(0x5a3c28, [0.1, 0.06, 0.27], [0.62, 0.03, 0.26], [0, 0.4, 0])
      .box(0x5a3c28, [0.095, 0.08, 0.12], [0.58, 0.09, 0.17], [0, 0.4, 0])
      .build('set:pierGear');
    const line = new PartKit().box(0xdde4e8, [0.004, 1, 0.004], [0, -0.5, 0]).build('set:pierGear:line');
    line.position.set(0, 2.1, 1.48);
    const shoe = new PartKit()
      .box(0x5a3c28, [0.1, 0.27, 0.07], [0, -0.13, 0])
      .box(0x5a3c28, [0.095, 0.12, 0.11], [0, -0.05, 0.05])
      .build('set:pierGear:shoe');
    shoe.position.set(0, 1.4, 1.48);
    group.add(line, shoe);
    return {
      group,
      update: (set, since, t) => {
        const up = set === 'caught' ? Math.min(1, since / 3) : 0;
        shoe.visible = up > 0;
        shoe.position.y = 0.55 + 0.85 * up;
        line.scale.y = up ? 2.1 - shoe.position.y : 2.1;
        shoe.rotation.y = 0.6 * Math.sin(t * 2);
      },
    };
  },
  /** A low folding chair: the seat is 0.4 up. */
  foldingChair: (p) => {
    const c = Number(p.color ?? 0x3f7a5a);
    const k = new PartKit()
      .box(c, [0.46, 0.025, 0.42], [0, 0.39, 0])
      .box(c, [0.46, 0.4, 0.025], [0, 0.68, -0.24], [-0.2, 0, 0]);
    for (const s of [-1, 1]) {
      k.box(STEEL, [0.025, 0.025, 0.6], [s * 0.23, 0.2, 0], [0.72, 0, 0]);
      k.box(STEEL, [0.025, 0.025, 0.6], [s * 0.23, 0.2, 0], [-0.72, 0, 0]);
      k.box(STEEL, [0.025, 0.9, 0.025], [s * 0.23, 0.46, -0.24], [-0.2, 0, 0]);
    }
    return k.build('set:foldingChair');
  },
  /** A rented singing machine: speaker, a lit screen, and its cord going away behind it (-z). */
  singingMachine: (p) => {
    const cord = Number(p.cord ?? 1.3);
    const group = new PartKit()
      .box(0x2a1c3c, [0.46, 0.8, 0.36], [0, 0.4, 0])
      .tube(0x4a4a55, [0.15, 0.15, 0.02], [0, 0.26, 0.185], [H, 0, 0], 16)
      .box(0x2a1c3c, [0.42, 0.3, 0.06], [0, 0.95, 0.02], [-0.15, 0, 0])
      .add(shine(0x4a7af0, 1.2), new THREE.BoxGeometry(0.37, 0.24, 0.01), [0, 0.953, 0.056], [-0.15, 0, 0])
      .box(DARK, [0.02, 0.016, cord], [0.12, 0.01, -0.15 - cord / 2], [0, 0.15, 0])
      .build('set:singingMachine');
    const words = new PartKit();
    for (const [y, w] of [
      [1.0, 0.26],
      [0.95, 0.3],
      [0.9, 0.18],
    ] as const)
      words.add(shine(0xffffff, 1.4), new THREE.BoxGeometry(w, 0.018, 0.004), [0, y, 0.066], [-0.15, 0, 0]);
    const shown = words.build('set:singingMachine:words', false);
    group.add(shown);
    return { group, update: (set, _s, t) => (shown.visible = set !== 'off' && t % 2.4 > 0.3) };
  },
  /** Peach crates stacked on their side of the truth: one says it was made in Georgia. */
  peachStall: () => {
    const k = new PartKit();
    const peach = paint(0xf0924a, 0.2);
    for (const [x, y, z] of [
      [-0.62, 0, 0],
      [0, 0, 0],
      [0.62, 0, 0],
      [-0.31, 0.34, -0.02],
      [0.31, 0.34, -0.02],
    ] as const) {
      k.box(0xc09a62, [0.58, 0.3, 0.4], [x, y + 0.15, z]);
      k.box(0x8a6a3c, [0.585, 0.02, 0.405], [x, y + 0.2, z]);
      if (y > 0 || x > 0.5)
        for (let i = 0; i < 8; i++)
          k.add(peach, new THREE.IcosahedronGeometry(0.075, 1), [
            x - 0.2 + (i % 4) * 0.135,
            y + 0.33,
            z - 0.09 + Math.floor(i / 4) * 0.17,
          ]);
    }
    k.box(PAPER, [1.1, 0.34, 0.025], [0, 0.94, -0.15]);
    k.box(0x8a6a3c, [0.04, 0.36, 0.03], [0.48, 0.7, -0.17]);
    k.box(0x8a6a3c, [0.04, 0.36, 0.03], [-0.48, 0.7, -0.17]);
    const g = k.build('set:peachStall');
    const local = letters('LOCAL PEACHES', 1.0, 0.24, 0x7a2a1c);
    local.position.set(0, 0.94, -0.13);
    const stamp = letters('GEORGIA', 0.42, 0.1, 0x3a2a1a);
    stamp.position.set(0, 0.08, 0.206);
    g.add(local, stamp);
    return g;
  },
  /**
   * `n` flamingos over `w` by `d` metres of lawn, all facing more or less the street (+z). `down`: shoved together,
   * and over they go, one after the other. `tight`: stood up again shoulder to shoulder, as one ornament.
   */
  flamingoFlock: (p) => flock(Math.min(42, Number(p.n ?? 40)), Number(p.w ?? 7), Number(p.d ?? 4)),
  /** The president's file, shut, with her pen on it. */
  hoaFile: () =>
    new PartKit()
      .box(0xe8c878, [0.32, 0.006, 0.24], [0, 0.003, 0])
      .box(PAPER, [0.3, 0.018, 0.225], [0.004, 0.015, 0])
      .box(0xe8c878, [0.32, 0.006, 0.24], [0, 0.027, 0], [0, 0.04, 0])
      .box(0xe890a8, [0.16, 0.003, 0.06], [-0.03, 0.0315, -0.03])
      .tube(DARK, [0.006, 0.006, 0.15], [0.07, 0.037, 0.05], [H, 0.7, 0], 6)
      .build('set:hoaFile'),
  /** A coir doormat with something rude on it, for whoever comes to the door. */
  rudeMat: () => {
    const g = new PartKit()
      .box(0x9a7446, [0.76, 0.024, 0.46], [0, 0.012, 0])
      .box(0x3a2a1c, [0.72, 0.004, 0.42], [0, 0.025, 0])
      .box(0xb08a58, [0.68, 0.005, 0.38], [0, 0.026, 0])
      .build('set:rudeMat');
    const words = letters('COME BACK\nWITH A WARRANT', 0.64, 0.34, 0x2a1c12);
    words.rotation.x = -H;
    words.position.y = 0.031;
    g.add(words);
    return g;
  },
  /** One flamingo, standing by itself: on a roof, by a mailbox, or in the back of a car. */
  flamingo: () => {
    const k = new PartKit();
    bird(k, paint(0xf06aa0, 0.22), 0, 0, 0, 0);
    return k.build('set:flamingo');
  },
  /** His wedding suit, face down in the pond. */
  floatingSuit: () => suit(0x2c3040, PAPER, true),
  floatingJeans: () => {
    const group = new PartKit()
      .box(0x3f5f94, [0.42, 0.05, 0.24], [0, 0.03, 0])
      .box(0x3f5f94, [0.18, 0.05, 0.72], [0.13, 0.028, 0.44], [0, 0.18, 0])
      .box(0x3f5f94, [0.18, 0.05, 0.72], [-0.14, 0.028, 0.43], [0, -0.3, 0])
      .add(paint(0x7a5a3a), new THREE.SphereGeometry(0.13, 8, 5).scale(0.8, 0.7, 1.3), [0, 0.12, 0.05])
      .add(paint(0x7a5a3a), new THREE.SphereGeometry(0.065, 7, 5), [0, 0.25, 0.19])
      .box(0xf0a030, [0.05, 0.02, 0.07], [0, 0.24, 0.26])
      .build('set:floatingJeans');
    return {
      group,
      update: (_s, _i, t) => group.children.forEach((m) => (m.position.y = 0.01 + 0.01 * Math.sin(t * 1.3))),
    };
  },
  /** The duck ramp: a sanded board from the water up over the kerb (+z is up onto the grass). */
  duckRamp: () =>
    new PartKit()
      .box(WOOD, [0.42, 0.03, 1.1], [0, 0.17, 0], [-0.24, 0, 0])
      .box(0xc09a62, [0.42, 0.012, 0.03], [0, 0.13, -0.3], [-0.24, 0, 0])
      .box(0xc09a62, [0.42, 0.012, 0.03], [0, 0.2, 0], [-0.24, 0, 0])
      .box(0xc09a62, [0.42, 0.012, 0.03], [0, 0.275, 0.3], [-0.24, 0, 0])
      .box(0x6a6e74, [0.3, 0.28, 0.12], [0, 0.14, 0.44])
      .box(0x6a6e74, [0.2, 0.04, 0.1], [0, 0.02, -0.45])
      .build('set:duckRamp'),
  /** An arch of flowers and two rows of white chairs, waiting for noon. */
  weddingArch: () => {
    const k = new PartKit();
    for (const s of [-1, 1]) k.box(PAPER, [0.08, 2.1, 0.08], [s * 0.8, 1.05, 0]);
    k.box(PAPER, [1.7, 0.08, 0.08], [0, 2.12, 0]);
    for (let i = 0; i < 15; i++) {
      const x = -0.85 + (i / 14) * 1.7;
      k.add(paint(i % 2 ? 0xf0a8c0 : 0xf6e8b0), new THREE.IcosahedronGeometry(0.11, 0), [
        x,
        2.16 + 0.05 * Math.sin(i * 2),
        0.04 * Math.cos(i * 3),
      ]);
    }
    for (let r = 0; r < 2; r++)
      for (const x of [-1.5, -0.95, 0.95, 1.5]) {
        const z = 1.7 + r * 0.9;
        k.box(PAPER, [0.4, 0.03, 0.38], [x, 0.42, z]);
        k.box(PAPER, [0.4, 0.42, 0.03], [x, 0.66, z + 0.19]);
        for (const dx of [-0.17, 0.17]) k.box(PAPER, [0.03, 0.42, 0.34], [x + dx, 0.21, z]);
      }
    return k.build('set:weddingArch');
  },
  /** An empty bottle of wine, standing up. */
  wineBottle: () =>
    new PartKit()
      .tube(0x2c4a30, [0.04, 0.042, 0.2], [0, 0.1, 0])
      .tube(0x2c4a30, [0.014, 0.036, 0.06], [0, 0.23, 0])
      .tube(0x2c4a30, [0.014, 0.014, 0.07], [0, 0.29, 0])
      .tube(PAPER, [0.0425, 0.0435, 0.09], [0, 0.1, 0])
      .build('set:wineBottle'),
  /** Water coming out over a carpet: `more`, then `lots`. */
  wetCarpet: () => {
    const group = new THREE.Group();
    group.name = 'set:wetCarpet';
    const wet = puddle(1, 0x24404a, 0.5);
    const shineOn = puddle(0.62, WATER, 0.35);
    shineOn.position.y = 0.018;
    group.add(wet, shineOn);
    let size = 0.35;
    return {
      group,
      update: (set, since) => {
        const from = set === 'lots' ? 0.75 : 0.35;
        const to = set === 'lots' ? 1.35 : set === 'more' ? 0.75 : 0.35;
        size = from + (to - from) * Math.min(1, since / 5);
        wet.scale.set(size, 1, size);
        shineOn.scale.set(size, 1, size);
      },
    };
  },
  /** A sink that came off the wall, on its side, with its pipe and some pink gum. */
  brokenSink: () =>
    new PartKit()
      .box(0xf0f0ec, [0.5, 0.16, 0.4], [0, 0.24, 0], [0, 0.3, 1.2])
      .box(0xc4c8cc, [0.36, 0.02, 0.28], [-0.08, 0.27, 0], [0, 0.3, 1.2])
      .tube(STEEL, [0.025, 0.025, 0.4], [0.35, 0.03, 0.12], [H, 0, 0.8])
      .box(0xf08ab0, [0.12, 0.03, 0.05], [0.1, 0.02, 0.26], [0, 0.6, 0])
      .build('set:brokenSink'),
  /** Forty-one nights: a tall house plant called Linda, a heap of mail, and three cardboard boxes. */
  lindaAndMail: () => {
    const k = new PartKit().tube(0xb8603a, [0.17, 0.13, 0.26], [0, 0.13, 0], undefined, 14);
    k.tube(0x5a4632, [0.02, 0.025, 0.5], [0, 0.5, 0]);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const up = 0.45 + i * 0.055;
      k.box(
        0x3f8a48,
        [0.1, 0.012, 0.36],
        [Math.sin(a) * 0.17, up, Math.cos(a) * 0.17],
        [-0.5 + 0.05 * i, a, 0],
      );
    }
    k.box(0xb08a58, [0.42, 0.3, 0.34], [0.5, 0.15, -0.02], [0, 0.2, 0]);
    for (let i = 0; i < 9; i++)
      k.box(
        PAPER,
        [0.22, 0.008, 0.11],
        [0.48 + 0.05 * Math.sin(i * 3), 0.306 + i * 0.008, 0.03 * Math.cos(i * 2)],
        [0, i * 0.9, 0],
      );
    return k.build('set:lindaAndMail');
  },
  /** Corn syrup, a lot of it, on a motel floor. */
  cornSyrup: () => {
    const g = new THREE.Group();
    g.name = 'set:cornSyrup';
    for (const [x, z, r] of [
      [0, 0, 0.62],
      [0.5, 0.3, 0.3],
      [-0.42, 0.42, 0.24],
      [-0.7, -0.1, 0.1],
      [0.8, -0.1, 0.12],
    ] as const) {
      const p = puddle(r, 0xa01420, 0.92);
      p.position.set(x, 0.014, z);
      g.add(p);
    }
    return g;
  },
  /** A film student's camera on a tripod, its red light on, until it is set `off`. */
  tripodCamera: () => {
    const k = new PartKit();
    for (let i = 0; i < 3; i++) {
      const a = i * ((2 * Math.PI) / 3) + 0.5;
      k.box(DARK, [0.025, 1.15, 0.025], [Math.sin(a) * 0.2, 0.56, Math.cos(a) * 0.2], [-0.35, a, 0]);
    }
    k.box(0x34363e, [0.16, 0.15, 0.3], [0, 1.2, 0])
      .tube(DARK, [0.055, 0.065, 0.12], [0, 1.2, 0.2], [H, 0, 0], 12)
      .tube(0x34363e, [0.05, 0.05, 0.06], [0, 1.31, -0.05], [H, 0, 0], 10);
    const group = k.build('set:tripodCamera');
    const dot = new PartKit()
      .add(shine(0xff2020, 2.5), new THREE.SphereGeometry(0.018, 8, 6), [0.05, 1.25, 0.155])
      .build('set:tripodCamera:dot', false);
    group.add(dot);
    return { group, update: (set) => (dot.visible = set !== 'off') };
  },
  /** Someone's whole home: the light rug, a lamp that is on, soup on a hot plate, the orange cord. */
  unitHome: () => {
    const k = new PartKit()
      .box(0xd8cbb0, [2.2, 0.018, 1.7], [0, 0.009, 0])
      .box(WOOD, [0.45, 0.42, 0.4], [0.85, 0.23, -0.4])
      .tube(DARK, [0.06, 0.09, 0.3], [0.85, 0.58, -0.4])
      .add(shine(0xffd890, 1.4), new THREE.CylinderGeometry(0.09, 0.17, 0.2, 12), [0.85, 0.82, -0.4])
      .box(DARK, [0.3, 0.06, 0.26], [-0.85, 0.05, -0.35])
      .tube(STEEL, [0.12, 0.11, 0.13], [-0.85, 0.145, -0.35], undefined, 14)
      .box(0xf07818, [0.02, 0.016, 1.5], [1.2, 0.026, 0.4], [0, 0.25, 0]);
    return k.build('set:unitHome');
  },
  /** A soft old armchair, seat at 0.42. */
  armchair: (p) => {
    const c = Number(p.color ?? 0x7a4a3a);
    return new PartKit()
      .box(c, [0.66, 0.26, 0.6], [0, 0.29, 0.02])
      .box(c, [0.8, 0.62, 0.18], [0, 0.62, -0.32], [-0.12, 0, 0])
      .box(c, [0.14, 0.46, 0.66], [0.4, 0.37, 0.02])
      .box(c, [0.14, 0.46, 0.66], [-0.4, 0.37, 0.02])
      .box(DARK, [0.72, 0.1, 0.56], [0, 0.08, 0])
      .build('set:armchair');
  },
  /** Four full beers for a table top: the friends who went home. */
  fourBeers: () => {
    const k = new PartKit();
    for (const [x, z] of [
      [-0.28, -0.14],
      [0.26, -0.16],
      [-0.22, 0.17],
      [0.29, 0.14],
    ] as const) {
      k.tube(0xe0a030, [0.042, 0.036, 0.13], [x, 0.065, z], undefined, 12);
      k.tube(0xf8f4e8, [0.043, 0.042, 0.025], [x, 0.14, z], undefined, 12);
    }
    return k.build('set:fourBeers');
  },
  /** The party's cake table: a sheet cake with a piece out, cups, and a banner across the front. */
  leaveCake: () => {
    const k = table(0x2f4a86, 1.5, 0.65);
    k.box(PAPER, [0.7, 0.1, 0.42], [-0.25, 0.79, 0]);
    k.box(0x5a3420, [0.14, 0.09, 0.14], [0.03, 0.788, 0.16]);
    for (let i = 0; i < 7; i++)
      k.tube(0xc8322a, [0.042, 0.03, 0.11], [0.32 + (i % 3) * 0.12, 0.795, -0.16 + Math.floor(i / 3) * 0.14]);
    const g = k.build('set:leaveCake');
    const banner = letters('HAPPY LEAVE', 1.3, 0.26, 0xf6e27a);
    banner.position.set(0, 0.56, 0.36);
    g.add(banner);
    return g;
  },
  /** For the booth table: a shut laptop and a phone lying face up. */
  laptopAndPhone: () =>
    new PartKit()
      .box(0x8a9098, [0.34, 0.022, 0.24], [0, 0.011, 0])
      .box(DARK, [0.075, 0.012, 0.15], [0.29, 0.006, 0.02], [0, 0.3, 0])
      .add(shine(0x9ac4f0, 0.8), new THREE.BoxGeometry(0.062, 0.003, 0.13), [0.29, 0.0135, 0.02], [0, 0.3, 0])
      .build('set:laptopAndPhone'),
  /** A sheet of paper with a few words on it: taped to a wall (lift it), or lying `flat`. */
  doorNote: (p) => {
    const lines = String(p.text ?? 'NOTICE').split('\n');
    const g = new PartKit().box(PAPER, [0.36, 0.28, 0.008], [0, 0.14, 0]).build('set:doorNote');
    lines.forEach((l, i) => {
      const h = Math.min(0.1, 0.24 / lines.length);
      const m = letters(l, 0.32, h);
      m.position.set(0, 0.14 + ((lines.length - 1) / 2 - i) * h, 0.006);
      g.add(m);
    });
    if (!p.flat) return g;
    g.children.forEach((m) => {
      m.rotation.x = -H;
      m.position.set(0, m.position.z + 0.004, 0.14 - m.position.y);
    });
    return new THREE.Group().add(g);
  },
  /** Mr. Fogg's binder, four hundred and one complaints thick, shut, with tabs. */
  bigBinder: () => {
    const k = new PartKit()
      .box(0x1f3a5a, [0.32, 0.012, 0.36], [0, 0.006, 0])
      .box(PAPER, [0.29, 0.13, 0.33], [0.005, 0.077, 0])
      .box(0x1f3a5a, [0.32, 0.012, 0.36], [0, 0.15, 0]);
    k.box(0x1f3a5a, [0.014, 0.156, 0.36], [-0.16, 0.078, 0]);
    for (let i = 0; i < 6; i++)
      k.box([0xd84a3a, 0xf0c020][i % 2]!, [0.03, 0.018, 0.035], [0.16, 0.03 + i * 0.019, -0.14 + i * 0.055]);
    return k.build('set:bigBinder');
  },
};

/** For a hand, resting on its base at the origin. */
export const ODDBALL_HOLDS: Record<string, () => THREE.Group> = {
  mic: () =>
    new PartKit()
      .tube(DARK, [0.026, 0.02, 0.17], [0, 0.085, 0])
      .add(paint(0xb8bcc8, 0.3), new THREE.SphereGeometry(0.038, 10, 8), [0, 0.195, 0])
      .build('hold:mic'),
  cookie: () =>
    new PartKit()
      .tube(0xb87a3a, [0.07, 0.07, 0.022], [0, 0.07, 0], [H, 0, 0], 14)
      .box(0x3a2010, [0.018, 0.018, 0.026], [0.02, 0.09, 0])
      .box(0x3a2010, [0.018, 0.018, 0.026], [-0.025, 0.06, 0])
      .box(0x3a2010, [0.018, 0.018, 0.026], [0.015, 0.045, 0])
      .build('hold:cookie'),
  /** A bag's worth of evidence, with a bite out of it. */
  peach: () =>
    new PartKit()
      .add(paint(0xf0924a, 0.2), new THREE.IcosahedronGeometry(0.055, 1), [0, 0.055, 0])
      .add(paint(0xf6d08a, 0.2), new THREE.IcosahedronGeometry(0.03, 1), [0.035, 0.07, 0.02])
      .build('hold:peach'),
  /** The cup he brought from home. It is a bowl. */
  hugeMug: () =>
    new PartKit()
      .tube(0xe8e2d0, [0.12, 0.1, 0.19], [0, 0.095, 0], undefined, 16)
      .tube(0x3a2010, [0.108, 0.108, 0.006], [0, 0.189, 0], undefined, 16)
      .box(0xe8e2d0, [0.09, 0.024, 0.03], [0.15, 0.165, 0])
      .box(0xe8e2d0, [0.09, 0.024, 0.03], [0.15, 0.025, 0])
      .tube(0xe8e2d0, [0.017, 0.017, 0.164], [0.19, 0.095, 0], undefined, 10)
      .build('hold:hugeMug'),
  laundryBag: () =>
    new PartKit()
      .add(paint(0x4a78a8), new THREE.SphereGeometry(0.24, 10, 8).scale(1, 1.15, 0.85), [0, 0.27, 0])
      .tube(0x4a78a8, [0.09, 0.05, 0.1], [0, 0.57, 0])
      .box(PAPER, [0.16, 0.08, 0.01], [0, 0.28, 0.205])
      .box(0x3f8a48, [0.1, 0.06, 0.05], [0.03, 0.62, 0.02], [0, 0.3, 0.4])
      .build('hold:laundryBag'),
};

/** Worn round the neck: Dutch's brace, for a back that is broken on paper. */
/** A foam collar, in the neck's space: a stiff ring that sits on whatever collar and shoulders are there. */
export const neckBrace = (fit: BodyFit): THREE.Group => {
  const [r, y, h] = [0.165, 0.035, 0.13];
  const spots = Array.from({ length: 16 }, (_, i) => (i / 16) * Math.PI * 2);
  const ring = new THREE.CylinderGeometry(r - 0.01, r + 0.005, h, 32, 5).translate(0, y, 0.01);
  // The same way out all the way up at each side, or it would drape like a scarf.
  const outAt = spots.map((a) =>
    shove(
      fit,
      [-0.4, -0.2, 0, 0.2, 0.4].map((k) => [Math.sin(a) * r, y + k * h, Math.cos(a) * r + 0.01] as const),
      [Math.sin(a), 0, Math.cos(a)],
      0.008,
    ),
  );
  const at = (a: number) => {
    const f = ((a / (Math.PI * 2) + 1) % 1) * 16;
    const i = Math.floor(f);
    return Math.min(0.08, outAt[i % 16]! + (outAt[(i + 1) % 16]! - outAt[i % 16]!) * (f - i));
  };
  const p = ring.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i) - 0.01];
    if (Math.hypot(x, z) < 0.01) continue;
    const a = Math.atan2(x, z);
    p.setX(i, x + Math.sin(a) * at(a));
    p.setZ(i, z + 0.01 + Math.cos(a) * at(a));
  }
  ring.computeVertexNormals();
  return new PartKit()
    .add(paint(PAPER), ring, [0, 0, 0])
    .box(0x9ab4d0, [0.1, 0.03, 0.02], [0, y, r + 0.01 + at(0)])
    .build('wear:neckBrace');
};
/** A work badge on a cord, in the chest's space: the cord lies on the body, the badge hangs in front of it. */
export const lanyard = (fit: BodyFit): THREE.Group => {
  const y = RIG.neckY;
  const out = shove(fit, patch(0, y - 0.34, 0.2, 0.11, 0.14), [0, 0, 1], 0.012);
  const k = new PartKit();
  for (const s of [-1, 1])
    k.add(
      paint(0x2f5aa0),
      strap(fit, [0.018, 0.34, 0.012], [s * 0.055, y - 0.13, 0.19], [-0.1, 0, s * 0.32]),
      [0, 0, 0],
    );
  return k
    .box(PAPER, [0.11, 0.14, 0.012], [0, y - 0.34, 0.206 + out])
    .box(0xd9a07a, [0.045, 0.05, 0.014], [0, y - 0.325, 0.208 + out])
    .build('wear:lanyard');
};
