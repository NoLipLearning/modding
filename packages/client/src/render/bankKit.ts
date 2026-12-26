import * as THREE from 'three';
import { patch, shove, strap, type BodyFit } from './bodyFit';
import { createDyeSmoke } from './dyeSmoke';
import { LIQUID, liquidMaterial, splashBlobs } from './liquid';
import { paint, PartKit } from './partKit';
import type { SetParams, SetView } from './setKit';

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

/** Glenn's pot plant: on the loan desk, or on an officer's open hand. */
export function deskPlant(): THREE.Group {
  const k = new PartKit();
  k.tube(0xc8643c, [0.085, 0.06, 0.13], [0, 0.065, 0], [0, 0, 0], 14);
  k.tube(0xb4552f, [0.093, 0.093, 0.025], [0, 0.125, 0], [0, 0, 0], 14);
  k.tube(0x2a1c12, [0.08, 0.08, 0.01], [0, 0.136, 0], [0, 0, 0], 14);
  k.box(0xf4f0de, [0.1, 0.05, 0.006], [0, 0.065, 0.078], [-0.16, 0, 0]);
  for (const y of [0.074, 0.058]) k.box(0x24262c, [0.07, 0.007, 0.004], [0, y, 0.082], [-0.16, 0, 0]);
  for (let i = 0; i < 9; i++) {
    const len = 0.2 + 0.09 * rnd(i, 4);
    const leaf = new THREE.SphereGeometry(0.5, 7, 6).scale(0.07, len, 0.018).translate(0, len / 2, 0);
    k.add(paint(i % 3 ? 0x4c9a52 : 0x357a42), leaf, [0, 0.13, 0], [0.2 + 0.6 * rnd(i, 5), i * 2.4, 0]);
  }
  return k.build('set:deskPlant');
}

let wetMat: THREE.Material | null = null;
const dyeWet = () => (wetMat ??= liquidMaterial(LIQUID.dye.pool));
/** The bag, once it is dyed, and its straps. */
const DYED_BAG = 0xb01a6c;
const DYED_WEB = 0xd9428f;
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
  k.box(hex === DYE ? DYED_WEB : 0xf0e8cc, [0.03, 0.037, 0.072], at, rot);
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
    make: (fit: BodyFit) => onBack(fit, 'wear:duffelRed', 1, DYED_BAG, DYED_WEB),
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
  /** Glenn's plant, still on what used to be his desk: a small pot with his name on it. */
  deskPlant: () => deskPlant(),
  /** Four tries at a holdup note on the back of deposit slips, crossed out, and the pen. */
  practiceNotes: () => {
    const k = new PartKit();
    for (let i = 0; i < 4; i++) {
      const turn = (rnd(i, 6) - 0.5) * 1.1;
      const [x, z] = [(i - 1.5) * 0.085, (rnd(i, 7) - 0.5) * 0.07];
      k.box(i % 2 ? 0xfffbe8 : 0xf1e3b4, [0.15, 0.003, 0.1], [x, 0.003 + i * 0.004, z], [0, turn, 0]);
      const [s, co] = [Math.sin(turn), Math.cos(turn)];
      for (const d of [-0.022, 0.004]) {
        k.box(0x1c2a6a, [0.11, 0.002, 0.009], [x + s * d, 0.006 + i * 0.004, z + co * d], [0, turn, 0]);
      }
      if (i < 3) k.box(0xc02a22, [0.15, 0.002, 0.008], [x, 0.0075 + i * 0.004, z], [0, turn + 0.5, 0]);
    }
    return k.build('set:practiceNotes');
  },
  /** A duffel bag on the floor with its mouth open, full of cash. Set to `burst` the dye pack in it goes off; `red` is how it stays. */
  dyeBag: () => {
    const make = (red: boolean, name: string) => {
      const k = duffel(new PartKit(), 1, true, red ? DYED_BAG : NYLON, red ? DYED_WEB : WEB);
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
    const smoke = createDyeSmoke();
    red.visible = stain.visible = false;
    const group = new THREE.Group();
    group.add(clean, red, stain, smoke.points);
    return {
      group,
      update: (set, since) => {
        const gone = set === 'burst' || set === 'red';
        clean.visible = !gone;
        red.visible = stain.visible = gone;
        smoke.update(set === 'burst' ? since : null);
      },
    };
  },
};

/** What a dye pack does to a man who was holding it: pink down his front, lying on whatever front he has. In the spine's space. */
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
