import * as THREE from 'three';
import { patch, shove, strap, type BodyFit } from './bodyFit';
import { LIQUID, liquidMaterial, splashBlobs } from './liquid';
import { paint, PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';
import { cloud } from './smokePuffs';
import { toonUnique } from './style';

/**
 * The bank heist at the Petty Cash Credit Union: the safe on its ten minute delay, the bag whose dye
 * pack goes off, the queue ropes, and the three disguises out of one party bag. Pieces stand on the
 * ground at the origin and face +z; worn things sit in the neck joint's own space.
 */
const H = Math.PI / 2;
const STEEL = 0x8b939c;
const DARK = 0x3a4048;
const BRASS = 0xc9a24a;
const WOOL = 0xf4f1e8;
const DYE = LIQUID.dye.air;

const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 87.3 + k * 191.9) * 43758.5453;
  return v - Math.floor(v);
};

/** Which bars of a clock digit are lit: top, upper left, upper right, middle, lower left, lower right, bottom. */
const DIGITS = [
  '1110111',
  '0010010',
  '1011101',
  '1011011',
  '0111010',
  '1101011',
  '1101111',
  '1010010',
  '1111111',
  '1111011',
];
const BARS: readonly [number, number, boolean][] = [
  [0, 0.05, true],
  [-0.026, 0.026, false],
  [0.026, 0.026, false],
  [0, 0, true],
  [-0.026, -0.026, false],
  [0.026, -0.026, false],
  [0, -0.05, true],
];

/** A red clock, `m:ss`, that is only redrawn when the second changes. */
function clock(): { group: THREE.Group; show(s: number): void } {
  const group = new THREE.Group();
  // Every bar that is lit is one box of a single draw.
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.006), shine(0xff3b28, 2.4), 23);
  bars.castShadow = bars.receiveShadow = false;
  bars.frustumCulled = false;
  group.add(bars);
  const m4 = new THREE.Matrix4();
  let was = -1;
  return {
    group,
    show(s) {
      const n = Math.max(0, Math.min(599, Math.ceil(s)));
      if (n === was) return;
      was = n;
      let i = 0;
      const put = (x: number, y: number, w: number, h: number) =>
        bars.setMatrixAt(i++, m4.makeScale(w, h, 1).setPosition(x, y, 0));
      for (const y of [-0.022, 0.022]) put(-0.04, y, 0.012, 0.012);
      [Math.floor(n / 60), Math.floor((n % 60) / 10), n % 10].forEach((d, k) =>
        BARS.forEach(([bx, by, across], b) => {
          if (DIGITS[d]![b] === '1')
            put([-0.105, 0.03, 0.115][k]! + bx, by, across ? 0.044 : 0.011, across ? 0.011 : 0.044);
        }),
      );
      bars.count = i;
      bars.instanceMatrix.needsUpdate = true;
    },
  };
}

/** What is in the safe: six rolls of pennies, a stapler and somebody's lunch. */
function insides(k: PartKit): PartKit {
  k.box(0x20242a, [1.3, 1.5, 0.04], [0, 0.95, -0.42]);
  for (const y of [0.55, 0.95, 1.35]) k.box(0x5c646d, [1.3, 0.03, 0.72], [0, y, -0.05]);
  for (let i = 0; i < 6; i++)
    k.tube(
      0xb06a3a,
      [0.028, 0.028, 0.11],
      [-0.36 + (i % 3) * 0.075, 1.0 + Math.floor(i / 3) * 0.056, 0.12],
      [H, 0, 0],
      8,
    );
  // The sandwich, in its bag, with a name on it.
  k.box(0xe9dcb8, [0.2, 0.07, 0.16], [0.28, 1.4, 0.12], [0, 0.3, 0]);
  k.box(0x7fae4a, [0.205, 0.014, 0.165], [0.28, 1.4, 0.12], [0, 0.3, 0]);
  k.box(0xf6f0a0, [0.09, 0.004, 0.07], [0.28, 1.438, 0.12], [0, 0.3, 0]);
  return k.box(0xb02a22, [0.16, 0.05, 0.05], [0.3, 0.59, 0.12], [0, -0.4, 0]);
}

/** Dye smoke, shared by every bag: solid lumpy puffs like all the smoke in the game, in the dye's colour. */
let smoke: THREE.Material | null = null;
const smokeMat = () =>
  (smoke ??= toonUnique({ color: 0xe8415c, raw: true, smooth: true, emissive: 0x4a0a16 }));
let wetMat: THREE.Material | null = null;
const dyeWet = () => (wetMat ??= liquidMaterial(LIQUID.dye.pool));
const BURST = 11;
/** The splash it leaves: one big blob and what flew off it. x, z, size. */
const STAIN = [
  [0, 0, 0.8],
  [0.95, 0.2, 0.2],
  [-0.85, 0.6, 0.15],
  [-0.55, -0.85, 0.24],
  [0.6, 0.95, 0.12],
] as const;

const NYLON = 0x18181a;
const WEB = 0x34353a;
/** A strapped bundle of bills. */
const bundle = (
  k: PartKit,
  at: readonly [number, number, number],
  rot: readonly [number, number, number] = [0, 0, 0],
  hex = 0x7fa36a,
) => {
  k.box(hex, [0.15, 0.035, 0.07], at, rot);
  k.box(hex === DYE ? 0xb8203c : 0xf0e8cc, [0.03, 0.037, 0.072], at, rot);
};
/** A duffel bag lying along x, its middle at the origin: `fat` is how full it is (0 to 1). */
function duffel(k: PartKit, fat: number, open: boolean, hex = NYLON, web = WEB): PartKit {
  const r = 0.125 + 0.065 * fat;
  const long = 0.56 + 0.08 * fat;
  const body = new THREE.CapsuleGeometry(r, long - r, 5, 14).rotateZ(H).scale(1, 0.92, 1);
  const p = body.attributes.position!;
  // It sags between its straps, and more the emptier it is.
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [p.getX(i), p.getY(i)];
    if (y > 0) p.setY(i, y * (1 - (0.4 - 0.32 * fat) * (0.6 + 0.4 * Math.cos(x * 21))));
  }
  body.computeVertexNormals();
  k.add(paint(hex), body, [0, 0, 0]);
  for (const s of [-1, 1]) {
    const band = new THREE.TorusGeometry(r + 0.004, 0.011, 5, 20).rotateY(H).scale(1.6, 0.92, 1);
    k.add(paint(web), band, [s * long * 0.21, 0, 0]);
    k.box(web, [0.03, 0.1, 0.075], [s * (long / 2 + 0.035 * fat), 0.005, 0]);
  }
  if (!open) k.box(0x9aa0a8, [long * 0.8, 0.008, 0.012], [0, r * 0.9 * (0.72 + 0.26 * fat), 0]);
  return k;
}
/** On his back, slung across from the right shoulder. In the spine's space. */
const onBack = (fit: BodyFit, name: string, fat: number, hex?: number, web?: number): THREE.Group => {
  const r = 0.125 + 0.065 * fat;
  const tilt = 0.42;
  const spots = [0.2, 0, -0.2].flatMap((x) => patch(x, 0.24 - x * 0.45, -0.15, 0.1, 0.2));
  const z = -0.15 - shove(fit, spots, [0, 0, -1]) - r;
  const bag = duffel(new PartKit(), fat, fat < 0.9, hex, web);
  if (fat >= 0.9) {
    // It would not zip.
    const cash = hex === undefined ? undefined : DYE;
    bundle(bag, [-0.07, r * 0.92, -0.02], [0.3, 0.5, 0.35], cash);
    bundle(bag, [0.08, r * 0.95, -0.01], [-0.2, -0.4, 0.2], cash);
    bundle(bag, [0.0, r * 1.02, 0.02], [0.1, 1.2, -0.3], cash);
  }
  const g = bag.build(name);
  const lie = new THREE.Group();
  while (g.children.length) lie.add(g.children[0]!);
  lie.position.set(0, 0.25, z);
  lie.rotation.set(0, 0, -tilt);
  g.add(lie);
  const w = web ?? WEB;
  const k = new PartKit();
  // Up over the right shoulder and down across the chest to the left hip.
  k.add(paint(w), strap(fit, [0.05, 0.66, 0.014], [0.01, 0.28, 0.15], [0, 0, 0.56]), [0, 0, 0]);
  k.add(paint(w), strap(fit, [0.05, 0.3, 0.014], [-0.11, 0.46, -0.15], [0, 0, -0.5]), [0, 0, 0]);
  k.add(paint(w), strap(fit, [0.05, 0.014, 0.24], [-0.165, 0.56, 0], [0, 0, 0.2]), [0, 0, 0]);
  k.box(0x9aa0a8, [0.06, 0.05, 0.012], [0.02, 0.3, 0.17 + shove(fit, [[0.02, 0.3, 0.17]], [0, 0, 1], 0.02)], [0, 0, 0.56]);
  for (const m of [...k.build('strap').children]) g.add(m);
  return g;
};
export const DUFFEL_WEARS = {
  /** A black duffel across the back, nothing in it yet. */
  duffel: { on: 'spine' as const, make: (fit: BodyFit) => onBack(fit, 'wear:duffel', 0.45) },
  /** So full it does not close. */
  duffelFull: { on: 'spine' as const, make: (fit: BodyFit) => onBack(fit, 'wear:duffelFull', 1) },
  /** After the dye pack. */
  duffelRed: {
    on: 'spine' as const,
    make: (fit: BodyFit) => onBack(fit, 'wear:duffelRed', 1, 0x8c1a30, 0xb8203c),
  },
};

export const BANK_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /**
   * A bank safe as tall as a man, with its time delay counting down over the door. `from` is where the clock
   * starts, in seconds, when a scene sets it to `count`; `open` swings the door on what is really in there.
   */
  bankSafe: (p) => {
    const from = typeof p.from === 'number' ? p.from : 240;
    const k = new PartKit();
    // A shell with no front, so there is an inside to be let down by.
    k.box(DARK, [1.6, 0.16, 1.0], [0, 0.08, 0]);
    k.box(STEEL, [1.6, 0.36, 1.0], [0, 1.93, 0]);
    for (const s of [-1, 1]) k.box(STEEL, [0.14, 1.62, 1.0], [s * 0.73, 0.96, 0]);
    k.box(STEEL, [1.6, 1.8, 0.08], [0, 1.0, -0.46]);
    k.box(0x14161a, [0.44, 0.19, 0.03], [0.3, 1.93, 0.51]);
    insides(k);
    const group = k.bake('set:bankSafe');
    const dial = clock();
    dial.group.position.set(0.3, 1.93, 0.53);
    group.add(dial.group);
    const d = new PartKit();
    // The door, built from its hinge on the left.
    d.box(0x9aa2ab, [1.32, 1.6, 0.12], [0.66, 0.96, 0]);
    d.box(DARK, [1.14, 1.42, 0.02], [0.66, 0.96, 0.065]);
    d.box(0x9aa2ab, [1.08, 1.36, 0.02], [0.66, 0.96, 0.07]);
    d.add(paint(BRASS, 0.3), new THREE.TorusGeometry(0.17, 0.018, 6, 20), [0.72, 1.0, 0.16]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      d.tube(
        BRASS,
        [0.013, 0.013, 0.2],
        [0.72 + Math.sin(a) * 0.1, 1.0 + Math.cos(a) * 0.1, 0.16],
        [0, 0, -a],
        6,
      );
    }
    d.tube(BRASS, [0.045, 0.045, 0.1], [0.72, 1.0, 0.13], [H, 0, 0], 12);
    d.tube(0x14161a, [0.06, 0.06, 0.03], [0.36, 1.32, 0.09], [H, 0, 0], 14);
    // The bolts along its edge, seen once it is open.
    for (const y of [0.45, 0.8, 1.15, 1.5])
      d.tube(0xd4d9de, [0.032, 0.032, 0.09], [1.34, y, -0.01], [0, 0, H], 8);
    const door = d.bake('set:bankSafe:door');
    door.position.set(-0.66, 0, 0.47);
    group.add(door);
    return {
      group,
      update: (set, since) => {
        const open = set === 'open';
        door.rotation.y = open ? -1.9 * Math.min(1, since / 1.8) ** 0.7 : 0;
        dial.show(open ? 0 : set === 'count' ? Math.max(1, from - since) : from);
      },
    };
  },
  /** Two posts and the velvet rope between them, `len` metres along x. */
  queueRope: (p) => {
    const len = typeof p.len === 'number' ? p.len : 1.6;
    const k = new PartKit();
    for (const s of [-1, 1]) {
      const x = (s * len) / 2;
      k.tube(BRASS, [0.15, 0.16, 0.03], [x, 0.015, 0], [0, 0, 0], 16);
      k.tube(BRASS, [0.022, 0.022, 0.9], [x, 0.47, 0], [0, 0, 0], 8);
      k.add(paint(BRASS, 0.3), new THREE.SphereGeometry(0.042, 10, 8), [x, 0.95, 0]);
    }
    const sag = new THREE.CatmullRomCurve3(
      [0, 0.25, 0.5, 0.75, 1].map(
        (u) => new THREE.Vector3((u - 0.5) * len, 0.84 - 0.2 * Math.sin(Math.PI * u), 0),
      ),
    );
    k.add(paint(0x8a1c2c, 0.25), new THREE.TubeGeometry(sag, 12, 0.026, 6), [0, 0, 0]);
    return k.build('set:queueRope');
  },
  /** A duffel bag on the floor with its mouth open, full of cash. Set to `burst` the dye pack in it goes off; `red` is how it stays. */
  dyeBag: () => {
    const make = (red: boolean, name: string) => {
      const k = duffel(new PartKit(), 1, true, red ? 0x8c1a30 : NYLON, red ? 0xb8203c : WEB);
      // The open mouth, and what is in it.
      k.add(paint(0x101114), new THREE.SphereGeometry(0.5, 16, 8).scale(0.4, 0.05, 0.2), [0, 0.142, 0]);
      for (let i = 0; i < 9; i++)
        bundle(
          k,
          [((i % 3) - 1) * 0.12, 0.16 + (i > 5 ? 0.034 : 0), (Math.floor(i / 3) % 2) * 0.09 - 0.045],
          [(rnd(i, 1) - 0.5) * 0.5, (rnd(i, 2) - 0.5) * 1.2, (rnd(i, 3) - 0.5) * 0.5],
          red ? DYE : undefined,
        );
      const g = k.bake(name);
      g.scale.setScalar(1.3);
      g.position.y = 0.2;
      return g;
    };
    const clean = make(false, 'set:dyeBag');
    const red = make(true, 'set:dyeBag:red');
    const blobs = splashBlobs();
    const wet = new PartKit();
    STAIN.forEach(([x, z, r], i) =>
      wet.add(dyeWet(), blobs[i % blobs.length]!.clone().scale(r, r, 1), [x, 0.012, z], [-H, i, 0]),
    );
    const stain = wet.build('set:dyeBag:stain', false);
    const cloudMesh = new THREE.InstancedMesh(cloud(), smokeMat(), BURST);
    cloudMesh.castShadow = cloudMesh.receiveShadow = false;
    cloudMesh.frustumCulled = false;
    cloudMesh.count = 0;
    const [p, turn, size, up] = [
      new THREE.Vector3(),
      new THREE.Quaternion(),
      new THREE.Vector3(),
      new THREE.Vector3(0, 1, 0),
    ];
    const m4 = new THREE.Matrix4();
    red.visible = stain.visible = false;
    const group = new THREE.Group();
    group.add(clean, red, stain, cloudMesh);
    return {
      group,
      update: (set, since) => {
        const gone = set === 'burst' || set === 'red';
        clean.visible = !gone;
        red.visible = stain.visible = gone;
        const life = 7;
        cloudMesh.count = set === 'burst' && since < life ? BURST : 0;
        for (let i = 0; i < cloudMesh.count; i++) {
          const a = i * 2.4;
          const out = 1 - Math.exp(-since * (3.2 + rnd(i, 1) * 2));
          const r = (0.35 + 0.85 * rnd(i, 2)) * out + since * 0.05;
          // It fills fast and thins from the edges in.
          const thin = Math.max(0, 1 - Math.max(0, since - 1.6 - rnd(i, 4)) / 4);
          const s = Math.max(0.001, (0.32 + 0.4 * rnd(i, 5)) * Math.min(1, since * 7) * thin);
          const y = 0.35 + (0.3 + 1.2 * rnd(i, 3)) * out + since * 0.1;
          turn.setFromAxisAngle(up, i * 2.1 + since * 0.25);
          cloudMesh.setMatrixAt(
            i,
            m4.compose(p.set(Math.cos(a) * r, y, Math.sin(a) * r), turn, size.setScalar(s)),
          );
        }
        cloudMesh.instanceMatrix.needsUpdate = true;
      },
    };
  },
};

/** A cotton beard on an elastic. `down` is how far it has slipped. */
const beard = (name: string, down: number, tilt: number): THREE.Group => {
  const k = new PartKit();
  const wool = paint(WOOL, 0.3);
  for (let i = 0; i < 5; i++) {
    const s = (i - 2) / 2;
    k.add(wool, new THREE.IcosahedronGeometry(0.075, 1), [
      s * 0.135,
      0.115 + Math.abs(s) * 0.055 - down,
      0.2 - Math.abs(s) * 0.075,
    ]);
  }
  for (const [x, y, z, r] of [
    [-0.055, 0.045, 0.21, 0.075],
    [0.055, 0.045, 0.21, 0.075],
    [0, -0.02, 0.21, 0.07],
  ] as const)
    k.add(wool, new THREE.IcosahedronGeometry(r, 1), [x, y - down, z]);
  const g = k.build(name);
  // As wide as the chunky jaw it hangs off.
  g.scale.set(1.35, 1.3, 1.12);
  g.rotation.z = tilt;
  return g;
};
export const fakeBeard = (): THREE.Group => beard('wear:fakeBeard', 0, 0);
export const fakeBeardDown = (): THREE.Group => beard('wear:fakeBeardDown', 0.11, 0.16);

/** What a dye pack does to a man who was holding it: red down his front, lying on whatever front he has. In the spine's space. */
export const dyed = (fit: BodyFit): THREE.Group => {
  const k = new PartKit();
  const wet = paint(DYE, 0.35);
  for (let i = 0; i < 9; i++) {
    const a = (rnd(i, 1) - 0.5) * 2.1;
    const y = 0.02 + rnd(i, 2) * 0.42;
    const r = 0.215 + 0.05 * Math.sin((y / 0.44) * Math.PI);
    const way = [Math.sin(a), 0, Math.cos(a) * 0.86] as const;
    const at = [way[0] * r, y, way[2] * r] as const;
    const out = shove(fit, [at], way);
    const n = out / Math.hypot(way[0], way[2]);
    k.add(
      wet,
      new THREE.SphereGeometry(0.06 + 0.07 * rnd(i, 3), 9, 7).scale(1, 1, 0.3),
      [at[0] + way[0] * n, y, at[2] + way[2] * n],
      [0, a, 0],
    );
  }
  return k.build('wear:dyed');
};
