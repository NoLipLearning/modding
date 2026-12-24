import * as THREE from 'three';
import { patch, shove, strap, type BodyFit } from './bodyFit';
import { LIQUID, liquidMaterial, splashBlobs } from './liquid';
import { paint, PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';
import { cloud } from './smokePuffs';
import { toonUnique } from './style';

/**
 * The bank heist at the Petty Cash Credit Union: the crew's duffel bags, the one whose dye pack goes
 * off, and the queue ropes. The bank itself is in `bankRoom.ts`. Pieces stand on the
 * ground at the origin and face +z; worn things sit in the neck joint's own space.
 */
const H = Math.PI / 2;
const BRASS = 0xc9a24a;
const DYE = LIQUID.dye.air;

const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 87.3 + k * 191.9) * 43758.5453;
  return v - Math.floor(v);
};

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

const NYLON = 0x1b1b1b;
const WEB = 0x3a3a3a;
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
  k.box(
    0x9aa0a8,
    [0.06, 0.05, 0.012],
    [0.02, 0.3, 0.17 + shove(fit, [[0.02, 0.3, 0.17]], [0, 0, 1], 0.02)],
    [0, 0, 0.56],
  );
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
      g.position.y = 0.25;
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
