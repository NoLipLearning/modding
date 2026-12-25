import * as THREE from 'three';
import type { Hat, Outfit } from '@ci/shared';
import { asCloth, isCloth } from './clothHoles';
import { bodyLit, ownLit } from './bodyLight';
import { std } from './materials';
import type { DetailMounts } from './humanDetail';
import { lookSeed, variantFor, BUILD_WIDTH } from './sculpt/body';
import { bigPoint, type BigKind } from './sculpt/bigHead';
import { EDGE_DROP, EDGE_Y, EDGE_Z } from './sculpt/hatLine';
import type { HairStyle } from './sculpt/anatomy';
import { hanging } from './sculpt/fabric';
import { skiMaskGeometry, type MaskCut } from './skiMask';
import { APRON_COLORS, shade, type SculptColors } from './sculpt/palette';
import { capAlbedo, saturate, setFlat, toonGradient } from './style';

/**
 * Outfits and wearables (character plan C8): small shapes added onto the sculpted body, in the same
 * chunky toon style as the officer's belt gear. The body itself carries the colours; these are the
 * apron's skirt, a bow tie, a robe's skirt (vests, ties, collars and the like are sculpted
 * into the trunk: anatomy.ts, `wearOver`). Hats and glasses are `loose`: a head hit knocks
 * them off and they tumble on their own (see `humanView.knockOff`). Geometry and materials are
 * shared, none of it casts shadows, so a crowd stays cheap.
 */
export type Wear = {
  /** Every mesh added (hidden with the body when the skinned characters are shown). */
  meshes: THREE.Mesh[];
  /** Things that can come off, with what they are and the group they sit on. */
  loose: { what: 'hat' | 'glasses'; obj: THREE.Object3D; home: THREE.Object3D }[];
  /** An apron's skirt, which hangs from the waist and is laid over the knees. */
  flap?: THREE.Mesh;
};

/** The skirt of an apron: how long it is, and how far under the hips its middle hangs. */
const FLAP = { long: 0.42, y: -0.16 } as const;
/** How far the cloth keeps from the knee joint and from the bone of the shin: a trouser leg and a bit. */
const KNEE_OUT = 0.2;
const SHIN = { out: 0.18, down: 0.2 } as const;
const FORWARD = new THREE.Vector3(0, 0, 1);
const joint = new THREE.Vector3();
const spot = new THREE.Vector3();
const turn = new THREE.Quaternion();
/** An apron of one's own: every other person's keeps its shape. `rest` is how it hangs on somebody standing. */
function ownFlap(panel: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = panel.clone();
  g.setAttribute('rest', panel.getAttribute('position').clone());
  return g;
}
/**
 * Lays the apron over the legs: down from the waist, over a knee or a shin that is out in front of it, and
 * straight down from there (they used to come through the cloth). Each half follows its own leg.
 */
export function drapeFlap(flap: THREE.Mesh, legs: readonly { hip: THREE.Object3D; knee: THREE.Object3D }[]) {
  const top = FLAP.y + FLAP.long / 2;
  // For each leg the corners the cloth goes over: how far out, how far down.
  const lay = legs.flatMap(({ hip, knee }) => {
    joint.copy(knee.position).applyQuaternion(hip.quaternion).add(hip.position);
    // A bent knee points between where the thigh faces and where the shin does.
    spot.copy(FORWARD).applyQuaternion(knee.quaternion).add(FORWARD).applyQuaternion(hip.quaternion);
    spot.setLength(KNEE_OUT).add(joint);
    const out = Math.max(0, spot.z - flap.position.z);
    const down = out ? top - spot.y : 0;
    turn.multiplyQuaternions(hip.quaternion, knee.quaternion);
    spot.set(0, -SHIN.down, SHIN.out).applyQuaternion(turn).add(joint);
    const low = spot.z - flap.position.z;
    return low > out ? [out, down, low, top - spot.y] : [out, down, out, down];
  });
  const was = flap.userData.lay as number[] | undefined;
  if (lay.every((v, i) => Math.abs(v - (was?.[i] ?? 0)) < 0.002)) return;
  flap.userData.lay = lay;
  const g = flap.geometry;
  const [p, rest] = [g.getAttribute('position'), g.getAttribute('rest')];
  for (let i = 0; i < p.count; i++) {
    const [x, y] = [rest.getX(i), rest.getY(i)];
    const left = THREE.MathUtils.smoothstep(x, -0.05, 0.05);
    let [dz, down] = [0, 0];
    for (const [leg, share] of [
      [0, left],
      [4, 1 - left],
    ] as const) {
      // prettier-ignore
      // This much cloth hangs between the waist and here: it is used up from corner to corner.
      let cloth = FLAP.long / 2 - y;
      let [z, d] = [0, 0];
      for (const c of [leg, leg + 2]) {
        const [sz, sd] = [lay[c]! - z, lay[c + 1]! - d];
        const far = Math.hypot(sz, sd);
        if (far < 1e-3) continue;
        const k = Math.min(1, cloth / far);
        z += sz * k;
        d += sd * k;
        cloth -= far * k;
      }
      dz += share * z;
      down += share * (d + cloth);
    }
    p.setXYZ(i, x, FLAP.long / 2 - down, rest.getZ(i) + dz);
  }
  p.needsUpdate = true;
  g.computeVertexNormals();
  g.computeBoundingSphere();
}

const geos = new Map<string, THREE.BufferGeometry>();
const shared = (k: string, make: () => THREE.BufferGeometry) => {
  let g = geos.get(k);
  if (!g) geos.set(k, (g = make()));
  return g;
};
const box = (w: number, h: number, d: number) =>
  shared(`b${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const cyl = (rt: number, rb: number, h: number, seg = 10) =>
  shared(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg));
/** Half a ball, squared off a little so it has shoulders like a real crown (radius 1). */
const crown = () =>
  shared('crown', () => {
    const g = new THREE.SphereGeometry(1, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const l = (Math.hypot(x, z) ** 2.7 + y ** 2.7) ** (1 / 2.7);
      p.setXYZ(i, x / l, y / l, z / l);
    }
    g.computeVertexNormals();
    return g;
  });
/** A cap's bill: a half-moon that starts under the crown and dips at the sides (crown radius 1). */
const bill = () =>
  shared('bill', () => {
    const half = new THREE.Shape();
    half.absellipse(0, 0, 0.86, 1, Math.PI, 0, true);
    const g = new THREE.ExtrudeGeometry(half, { depth: 0.07, bevelEnabled: false, curveSegments: 14 });
    g.rotateX(Math.PI / 2);
    const p = g.attributes.position!;
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.12 * p.getX(i) ** 2 - 0.1 * p.getZ(i));
    g.computeVertexNormals();
    return g;
  });
const ring = (r: number, tube: number, sides = 24) =>
  shared(`r${r}|${tube}|${sides}`, () => new THREE.TorusGeometry(r, tube, 6, sides));
const mats = new Map<number, THREE.Material>();
const mat = (hex: number) => {
  let m = mats.get(hex);
  if (!m) mats.set(hex, (m = ownLit(std(hex, 0.8, 0))));
  return m;
};

/** Cloth in the very colour the body has it (the town's materials are a shade lighter), with its weave. */
const cloths = new Map<string, THREE.Material>();
const cloth = (hex: number, kind: 'wool' | 'cotton' | 'twill') => {
  const k = `${hex}|${kind}`;
  let m = cloths.get(k);
  if (!m) {
    const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonGradient() });
    capAlbedo(saturate(toon.color.setHex(hex)));
    setFlat(toon, false);
    cloths.set(k, (m = hanging(bodyLit(toon), kind)));
  }
  return m;
};
/** Shades a spot of cloth: 1 as it is, less for a hem, a seam or a pocket's edge. */
function tone(geo: THREE.BufferGeometry, at: (x: number, y: number, z: number) => number): void {
  const p = geo.getAttribute('position');
  const c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) c.fill(at(p.getX(i), p.getY(i), p.getZ(i)), i * 3, i * 3 + 3);
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
}
/** A skirt that hangs in folds: they start at the waist and are deepest at the hem, which is sewn. */
const skirt = (top: number, low: number, h: number, folds: number, deep: number) =>
  shared(`skirt${top}|${low}|${h}|${folds}|${deep}`, () => {
    const g = new THREE.CylinderGeometry(top, low, h, 72, 8);
    const p = g.getAttribute('position');
    const hem = -h / 2 + 0.04;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i);
      // Two rows close together, so the hem has a sharp edge.
      if (Math.abs(y - (-h / 2 + h / 8)) < 1e-4) y = hem;
      else if (Math.abs(y - (-h / 2 + h / 4)) < 1e-4) y = hem + 0.004;
      const a = Math.atan2(p.getX(i), p.getZ(i));
      const down = 0.5 - y / h;
      const out = 1 + (deep * down * (1 + Math.sin(a * folds + 1.3 * Math.sin(a * 3)))) / low;
      p.setXYZ(i, p.getX(i) * out, y, p.getZ(i) * out);
    }
    g.computeVertexNormals();
    tone(g, (_x, y) => (y < hem + 0.002 ? 0.72 : 1));
    return g;
  });

/**
 * The hat block: half the width and depth of the crown, its middle and its top, over the bare skull and
 * the pressed hair (sculpt/hatLine.ts). In the hat's own space, whose edge is level.
 */
export const HAT = { w: 0.116, d: 0.126, z: 0.003, top: 0.352 } as const;
/** The block is cut for pressed hair: with little or none a hat is a size smaller. */
export const hatSize = (hair: HairStyle): number => (hair === 'bald' ? 0.94 : hair === 'buzz' ? 0.96 : 1);
/** Glasses sit over the eyes (at x ±0.061 on the drawn face; the face is at z ~0.14 there). */
const EYE_X = 0.061;
export const GLASSES_Y = 0.185;
export const GLASSES_Z = 0.15;

const masks = new Map<string, ReturnType<typeof skiMaskGeometry>>();
const CAP_COLORS = [0xd23a3a, 0x2f5d7a, 0x1c1c20, 0x3e5a36, 0xf0f0ec, 0xe0a020];

export function addWear(c: SculptColors, at: DetailMounts): Wear {
  const out: Wear = { meshes: [], loose: [] };
  if (c.vest) return out; // officers wear the uniform (see `humanDetail.ts`)
  const seed = lookSeed(c);
  const tint = (list: readonly number[], salt: number) => list[((seed >>> salt) ^ salt) % list.length]!;
  const v = variantFor(c);
  const w = BUILD_WIDTH[c.build ?? 'average'];
  // The torso's front and back faces in the spine group (a belly pushes the front out).
  const front = 0.132 + 0.012 * v.belly;
  const keep = (m: THREE.Mesh, p: THREE.Object3D) => {
    m.castShadow = false;
    m.receiveShadow = true;
    p.add(m);
    out.meshes.push(m);
    return m;
  };
  const add = (
    geo: THREE.BufferGeometry,
    hex: number,
    p: THREE.Object3D,
    x: number,
    y: number,
    z: number,
  ): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat(hex));
    m.position.set(x, y, z);
    return keep(m, p);
  };
  /** Cloth that hangs from the hips. */
  const hang = (
    geo: THREE.BufferGeometry,
    hex: number,
    kind: 'wool' | 'cotton' | 'twill',
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(geo, cloth(hex, kind));
    m.position.set(x, y, z);
    return keep(m, at.hips);
  };
  const fx = (x: number) => x * w; // across the chest, the build's width
  const outfit: Outfit = c.outfit ?? 'tee';
  // Vests, hi-vis, the bib of an apron, ties, collars, pockets and buttons are sculpted into the
  // trunk itself (anatomy.ts, `wearOver`), so they fit every body. Only what hangs free or sits on
  // another part is added here.
  switch (outfit) {
    case 'apron': {
      // The skirt wraps round the front of the hips; a flat board stood off them at both sides.
      const half = fx(0.17);
      const panel = shared(`apron${half}|${v.belly}`, () => {
        const g = new THREE.BoxGeometry(half * 2, FLAP.long, 0.012, 34, 42);
        const p = g.getAttribute('position');
        for (let i = 0; i < p.count; i++) {
          const [x, y] = [p.getX(i), p.getY(i)];
          const down = 0.5 - y / FLAP.long;
          p.setZ(
            i,
            p.getZ(i) - 0.058 * (x / half) ** 2 + 0.007 * down * (1 + Math.sin((x / half) * 9 + 0.6)),
          );
        }
        g.computeVertexNormals();
        // Its hem all round, and one wide pocket with a seam down the middle.
        tone(g, (x, y) => {
          const edge = Math.max(Math.abs(x) - half, -0.21 - y);
          const box = Math.max(Math.abs(x) - 0.1, Math.abs(y - 0.06) - 0.07);
          return edge > -0.013 || Math.abs(box) < 0.0055 || (box < 0 && Math.abs(x) < 0.004) ? 0.72 : 1;
        });
        return g;
      });
      out.flap = hang(ownFlap(panel), tint(APRON_COLORS, 3), 'cotton', 0, FLAP.y, front + 0.016);
      asCloth(out.flap);
      break;
    }
    case 'bartender':
      add(box(0.07, 0.03, 0.02), 0x18181c, at.spine, 0, 0.57, front - 0.01); // bow tie
      break;
    case 'jogger':
      // Wristbands only: the race number on the chest read as a white patch on the shirt (Eric, Dec 20).
      for (const h of at.hands) add(cyl(0.045, 0.045, 0.05), 0xf0f0ec, h, 0, 0.05, 0);
      break;
    case 'turnout': {
      // The coat's skirt, with a last ring of tape round the hem.
      const coat = hang(skirt(fx(0.2), fx(0.226), 0.3, 5, 0.002), c.top, 'twill', 0, -0.03, 0);
      const tape = add(cyl(fx(0.231), fx(0.234), 0.05, 32), 0xd9ee2a, at.hips, 0, -0.13, 0);
      const line = add(cyl(fx(0.2335), fx(0.2345), 0.016, 32), 0xdfe4ea, at.hips, 0, -0.13, 0);
      coat.scale.z = tape.scale.z = line.scale.z = 0.8;
      asCloth(coat);
      break;
    }
    case 'robe': {
      // A skirt of towelling round the hips and thighs, not two flat boards (they stood off the legs
      // like a sandwich board from the side).
      const robe = hang(skirt(fx(0.188), fx(0.222), 0.58, 11, 0.01), c.top, 'wool', 0, -0.16, 0);
      robe.scale.z = 0.78;
      asCloth(robe);
      break;
    }
    default:
      break;
  }
  // Things that come off sit in their own group on the head, so they can leave as one piece.
  const loose = (what: 'hat' | 'glasses') => {
    const g = new THREE.Group();
    g.name = what;
    at.neck.add(g);
    out.loose.push({ what, obj: g, home: at.neck });
    return g;
  };
  if (c.hat === 'skiMask') {
    const cut: MaskCut = (['three', 'slit', 'crooked'] as const)[seed % 3]!;
    const g = loose('hat');
    const key = `mask|${cut}|${v.fem}|${v.old}`;
    let made = masks.get(key);
    if (!made) masks.set(key, (made = skiMaskGeometry(v, cut)));
    const wool = [0x1a1a1b, 0x202125, 0x2a2a2a][(seed >>> 7) % 3]!;
    const knit = new THREE.Mesh(made.knit, cloth(wool, 'wool'));
    const rims = made.rims.map((r) => new THREE.Mesh(r, cloth(shade(wool, 1.45), 'wool')));
    for (const m of [knit, ...rims]) keep(m, g);
    asCloth(knit, rims);
  } else if (c.hat) {
    // Tipped so the back sits lower, like the line the hair is pressed along.
    const seat = new THREE.Group();
    seat.position.set(0, EDGE_Y, EDGE_Z);
    seat.rotation.x = -Math.atan(EDGE_DROP);
    const size = hatSize(v.hair);
    seat.scale.set(size, 1, size);
    loose('hat').add(seat);
    hat(c.hat, seat, tint(CAP_COLORS, 11), (geo, hex, p, x, y, z) =>
      add(geo, hex, p, x, y - EDGE_Y, z - EDGE_Z),
    );
  }
  // A hat that is shot gets a hole like any cloth: piece by piece gone, the hair stood out through the rest.
  for (const l of out.loose)
    l.obj.traverse((m) => {
      if (m instanceof THREE.Mesh && !isCloth(m)) asCloth(m);
    });
  if (c.glasses) {
    // Open frames, so the eyes still do the talking: round ones or square ones.
    const g = loose('glasses');
    const square = (seed >>> 5) % 2 === 0;
    const rim = [0x111114, 0x5a2a1a, 0x1c2a4a][(seed >>> 9) % 3]!;
    for (const s of [1, -1]) {
      const r = add(
        square ? ring(0.042, 0.0048, 4) : ring(0.035, 0.004),
        rim,
        g,
        s * EYE_X,
        GLASSES_Y,
        GLASSES_Z,
      );
      r.rotation.order = 'YXZ';
      r.rotation.y = s * 0.3;
      if (square) r.rotation.z = Math.PI / 4;
      // The arms go back over the ears.
      const arm = add(box(0.005, 0.008, 0.15), rim, g, s * 0.114, GLASSES_Y + 0.008, 0.07);
      arm.rotation.y = -s * 0.2;
    }
    add(box(0.05, 0.007, 0.007), rim, g, 0, GLASSES_Y + 0.008, GLASSES_Z + 0.012);
  }
  return out;
}

type Add = (
  geo: THREE.BufferGeometry,
  hex: number,
  p: THREE.Object3D,
  x: number,
  y: number,
  z: number,
) => THREE.Object3D;

/** A hat on the block. `add` takes places in the head's space, before the hat is tipped. */
function hat(kind: Exclude<Hat, 'skiMask'>, g: THREE.Object3D, color: number, add: Add): void {
  const { w, d, top, z: back } = HAT;
  const hi = top - EDGE_Y;
  const cap = (hex: number, room: number, y = EDGE_Y) =>
    add(crown(), hex, g, 0, y, back).scale.set(w + room, hi + (EDGE_Y - y) + room, d + room);
  /** A band right round the head. */
  const band = (hex: number, room: number, y: number, h: number) =>
    add(cyl(0.95, 1, 1, 24), hex, g, 0, y, back).scale.set(w + room, h, d + room);
  /** The hat is tipped back; the bill still points level. */
  const brimOf = (y: number) => {
    const b = add(bill(), color, g, 0, y, back + d * 0.62);
    b.rotation.x = 0.16;
    return b;
  };
  switch (kind) {
    case 'cap':
      cap(color, 0.01);
      brimOf(EDGE_Y + 0.014).scale.set(w * 1.06, w * 0.9, d * 1.12);
      add(crown(), color, g, 0, top + 0.012, back).scale.setScalar(0.011);
      break;
    case 'visor':
      band(color, 0.008, EDGE_Y + 0.012, 0.036);
      brimOf(EDGE_Y + 0.012).scale.set(w * 1.08, w * 0.9, d * 1.15);
      break;
    case 'beanie':
      cap(color, 0.012);
      band(color, 0.019, EDGE_Y + 0.01, 0.042);
      break;
    case 'hardhat': {
      const shell = 0xf2c500;
      cap(shell, 0.022);
      band(shell, 0.044, EDGE_Y + 0.004, 0.011);
      // The ridge down the middle.
      add(crown(), shell, g, 0, EDGE_Y, back).scale.set(0.022, hi + 0.033, d + 0.028);
      break;
    }
    case 'fireHelmet':
    case 'chiefHelmet': {
      // The old kind: a high dome with ribs, a brim that runs long down the back, a badge standing up in front.
      const shell = kind === 'chiefHelmet' ? 0xf0eee6 : 0xe8b81e;
      const trim = kind === 'chiefHelmet' ? 0xb01c18 : 0x1c1c20;
      cap(shell, 0.026);
      for (const a of [0, Math.PI / 4, -Math.PI / 4]) {
        const rib = add(crown(), shell, g, 0, EDGE_Y, back);
        rib.scale.set(0.016, hi + 0.045, (Math.abs(a) > 0 ? (w + d) / 2 : d) + 0.032);
        rib.rotation.y = a;
      }
      band(trim, 0.041, EDGE_Y + 0.016, 0.028);
      const brim = add(cyl(1, 1, 1, 24), shell, g, 0, EDGE_Y - 0.004, back - 0.028);
      brim.scale.set(w + 0.062, 0.012, d + 0.1);
      brim.rotation.x = -0.07;
      const badge = add(box(0.085, 0.1, 0.012), trim, g, 0, EDGE_Y + 0.075, back + d + 0.034);
      badge.rotation.x = -0.16;
      const one = add(box(0.02, 0.06, 0.008), 0xf6d060, g, 0, EDGE_Y + 0.075, back + d + 0.043);
      one.rotation.x = -0.16;
      break;
    }
    case 'santa': {
      // A party-bag one: a fat wool brim, a cone that gives up halfway, and a bobble hanging off the side.
      const wool = 0xf2eee4;
      const red = 0xc4161c;
      cap(red, 0.016);
      band(wool, 0.036, EDGE_Y + 0.014, 0.044);
      add(cyl(0.066, 0.108, 0.075, 16), red, g, 0.006, top - 0.002, back - 0.012).rotation.z = -0.18;
      add(cyl(0.037, 0.068, 0.085, 12), red, g, 0.042, top + 0.052, back - 0.018).rotation.z = -0.75;
      add(cyl(0.018, 0.04, 0.1, 10), red, g, 0.115, top + 0.056, back - 0.02).rotation.z = -1.85;
      add(new THREE.IcosahedronGeometry(0.038, 1), wool, g, 0.172, top + 0.03, back - 0.02);
      break;
    }
    case 'headlamp':
      band(0x1c1c20, 0.006, EDGE_Y + 0.012, 0.026);
      add(cyl(0.03, 0.034, 0.03, 14), 0x2a2a30, g, 0, EDGE_Y + 0.012, back + d + 0.016).rotation.x =
        Math.PI / 2;
      add(cyl(0.025, 0.025, 0.004, 14), 0xfff6c0, g, 0, EDGE_Y + 0.012, back + d + 0.033).rotation.x =
        Math.PI / 2;
      break;
  }
}

/** Bends a hat to a big head, or back: every corner goes where the same spot of the everyday head went. */
export function shapeHat(hat: THREE.Object3D, big: BigKind | undefined): void {
  hat.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const plain = ((m.userData.plain as THREE.BufferGeometry | undefined) ??= m.geometry);
    if (!big) {
      m.geometry = plain;
      return;
    }
    // By the steps inside the hat, not by way of the world: the same hat has the same key wherever it is.
    const to = new THREE.Matrix4();
    for (let at: THREE.Object3D | null = m; at && at !== hat; at = at.parent) {
      at.updateMatrix();
      to.premultiply(at.matrix);
    }
    const key = `${plain.uuid}|${big}|${to.elements.map((x) => x.toFixed(4)).join()}`;
    m.geometry = shared(key, () => {
      const g = plain.clone();
      const from = to.clone().invert();
      const p = g.attributes.position!;
      const at = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        bigPoint(big, at.fromBufferAttribute(p, i).applyMatrix4(to)).applyMatrix4(from);
        p.setXYZ(i, at.x, at.y, at.z);
      }
      g.computeVertexNormals();
      return g;
    });
  });
}
