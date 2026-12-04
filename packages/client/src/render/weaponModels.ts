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
export class Bag {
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

export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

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
export function mats() {
  // Held items get a soft self-light so they read at night like a game prop, not a silhouette.
  const t = (hex: number) => toon(hex, { raw: true, emissive: hex, emissiveIntensity: 0.32 });
  return {
    slide: t(0x8a93a8),
    frame: t(0x3c404c),
    dark: t(0x0e0f13),
    steel: t(0x7b8291),
    glove: t(0x9a7448),
    knuckle: t(0xc29a62),
    cuff: t(0x27325e),
    sleeve: sleeveMat(),
    orange: t(0xd8481c),
    yellow: t(0xe0b810),
    black: t(0x111216),
    stripe: t(0x2a6fd6),
    brass: t(0xc9a23a),
    copper: t(0xb5683a),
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
export const gripSpace = (x: number, y: number, z: number): THREE.Vector3 =>
  v(x, y, z)
    .applyEuler(new THREE.Euler(GRIP.tilt, 0, 0))
    .add(v(0, GRIP.y, GRIP.z));

export type PistolParts = {
  group: THREE.Group;
  /** The slide and its sights: slides back along +z when a round fires, and stays back when empty. */
  slide: THREE.Group;
  /** Moves with the magazine on a reload. */
  mag: THREE.Group;
  /** Swings back about its pin when pulled. */
  trigger: THREE.Group;
  /** Where the weapon light's lens is, in gun space. */
  lens: THREE.Vector3;
  muzzle: THREE.Vector3;
  /** The ejection port, where spent brass leaves. */
  port: THREE.Vector3;
  /** The front sight's dot, and the point midway between the two rear dots. */
  frontSight: THREE.Vector3;
  rearSight: THREE.Vector3;
};

/** How far the slide travels back, in metres. */
export const SLIDE_TRAVEL = 0.034;
/** How far the magazine drops along the grip to clear the magazine well. */
export const MAG_TRAVEL = 0.13;

/**
 * The Paid Leave PD service pistol, our own design: a chunky slide with a flat top rib and a blue
 * department stripe, slanted grip cuts, a square trigger guard, a flared magazine well and a weapon
 * light under the rail.
 */
export function buildPistol(): PistolParts {
  const M = mats();
  const G = glows();
  const group = new THREE.Group();
  const gp = gripSpace;

  // ---- the slide (moves) ----
  const slide = new THREE.Group();
  const sb = new Bag();
  sb.box(0.03, 0.03, 0.2, M.slide, 0, 0.027, -0.035, 0, 0, 0, 0.006);
  sb.box(0.02, 0.008, 0.19, M.slide, 0, 0.0445, -0.035, 0, 0, 0, 0.003); // flat top rib
  sb.box(0.0306, 0.005, 0.15, M.stripe, 0, 0.0165, -0.035, 0, 0, 0, 0.001); // department stripe
  sb.box(0.0312, 0.012, 0.012, M.dark, 0, 0.027, -0.1325, 0, 0, 0, 0.003); // muzzle face
  // Slanted grip cuts, front and back.
  for (let i = 0; i < 5; i++)
    sb.box(0.0308, 0.02, 0.0036, M.dark, 0, 0.031, 0.052 - i * 0.0085, 0.4, 0, 0, 0.001);
  for (let i = 0; i < 3; i++)
    sb.box(0.0308, 0.02, 0.0036, M.dark, 0, 0.031, -0.098 - i * 0.0085, 0.4, 0, 0, 0.001);
  // Ejection port, cut into the top right.
  sb.box(0.017, 0.012, 0.036, M.dark, 0.0072, 0.0395, -0.018, 0, 0, 0, 0.002);
  sb.box(0.004, 0.004, 0.012, M.steel, 0.0158, 0.03, 0.006, 0, 0, 0, 0.001); // extractor
  sb.box(0.026, 0.026, 0.004, M.steel, 0, 0.027, 0.0655, 0, 0, 0, 0.003); // rear plate
  // Sights: a rear pair and a front post.
  sb.box(0.008, 0.01, 0.009, M.dark, -0.0095, 0.0525, 0.057, 0, 0, 0, 0.002);
  sb.box(0.008, 0.01, 0.009, M.dark, 0.0095, 0.0525, 0.057, 0, 0, 0, 0.002);
  sb.box(0.027, 0.005, 0.009, M.dark, 0, 0.0495, 0.057, 0, 0, 0, 0.001);
  sb.box(0.006, 0.011, 0.009, M.dark, 0, 0.0535, -0.124, 0, 0, 0, 0.002);
  sb.build(slide);
  const dots = new Bag();
  for (const s of [-1, 1])
    dots.box(0.0052, 0.0052, 0.002, G.sight, s * 0.0095, 0.0545, 0.0618, 0, 0, 0, 0.001);
  dots.box(0.0048, 0.0052, 0.002, G.sight, 0, 0.0555, -0.1192, 0, 0, 0, 0.001);
  dots.build(slide);
  group.add(slide);

  // ---- barrel and frame (fixed) ----
  const b = new Bag();
  // The barrel shows at the muzzle, and stands proud when the slide is back.
  b.limb(M.steel, v(0, 0.029, -0.136), v(0, 0.029, 0.01), 0.0068);
  b.limb(M.dark, v(0, 0.017, -0.13), v(0, 0.017, -0.02), 0.003); // guide rod
  b.box(0.013, 0.01, 0.03, M.steel, 0.0052, 0.0375, -0.018, 0, 0, 0, 0.002); // chamber, seen through the port
  // Frame: dust cover with a slotted rail, the trigger housing and a beavertail over the hand.
  b.box(0.028, 0.02, 0.125, M.frame, 0, 0.002, -0.058, 0, 0, 0, 0.004);
  for (let i = 0; i < 3; i++)
    b.box(0.0286, 0.004, 0.006, M.dark, 0, -0.007, -0.075 - i * 0.014, 0, 0, 0, 0.001);
  b.box(0.028, 0.024, 0.07, M.frame, 0, 0.0, 0.028, 0, 0, 0, 0.004);
  b.box(0.022, 0.01, 0.026, M.frame, 0, 0.002, 0.07, 0.35, 0, 0, 0.004); // beavertail
  // Controls on the left side: slide stop, takedown tab, magazine release.
  b.box(0.004, 0.006, 0.024, M.steel, -0.0152, 0.008, 0.014, 0, 0, 0, 0.001);
  b.box(0.004, 0.005, 0.008, M.steel, -0.0152, 0.004, -0.03, 0, 0, 0, 0.001);
  b.box(0.005, 0.008, 0.008, M.steel, -0.0155, -0.021, 0.02, 0, 0, 0, 0.002);
  // Square trigger guard.
  b.box(0.009, 0.007, 0.05, M.frame, 0, -0.041, -0.013, 0, 0, 0, 0.003);
  b.box(0.009, 0.036, 0.007, M.frame, 0, -0.024, -0.0385, -0.12, 0, 0, 0.003);
  // Grip: the body, a swell on the back strap, side panels with grooves and a flared magazine well.
  b.box(0.03, 0.105, 0.046, M.frame, 0, GRIP.y, GRIP.z, GRIP.tilt, 0, 0, 0.007);
  const swell = gp(0, -0.004, 0.022);
  b.box(0.026, 0.07, 0.012, M.frame, swell.x, swell.y, swell.z, GRIP.tilt, 0, 0, 0.006);
  for (const s of [-1, 1]) {
    const panel = gp(s * 0.0152, -0.004, 0.001);
    b.box(0.003, 0.078, 0.034, M.dark, panel.x, panel.y, panel.z, GRIP.tilt, 0, 0, 0.0014);
    for (let i = 0; i < 5; i++) {
      const g = gp(s * 0.0162, 0.026 - i * 0.015, 0.001);
      b.box(0.0022, 0.005, 0.028, M.frame, g.x, g.y, g.z, GRIP.tilt, 0, 0, 0.001);
    }
  }
  const well = gp(0, -0.051, 0.001);
  b.box(0.035, 0.009, 0.052, M.frame, well.x, well.y, well.z, GRIP.tilt, 0, 0, 0.004);
  // Weapon light under the rail: body, bezel and two switch paddles.
  b.box(0.03, 0.028, 0.05, M.dark, 0, -0.026, -0.094, 0, 0, 0, 0.008);
  b.box(0.032, 0.03, 0.008, M.steel, 0, -0.026, -0.121, 0, 0, 0, 0.006);
  for (const s of [-1, 1]) b.box(0.006, 0.012, 0.012, M.steel, s * 0.014, -0.03, -0.064, 0, 0, 0, 0.002);
  b.build(group);
  new Bag().box(0.022, 0.02, 0.003, G.lens, 0, -0.026, -0.1255, 0, 0, 0, 0.004).build(group);

  // The trigger swings about a pin at the top of the guard.
  const trigger = new THREE.Group();
  trigger.position.set(0, -0.012, -0.006);
  new Bag()
    .box(0.007, 0.016, 0.006, M.steel, 0, -0.008, 0.001, 0.3, 0, 0, 0.002)
    .box(0.007, 0.01, 0.006, M.steel, 0, -0.019, -0.002, -0.25, 0, 0, 0.002)
    .build(trigger);
  group.add(trigger);

  // The magazine: body, floor plate, and the top round you see when it is out of the gun.
  const mag = new THREE.Group();
  const mb = new Bag();
  const body = gp(0, -0.004, 0.002);
  mb.box(0.021, 0.094, 0.033, M.steel, body.x, body.y, body.z, GRIP.tilt, 0, 0, 0.003);
  const floor = gp(0, -0.06, 0.003);
  mb.box(0.033, 0.011, 0.053, M.dark, floor.x, floor.y, floor.z, GRIP.tilt, 0, 0, 0.004);
  mb.limb(M.brass, gp(0, 0.046, 0.011), gp(0, 0.046, -0.006), 0.0048);
  mb.limb(M.copper, gp(0, 0.046, -0.006), gp(0, 0.046, -0.013), 0.004);
  mb.build(mag);
  group.add(mag);
  return {
    group,
    slide,
    mag,
    trigger,
    lens: v(0, -0.026, -0.127),
    muzzle: v(0, 0.029, -0.142),
    port: v(0.014, 0.04, -0.018),
    frontSight: v(0, 0.0555, -0.1192),
    rearSight: v(0, 0.0545, 0.0618),
  };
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
