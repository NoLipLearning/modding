import * as THREE from 'three';
import { swell, type BodyFit } from './bodyFit';
import { paint, PartKit, shine } from './partKit';
import type { SetParams, SetView } from './setKit';

/**
 * Everything for the call about the man in the adult diaper: the diaper itself (always worn over his
 * trousers), fresh or in use, the pack of eighteen, the evidence laid out in a row, the sting crew's
 * ring light and the back seat with bin bags on it.
 */
const H = Math.PI / 2;
const WHITE = 0xf3f3ee;
const TAPE = 0x6fa8d8;
const USED = 0xe2d3a0;

/** How flat it is from front to back, and how far it may bulge at the sides. */
const FLAT = 0.84;
const MOST = 0.1;
/** The outline from the waist down to between the legs: radius at each height. `sag` is how far it hangs. */
const outline = (sag: number): THREE.Vector2[] =>
  [
    [0.235, 0.135],
    [0.25, 0.125],
    [0.262, 0.06],
    [0.27 + sag * 0.25, -0.02 - sag * 0.3],
    [0.255 + sag * 0.35, -0.09 - sag * 0.7],
    [0.19 + sag * 0.35, -0.15 - sag],
    [0.09 + sag * 0.1, -0.18 - sag * 1.1],
    [0.001, -0.185 - sag * 1.15],
  ].map(([r, y]) => new THREE.Vector2(r, y));

/** One diaper round the hips. `size` over 1 goes on top of another one. */
function brief(fit: BodyFit, name: string, hex: number, sag: number, size = 1): THREE.Group {
  const k = new PartKit();
  const at = (geo: THREE.BufferGeometry) => swell(fit, geo.scale(size, 1, FLAT * size), 0.014 * size, MOST);
  // From the bottom up, or the outside is the inside.
  k.add(paint(hex, 0.22), at(new THREE.LatheGeometry(outline(sag).reverse(), 30)), [0, 0, 0]);
  // The gathered edge at the waist.
  k.add(
    paint(0xd9dcd8, 0.2),
    at(new THREE.TorusGeometry(0.243, 0.012, 6, 30).rotateX(H).translate(0, 0.13, 0)),
    [0, 0, 0],
  );
  // Two tapes a side, at the front, where the wings meet.
  for (const s of [-1, 1])
    for (const y of [0.085, 0.02]) {
      const a = s * 0.62;
      const tab = new THREE.BoxGeometry(0.085, 0.034, 0.012, 4, 1, 1)
        .rotateY(a)
        .translate(Math.sin(a) * 0.272, y, Math.cos(a) * 0.272);
      k.add(paint(TAPE, 0.3), at(tab), [0, 0, 0]);
    }
  if (sag) {
    // It has been a long drive.
    for (const [a, y, r] of [
      [0.15, -0.1, 0.075],
      [Math.PI - 0.2, -0.09, 0.1],
      [Math.PI + 0.55, -0.05, 0.06],
    ] as const) {
      const R = 0.275 + sag * 0.32;
      const spot = new THREE.SphereGeometry(r, 10, 8)
        .scale(1, 0.8, 0.22)
        .rotateY(a)
        .translate(Math.sin(a) * R, y - sag * 0.6, Math.cos(a) * R);
      k.add(paint(USED, 0.2), at(spot), [0, 0, 0]);
    }
  }
  return k.build(name);
}

const PUFFS = 7;
const FLIES = 3;
let airMat: THREE.MeshBasicMaterial | null = null;
let flyMat: THREE.MeshBasicMaterial | null = null;
/** What it smells like, drawn: slow green puffs and a few flies. */
function smell(g: THREE.Group): THREE.Group {
  airMat ??= new THREE.MeshBasicMaterial({
    color: 0x8fc63a,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  flyMat ??= new THREE.MeshBasicMaterial({ color: 0x15150f });
  for (let i = 0; i < PUFFS + FLIES; i++) {
    const fly = i >= PUFFS;
    const m = new THREE.Mesh(
      new THREE.IcosahedronGeometry(fly ? 0.016 : 0.07, fly ? 0 : 1),
      fly ? flyMat : airMat,
    );
    m.castShadow = m.receiveShadow = false;
    m.userData[fly ? 'fly' : 'puff'] = fly ? i - PUFFS : i / PUFFS;
    g.add(m);
  }
  return g;
}
function drift(g: THREE.Group, t: number): void {
  for (const p of g.children) {
    if (p.userData.puff !== undefined) {
      const u = Number(p.userData.puff);
      const k = (t * 0.24 + u) % 1;
      const a = u * 6.3 + 0.8;
      const r = 0.44 + 0.07 * Math.sin(t * 1.7 + u * 9);
      p.position.set(Math.sin(a) * r, 0.02 + k * 1.05, Math.cos(a) * r);
      p.scale.setScalar(0.3 + 1.1 * Math.sin(Math.PI * k));
    } else if (p.userData.fly !== undefined) {
      const n = Number(p.userData.fly);
      const a = t * (3.1 + n * 0.8) + n * 2.1;
      p.position.set(
        Math.sin(a) * (0.46 + 0.05 * Math.sin(t * 5 + n)),
        0.2 + 0.2 * Math.sin(t * 2.3 + n * 2),
        Math.cos(a) * (0.46 + 0.05 * Math.cos(t * 4 + n)),
      );
    }
  }
}

export const DIAPER_WEARS = {
  /** A clean one, over the trousers. */
  diaper: { on: 'hips', make: (fit: BodyFit) => brief(fit, 'wear:diaper', WHITE, 0) },
  /** One that has been in use: it hangs, and you can smell it. */
  diaperFull: {
    on: 'hips',
    make: (fit: BodyFit) => smell(brief(fit, 'wear:diaperFull', 0xece7d2, 0.07)),
    update: drift,
  },
  /** A clean one over the one in use, like a lid. */
  diaperLid: {
    on: 'hips',
    make: (fit: BodyFit) => smell(brief(fit, 'wear:diaperLid', WHITE, 0.075, 1.12)),
    update: drift,
  },
} as const;

/** Folded flat in three, the way they come out of the pack: as a hold it lies along +x. */
const folded = (k: PartKit, [x, y, z]: readonly [number, number, number], ry = 0, n = 0): PartKit => {
  k.box(WHITE, [0.2, 0.035, 0.13], [x, y + 0.018, z], [0, ry, 0]);
  k.box(0xe2e5e2, [0.205, 0.012, 0.1], [x, y + 0.04, z], [0, ry, 0]);
  k.box(TAPE, [0.03, 0.006, 0.09], [x, y + 0.048, z], [0, ry, 0]);
  if (n) k.box(0xf2c21a, [0.05, 0.05, 0.004], [x, y + 0.075, z + 0.03], [-0.35, ry, 0]);
  return k;
};
export const DIAPER_HOLDS = {
  diaper: () => folded(new PartKit(), [0, 0, 0]).build('hold:diaper'),
};

export const DIAPER_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** The pack of eighteen, torn open at the top. Put on a table with `off.y`. */
  diaperPack: () => {
    const k = new PartKit();
    k.box(0x3f86c4, [0.42, 0.3, 0.22], [0, 0.15, 0]);
    k.box(0xf4f4ef, [0.422, 0.11, 0.222], [0, 0.17, 0]);
    k.box(0x2b5f94, [0.2, 0.05, 0.224], [-0.06, 0.17, 0]);
    k.box(0xe8b020, [0.09, 0.08, 0.226], [0.13, 0.17, 0]);
    for (let i = 0; i < 5; i++)
      k.box(WHITE, [0.055, 0.06, 0.17], [-0.15 + i * 0.075, 0.315, 0], [0, 0, 0.05 * (i - 2)]);
    k.box(0x3f86c4, [0.4, 0.07, 0.01], [0, 0.33, 0.115], [0.4, 0, 0]);
    return k.build('set:diaperPack');
  },
  /** One on its own: what comes out of a pocket. */
  diaperOne: () => folded(new PartKit(), [0, 0, 0]).build('set:diaperOne'),
  /** Evidence: diapers laid out on the floor in two rows, each with its yellow number. */
  diaperRow: () => {
    const k = new PartKit();
    for (let i = 0; i < 10; i++)
      folded(k, [-0.6 + (i % 5) * 0.3, 0, i < 5 ? -0.13 : 0.13], 0.06 * Math.sin(i * 2.3), i + 1);
    return k.build('set:diaperRow');
  },
  /** The same ones after somebody has run through them. */
  diaperSpill: () => {
    const k = new PartKit();
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      const r = 0.22 + 0.075 * i;
      folded(k, [Math.sin(a) * r, 0, Math.cos(a) * r], i * 1.7);
      if (i % 2)
        k.box(
          0xf2c21a,
          [0.05, 0.004, 0.05],
          [Math.sin(a + 0.4) * r, 0.003, Math.cos(a + 0.4) * r],
          [0, i, 0],
        );
    }
    return k.build('set:diaperSpill');
  },
  /** The kind of light people film themselves with, on its tripod. */
  ringLight: () => {
    const k = new PartKit();
    k.add(shine(0xfff4e0, 1.7), new THREE.TorusGeometry(0.17, 0.018, 6, 24), [0, 1.42, 0]);
    k.add(paint(0x1b1c20), new THREE.TorusGeometry(0.17, 0.024, 6, 24), [0, 1.42, -0.012]);
    k.tube(0x1b1c20, [0.012, 0.014, 1.0], [0, 0.75, -0.02]);
    for (let i = 0; i < 3; i++) {
      const a = i * (Math.PI / 1.5);
      k.tube(
        0x1b1c20,
        [0.01, 0.01, 0.48],
        [Math.sin(a) * 0.16, 0.18, Math.cos(a) * 0.16 - 0.02],
        [-0.72 * Math.cos(a), 0, 0.72 * Math.sin(a)],
      );
    }
    return k.build('set:ringLight');
  },
  /** Bin bags over a back seat, with the ends hanging down. */
  baggedSeat: () => {
    const k = new PartKit();
    const bag = 0x23262b;
    k.box(bag, [0.62, 0.03, 0.9], [0, 0.015, 0], [0, 0.04, 0]);
    k.box(0x2f333a, [0.5, 0.02, 0.5], [0.03, 0.035, -0.1], [0, 0.3, 0.02]);
    k.box(0x3a3f47, [0.2, 0.05, 0.12], [-0.1, 0.045, 0.25], [0, 0.8, 0.1]);
    return k.build('set:baggedSeat');
  },
};
