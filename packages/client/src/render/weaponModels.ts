import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, toonUnique } from './style';

/**
 * Chunky faceted hand-held props: the chest-cam pistol, taser and gloved hands, and the small
 * pistol the sim's people carry. Static pieces are merged per material; shapes are low-segment
 * rounded boxes and capsules so the flat-shaded toon material reads them as bevelled facets.
 * Gun space: the muzzle points down -z, up is +y, the shooter's right is +x, metres.
 */

const rbCache = new Map<string, THREE.BufferGeometry>();
/** A rounded box, shared by size. */
export function rb(w: number, h: number, d: number, r = 0.004): THREE.BufferGeometry {
  const key = `${w}|${h}|${d}|${r}`;
  let g = rbCache.get(key);
  if (!g) {
    g = new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    rbCache.set(key, g);
  }
  return g;
}

/** Collects transformed copies of shared geometries, then merges them into one mesh per material. */
class Bag {
  private by = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m = new THREE.Matrix4();
  private e = new THREE.Euler();
  private q = new THREE.Quaternion();
  add(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ): this {
    const g = geo.clone();
    this.q.setFromEuler(this.e.set(rx, ry, rz, 'YXZ'));
    g.applyMatrix4(this.m.compose(new THREE.Vector3(x, y, z), this.q, new THREE.Vector3(1, 1, 1)));
    const list = this.by.get(mat) ?? [];
    list.push(g);
    this.by.set(mat, list);
    return this;
  }
  /** A box of size w*h*d. */
  box(
    w: number,
    h: number,
    d: number,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0,
    r = 0.004,
  ) {
    return this.add(rb(w, h, d, r), mat, x, y, z, rx, ry, rz);
  }
  /** A capsule-ish limb between two points. */
  limb(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, rad: number): this {
    const len = a.distanceTo(b);
    const geo = new THREE.CapsuleGeometry(rad, Math.max(0.001, len - rad * 2), 2, 6);
    const q = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      b.clone().sub(a).normalize(),
    );
    const mid = a.clone().add(b).multiplyScalar(0.5);
    geo.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
    const list = this.by.get(mat) ?? [];
    list.push(geo);
    this.by.set(mat, list);
    return this;
  }
  build(into: THREE.Group, shadows = false): THREE.Group {
    for (const [mat, geos] of this.by) {
      // Shapes differ in being indexed or not; merge them all as plain triangle lists.
      const flat = geos.map((g) => (g.index ? g.toNonIndexed() : g));
      const merged = flat.length === 1 ? flat[0]! : mergeGeometries(flat, false);
      for (const g of geos) if (g !== merged) g.dispose();
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = mesh.receiveShadow = shadows;
      mesh.frustumCulled = false;
      into.add(mesh);
    }
    this.by.clear();
    return into;
  }
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

let sleeveM: THREE.MeshToonMaterial | null = null;
/** The sleeve in first person: its own material, so the uniform colourway can recolour it. */
function sleeveMat(): THREE.MeshToonMaterial {
  return (sleeveM ??= toonUnique({
    color: 0x203a96,
    raw: true,
    emissive: 0x203a96,
    emissiveIntensity: 0.32,
  }));
}
/** Dresses the first-person sleeves in a uniform's colour. */
export function setSleeveColor(hex: number): void {
  const m = sleeveMat();
  m.color.setHex(hex);
  m.emissive.setHex(hex);
}

/** Materials shared by all the props (toon cache: the same colours give the same instances). */
function mats() {
  // Held items get a soft self-light so they read at night like a game prop, not a silhouette.
  const t = (hex: number) => toon(hex, { raw: true, emissive: hex, emissiveIntensity: 0.32 });
  return {
    slide: t(0x8a93a8),
    frame: t(0x3c404c),
    dark: t(0x0e0f13),
    steel: t(0x7b8291),
    glove: t(0x9a7448),
    knuckle: t(0xc29a62),
    cuff: t(0x5a6cb0),
    sleeve: sleeveMat(),
    orange: t(0xd8481c),
    yellow: t(0xe0b810),
    black: t(0x111216),
  };
}

let glowMats: {
  sight: THREE.MeshToonMaterial;
  lens: THREE.MeshToonMaterial;
  laser: THREE.MeshToonMaterial;
} | null = null;
/** Emissive pieces. Built once and kept, so nothing new compiles when a weapon is drawn. */
function glows() {
  return (glowMats ??= {
    sight: toonUnique({ color: 0x1c7a30, emissive: 0x2cff55, emissiveIntensity: 2.4, raw: true }),
    lens: toonUnique({ color: 0xfff2d0, emissive: 0xfff0c8, emissiveIntensity: 2.2, raw: true }),
    laser: toonUnique({ color: 0x5a0000, emissive: 0xff2a1a, emissiveIntensity: 2.6, raw: true }),
  });
}

/** Grip frame: the grip sits at this origin, leaning with its top forward. */
export const GRIP = { y: -0.06, z: 0.05, tilt: -0.25 };
const gripSpace = (x: number, y: number, z: number): THREE.Vector3 =>
  v(x, y, z)
    .applyEuler(new THREE.Euler(GRIP.tilt, 0, 0))
    .add(v(0, GRIP.y, GRIP.z));

export type PistolParts = {
  group: THREE.Group;
  /** Moves with the magazine on a reload. */
  mag: THREE.Group;
  /** Where the weapon light's lens is, in gun space. */
  lens: THREE.Vector3;
  muzzle: THREE.Vector3;
};

export function buildPistol(): PistolParts {
  const M = mats();
  const G = glows();
  const group = new THREE.Group();
  const b = new Bag();
  // Slide, with a darker top inset (ejection port) and serrations front and back.
  b.box(0.03, 0.036, 0.2, M.slide, 0, 0.03, -0.035, 0, 0, 0, 0.005);
  b.box(0.012, 0.004, 0.032, M.dark, 0, 0.0485, -0.02);
  for (let i = 0; i < 5; i++) b.box(0.0325, 0.026, 0.004, M.dark, 0, 0.032, 0.05 - i * 0.008, 0, 0, 0, 0.001);
  for (let i = 0; i < 3; i++)
    b.box(0.0325, 0.026, 0.004, M.dark, 0, 0.032, -0.105 - i * 0.008, 0, 0, 0, 0.001);
  b.box(0.012, 0.012, 0.012, M.dark, 0, 0.03, -0.14, 0, 0, 0, 0.002); // muzzle
  // Frame with accessory rail, and the weapon light slung under it.
  b.box(0.028, 0.026, 0.17, M.frame, 0, 0.0, -0.025, 0, 0, 0, 0.004);
  b.box(0.032, 0.008, 0.06, M.dark, 0, -0.014, -0.085, 0, 0, 0, 0.002);
  b.box(0.036, 0.034, 0.058, M.dark, 0, -0.028, -0.095, 0, 0, 0, 0.007);
  b.box(0.026, 0.024, 0.006, M.steel, 0, -0.028, -0.126, 0, 0, 0, 0.003);
  // Grip with side panels, finger-grooved front strap and textured ribs.
  const gp = (x: number, y: number, z: number) => gripSpace(x, y, z);
  b.box(0.03, 0.105, 0.046, M.frame, 0, GRIP.y + 0.0, GRIP.z, GRIP.tilt, 0, 0, 0.006);
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      const p = gp(s * 0.0155, 0.036 - i * 0.014, 0.0);
      b.box(0.003, 0.007, 0.038, M.dark, p.x, p.y, p.z, GRIP.tilt, 0, 0, 0.001);
    }
  // Trigger guard (a chunky rectangle) and trigger.
  b.box(0.008, 0.008, 0.052, M.frame, 0, -0.04, -0.014, 0, 0, 0, 0.002);
  b.box(0.008, 0.034, 0.008, M.frame, 0, -0.024, -0.04, 0, 0, 0, 0.002);
  b.box(0.007, 0.022, 0.009, M.steel, 0, -0.026, -0.003, 0.35, 0, 0, 0.002);
  // Sights: a rear pair and a front post, each carrying a glowing dot.
  b.box(0.008, 0.01, 0.008, M.steel, -0.0095, 0.0545, 0.058, 0, 0, 0, 0.002);
  b.box(0.008, 0.01, 0.008, M.steel, 0.0095, 0.0545, 0.058, 0, 0, 0, 0.002);
  b.box(0.007, 0.011, 0.008, M.steel, 0, 0.0555, -0.125, 0, 0, 0, 0.002);
  b.build(group);
  const dots = new Bag();
  for (const s of [-1, 1])
    dots.box(0.0055, 0.0055, 0.002, G.sight, s * 0.0095, 0.0555, 0.0625, 0, 0, 0, 0.001);
  dots.box(0.0055, 0.0055, 0.002, G.sight, 0, 0.0575, -0.1205, 0, 0, 0, 0.001);
  dots.box(0.02, 0.016, 0.003, G.lens, 0, -0.028, -0.1265, 0, 0, 0, 0.003);
  dots.build(group);
  // The magazine floor and a stub of magazine below it: one group so a reload can drop it.
  const mag = new THREE.Group();
  const mb = new Bag();
  const mp = gp(0, -0.062, 0.002);
  mb.box(0.026, 0.02, 0.04, M.dark, mp.x, mp.y, mp.z, GRIP.tilt, 0, 0, 0.003);
  const mp2 = gp(0, -0.074, 0.004);
  mb.box(0.033, 0.01, 0.052, M.steel, mp2.x, mp2.y, mp2.z, GRIP.tilt, 0, 0, 0.004);
  mb.build(mag);
  group.add(mag);
  return { group, mag, lens: v(0, -0.028, -0.128), muzzle: v(0, 0.03, -0.15) };
}

export type TaserParts = { group: THREE.Group; cartridge: THREE.Group; muzzle: THREE.Vector3 };

export function buildTaser(): TaserParts {
  const M = mats();
  const G = glows();
  const group = new THREE.Group();
  const b = new Bag();
  // Bright yellow body and a black grip with the same lean as the pistol's, so the hands fit both.
  b.box(0.042, 0.05, 0.15, M.yellow, 0, 0.02, -0.03, 0, 0, 0, 0.008);
  b.box(0.044, 0.012, 0.1, M.black, 0, -0.012, -0.045, 0, 0, 0, 0.004); // underside
  b.box(0.01, 0.01, 0.05, M.black, 0, 0.047, -0.01, 0, 0, 0, 0.003); // top spine
  b.box(0.031, 0.105, 0.046, M.black, 0, GRIP.y, GRIP.z, GRIP.tilt, 0, 0, 0.007);
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const p = gripSpace(s * 0.016, 0.034 - i * 0.015, 0);
      b.box(0.003, 0.008, 0.036, M.yellow, p.x, p.y, p.z, GRIP.tilt, 0, 0, 0.001);
    }
  b.box(0.008, 0.008, 0.052, M.black, 0, -0.04, -0.014, 0, 0, 0, 0.002);
  b.box(0.008, 0.034, 0.008, M.black, 0, -0.024, -0.04, 0, 0, 0, 0.002);
  b.box(0.007, 0.022, 0.009, M.black, 0, -0.026, -0.003, 0.35, 0, 0, 0.002);
  b.box(0.012, 0.01, 0.012, M.black, 0, 0.0535, -0.065, 0, 0, 0, 0.002); // front sight
  b.build(group);
  const lights = new Bag();
  lights.box(0.014, 0.006, 0.014, G.laser, 0, 0.052, 0.035, 0, 0, 0, 0.002); // arc indicator
  lights.box(0.01, 0.01, 0.004, G.laser, 0, 0.026, -0.1085, 0, 0, 0, 0.002); // laser aperture
  lights.box(0.006, 0.006, 0.002, G.laser, 0.0215, 0.03, -0.03, 0, 0, 0, 0.001);
  lights.box(0.006, 0.006, 0.002, G.laser, -0.0215, 0.03, -0.03, 0, 0, 0, 0.001);
  lights.build(group);
  // The black front cartridge with its two probe bays; it slides forward on a reload.
  const cartridge = new THREE.Group();
  const c = new Bag();
  c.box(0.046, 0.054, 0.05, M.black, 0, 0.02, -0.126, 0, 0, 0, 0.007);
  c.box(0.012, 0.016, 0.004, M.steel, -0.011, 0.02, -0.153, 0, 0, 0, 0.002);
  c.box(0.012, 0.016, 0.004, M.steel, 0.011, 0.02, -0.153, 0, 0, 0, 0.002);
  c.box(0.018, 0.004, 0.052, M.yellow, 0, 0.049, -0.126, 0, 0, 0, 0.001);
  c.build(cartridge);
  group.add(cartridge);
  return { group, cartridge, muzzle: v(0, 0.02, -0.16) };
}

/** A canister of pepper spray held in the right grip: orange can, black cap, nozzle pointing forward. */
export function buildPepper(): { group: THREE.Group; muzzle: THREE.Vector3 } {
  const M = mats();
  const group = new THREE.Group();
  const b = new Bag();
  const gs = gripSpace;
  b.limb(M.orange, gs(0, -0.05, 0), gs(0, 0.045, 0), 0.026);
  b.limb(M.black, gs(0, 0.045, 0), gs(0, 0.066, 0), 0.027); // cap
  b.limb(M.black, gs(0, -0.054, 0), gs(0, -0.046, 0), 0.027); // base
  b.box(0.012, 0.012, 0.03, M.black, 0, gs(0, 0.07, 0).y, gs(0, 0.07, 0).z - 0.03, 0, 0, 0, 0.002); // nozzle
  b.box(0.014, 0.008, 0.026, M.yellow, 0, gs(0, 0.076, 0).y, gs(0, 0.076, 0).z - 0.004, 0, 0, 0, 0.002); // safety clip
  b.box(0.05, 0.026, 0.002, M.yellow, 0, gs(0, 0.0, 0).y, gs(0, 0, 0).z - 0.026, GRIP.tilt, 0, 0, 0.001); // label
  b.build(group);
  return { group, muzzle: v(0, gs(0, 0.07, 0).y, gs(0, 0.07, 0).z - 0.06) };
}

/** Both gloved hands in the two-handed grip, built to fit the pistol and taser grips. */
export function buildHands(): THREE.Group {
  const M = mats();
  const group = new THREE.Group();
  const b = new Bag();
  const gs = gripSpace;
  const tilt = GRIP.tilt;
  const gl = M.glove;
  for (const side of [1, -1]) {
    // Back of the hand along the side of the grip, heel behind it.
    const palm = gs(side * 0.026, -0.004, 0.012);
    b.box(0.02, 0.086, 0.066, gl, palm.x, palm.y, palm.z, tilt, 0, 0, 0.008);
    const heel = gs(side * 0.016, -0.03, 0.043);
    b.box(0.034, 0.05, 0.026, gl, heel.x, heel.y, heel.z, tilt, 0, 0, 0.008);
    // Knuckles along the top edge of the back of the hand.
    for (let i = 0; i < 3; i++) {
      const k = gs(side * (0.028 + (side > 0 ? 0 : 0)), 0.034 - i * 0.022, -0.02);
      b.add(new THREE.IcosahedronGeometry(0.0115, 0), M.knuckle, k.x, k.y, k.z);
    }
    // Tactical-glove back panel and a velcro strap at the wrist, in a lighter grey so the hand has structure.
    const panel = gs(side * 0.0375, 0.0, 0.01);
    b.box(0.005, 0.05, 0.036, M.knuckle, panel.x, panel.y, panel.z, tilt, 0, 0, 0.002);
    const strap = gs(side * 0.016, -0.052, 0.046);
    b.box(0.037, 0.012, 0.03, M.knuckle, strap.x, strap.y, strap.z, tilt, 0, 0, 0.002);
    // Wrist cuff and a navy sleeve running back out of frame toward the shoulder.
    const w = gs(side * 0.03, -0.062, 0.062);
    const cuffEnd = w.clone().add(v(side * 0.012, -0.012, 0.028));
    b.limb(M.cuff, w, cuffEnd, 0.034);
    const elbow = cuffEnd.clone().add(v(side * 0.1, -0.1, 0.3));
    b.limb(M.sleeve, cuffEnd, elbow, 0.039);
  }
  // Right hand: three fingers wrap the front strap (L-shaped: forward past the grip, then across).
  for (let i = 0; i < 3; i++) {
    const y = 0.02 - i * 0.019;
    const a = gs(0.026, y, -0.015);
    const m = gs(0.026, y, -0.036);
    const t = gs(-0.01, y, -0.04);
    b.limb(M.glove, a, m, 0.0085);
    b.limb(M.glove, m, t, 0.0085);
  }
  // Right index rests along the frame, outside the trigger guard.
  b.limb(M.glove, gs(0.026, 0.044, -0.012), v(0.023, 0.0, -0.075), 0.0085);
  // Support hand: fingers lie over the front of the right hand's, the thumbs point down the frame.
  for (let i = 0; i < 4; i++) {
    const y = 0.036 - i * 0.017;
    b.limb(M.glove, gs(-0.026, y, -0.012), gs(-0.026, y, -0.044), 0.0082);
    b.limb(M.glove, gs(-0.026, y, -0.044), gs(0.012, y, -0.05), 0.0082);
  }
  b.limb(M.glove, gs(0.02, 0.04, 0.045), v(0.0165, 0.012, -0.045), 0.0105); // right thumb along the frame
  b.limb(M.glove, gs(-0.02, 0.025, 0.04), v(-0.0185, 0.0, -0.035), 0.0108); // left thumb
  return b.build(group);
}

/** The small pistol the sim's people carry (their right hand: grip hangs down, barrel forward). */
export function buildWorldPistol(): THREE.Group {
  const group = new THREE.Group();
  const slide = toon(0x8a93a8, { raw: true });
  const frame = toon(0x3c404c, { raw: true });
  const b = new Bag();
  b.box(0.032, 0.04, 0.19, slide, 0, -0.025, -0.035, 0, 0, 0, 0.005);
  b.box(0.03, 0.02, 0.14, frame, 0, -0.052, -0.01, 0, 0, 0, 0.004);
  b.box(0.032, 0.15, 0.048, frame, 0, -0.1, 0.03, -0.12, 0, 0, 0.006);
  b.box(0.036, 0.014, 0.056, slide, 0, -0.18, 0.045, -0.12, 0, 0, 0.004);
  b.box(0.008, 0.008, 0.05, frame, 0, -0.07, -0.01, 0, 0, 0, 0.002);
  b.build(group);
  new Bag().box(0.007, 0.007, 0.007, glows().sight, 0, 0.0, -0.11, 0, 0, 0, 0.001).build(group);
  return group;
}
