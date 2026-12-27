import type { Feet } from './sculpt/palette';
import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import { PLAZA_HOLDS } from './plazaKit';
import { napkinCollar } from './anchorKit';
import { deskPlant, DUFFEL_WEARS, dyed } from './bankKit';
import { CRASH_HOLDS, headphones } from './crashKit';
import { DONUT_WEARS } from './donutKit';
import { FIRE_WEARS } from './fireKit';
import { airTank, FIRE_HOLDS, harness } from './fireCrewKit';
import { MEDIC_HOLDS } from './medicKit';
import { BRAWL_HOLDS, BRAWL_WEARS, LIES, PRESSES } from './brawlKit';
import { boxCutter } from './pondKit';
import { DIAPER_HOLDS, DIAPER_WEARS } from './diaperKit';
import { THIRD_TIME_WEARS } from './thirdTimeKit';
import { lanyard, neckBrace, ODDBALL_HOLDS } from './setOddball';
import { bikeLock, PUMP_HOLDS } from './pumpCallKit';
import { HOME_HOLDS } from './homeKit';
import { pinchedPistol, waistGrip } from './quikFuelKit';
import { buildItem, ITEM_KINDS, type ItemKind } from './itemModels';
import { NO_BODY, patch, shove, swell, swellBy, type BodyFit } from './bodyFit';
import { BAND_MID, EDGE_DROP, EDGE_Y, EDGE_Z } from './sculpt/hatLine';
import { HAT } from './outfitKit';
import { PAPERWORK } from './paperwork';
import { GRIPS, HAND_AT, HELD_AT, HELD_SIZE, putInHand, spotOf } from './grips';
import { shellOf } from './bagClear';
import { createSwing, type Carrier, LEAVE_S, TAKE_S, taken, TURN_S, turned } from './heldMotion';
import { lyingLongGun } from './worldLongGuns';
import { dropModel, paint, PartKit, shine } from './partKit';
import { ownFlap } from './apron';
import { GOWN as GOWN_FALL, LAID, skirtShape } from './skirt';

/**
 * What people in a call's scene hold and wear on top of their clothes (`hold` and `wear` in an
 * incident's `stage`; the names are in docs/staging.md). Held things are built lying the way they
 * stand on a table (up +y) and turned into the fist here; worn things are built in the space of the
 * joint they hang from.
 */
const H = Math.PI / 2;

/** Things in a hand, standing on their base at the origin. */
const HOLDS: Record<string, () => THREE.Group> = {
  /** A turned table leg, held by the thin end; the top is where it broke off. */
  tableLeg: () =>
    new PartKit()
      .tube(0x7a4e2a, [0.036, 0.022, 0.5], [0, 0.22, 0], [0, 0, 0], 8)
      .tube(0x8a5a32, [0.044, 0.044, 0.04], [0, 0.4, 0], [0, 0, 0], 8)
      .tube(0x8a5a32, [0.05, 0.05, 0.1], [0, 0.5, 0], [0, 0, 0], 4)
      .tube(0xc79a62, [0.004, 0.04, 0.12], [0.012, 0.6, 0], [0, 0, 0.12], 5)
      .tube(0xb0834e, [0.004, 0.024, 0.08], [-0.022, 0.58, 0.014], [0.1, 0, -0.2], 5)
      .build('hold:tableLeg'),
  ...ODDBALL_HOLDS,
  ...BRAWL_HOLDS,
  ...PLAZA_HOLDS,
  ...FIRE_HOLDS,
  ...MEDIC_HOLDS,
  glass: () =>
    new PartKit()
      .add(paint(0x86aebc, 0.08), new THREE.CylinderGeometry(0.056, 0.042, 0.23, 12, 1, true), [0, 0.115, 0])
      .tube(0x9ab8c4, [0.043, 0.043, 0.02], [0, 0.01, 0])
      // The last of the foam, dried on the inside.
      .tube(0xf4ead0, [0.051, 0.049, 0.012], [0, 0.15, 0], [0, 0, 0], 12)
      .build('hold:glass'),
  // Pink, with a bite's worth of icing over the edge. Lies flat in the fist and stands up in a dog's teeth.
  donut: () =>
    new PartKit()
      .add(paint(0xc98a45), new THREE.TorusGeometry(0.062, 0.034, 10, 18), [0, 0.09, 0])
      .add(
        paint(0xf07fb4),
        new THREE.TorusGeometry(0.062, 0.03, 10, 18).scale(1.02, 1.02, 1),
        [0, 0.09, 0.009],
      )
      .build('hold:donut'),
  cup: () =>
    new PartKit()
      .tube(0xf0ece0, [0.038, 0.028, 0.11], [0, 0.055, 0])
      .tube(0x5a3a22, [0.041, 0.041, 0.012], [0, 0.115, 0])
      .tube(0xa87848, [0.0375, 0.033, 0.05], [0, 0.06, 0])
      .build('hold:cup'),
  // A petrol nozzle: the fist round its grip, the trigger behind a guard, the spout ahead and down, the
  // hose hanging from the end of the grip.
  nozzle: () =>
    new PartKit()
      .tube(0x14161a, [0.026, 0.03, 0.13], [0, 0.02, 0], [-0.15, 0, 0], 10)
      .box(0x1f7a3a, [0.066, 0.06, 0.17], [0, 0.105, 0.055], [0.12, 0, 0])
      .box(0x2f9a4c, [0.05, 0.02, 0.12], [0, 0.142, 0.05], [0.12, 0, 0])
      .box(0xf0ece0, [0.068, 0.024, 0.05], [0, 0.108, 0.05], [0.12, 0, 0])
      .box(0xc8ccd2, [0.014, 0.075, 0.012], [0, 0.045, 0.062], [0.25, 0, 0])
      .box(0x14161a, [0.022, 0.014, 0.1], [0, -0.035, 0.05])
      .box(0x14161a, [0.022, 0.12, 0.014], [0, 0.025, 0.1])
      .tube(0x3a3e46, [0.026, 0.026, 0.05], [0, 0.09, 0.155], [H + 0.12, 0, 0], 10)
      .tube(0xb4bac2, [0.017, 0.017, 0.13], [0, 0.075, 0.225], [H + 0.2, 0, 0], 10)
      .tube(0xb4bac2, [0.015, 0.017, 0.12], [0, 0.028, 0.325], [H + 0.75, 0, 0], 10)
      .tube(0x14161a, [0.02, 0.02, 0.12], [0, -0.09, -0.02], [0.3, 0, 0], 10)
      .tube(0x14161a, [0.02, 0.02, 0.2], [0, -0.22, -0.095], [0.65, 0, 0], 10)
      .tube(0x14161a, [0.02, 0.02, 0.22], [0, -0.39, -0.13], [-0.2, 0, 0], 10)
      .build('hold:nozzle'),
  extinguisher: () =>
    new PartKit()
      .tube(0xb02a22, [0.075, 0.075, 0.36], [0, -0.16, 0], [0, 0, 0], 14)
      .tube(0x14161a, [0.03, 0.05, 0.07], [0, 0.05, 0])
      .box(0x14161a, [0.03, 0.03, 0.14], [0, 0.09, 0.03])
      .tube(0x14161a, [0.012, 0.012, 0.3], [0.08, -0.08, 0.03], [0.15, 0, 0], 6)
      .build('hold:extinguisher'),
  /** Glenn's pot plant, held by the pot. */
  deskPlant: () => deskPlant(),
  keys: () =>
    new PartKit()
      .box(0x1c1e26, [0.034, 0.06, 0.016], [0, 0.03, 0])
      .add(shine(0xe04030, 1.2), new THREE.BoxGeometry(0.014, 0.012, 0.004), [0, 0.042, 0.009])
      .add(paint(0xc8ccd2, 0.35), new THREE.TorusGeometry(0.02, 0.003, 4, 10), [0, -0.005, 0])
      .box(0xc9a24a, [0.012, 0.06, 0.004], [0.012, -0.045, 0], [0, 0, 0.25])
      .box(0xc8ccd2, [0.012, 0.055, 0.004], [-0.012, -0.042, 0.003], [0, 0, -0.3])
      .build('hold:keys'),
  towel: () =>
    new PartKit()
      .box(0xe8e4d8, [0.12, 0.06, 0.09], [0, 0.02, 0], [0.2, 0.3, 0])
      .box(0xd8d2c0, [0.08, 0.12, 0.03], [0.02, -0.05, 0.02], [0.1, 0, 0.2])
      .box(0xb02a22, [0.06, 0.02, 0.05], [-0.01, 0.045, 0], [0.2, 0.3, 0])
      .build('hold:towel'),
  chips: () =>
    new PartKit()
      .box(0xe0a020, [0.15, 0.2, 0.05], [0, 0.1, 0])
      .box(0xd23a2a, [0.152, 0.06, 0.052], [0, 0.11, 0])
      .box(0xf6e8b0, [0.15, 0.014, 0.012], [0, 0.206, 0])
      .box(0xf6e8b0, [0.15, 0.014, 0.012], [0, -0.004, 0])
      .build('hold:chips'),
  milk: () =>
    new PartKit()
      .box(0xf4f4f0, [0.09, 0.15, 0.09], [0, 0.075, 0])
      .tube(0xf4f4f0, [0.022, 0.05, 0.04], [0, 0.17, 0])
      .tube(0x2a5ab0, [0.024, 0.024, 0.02], [0, 0.2, 0])
      .box(0x2a5ab0, [0.092, 0.05, 0.092], [0, 0.07, 0])
      .build('hold:milk'),
  /** Barbecue tongs, lying down, tips toward +x. */
  tongs: () =>
    new PartKit()
      .box(0xc8ccd2, [0.36, 0.01, 0.018], [0.1, 0.012, 0.022], [0, -0.1, 0])
      .box(0xc8ccd2, [0.36, 0.01, 0.018], [0.1, 0.012, -0.022], [0, 0.1, 0])
      .box(0x24262c, [0.05, 0.02, 0.03], [-0.07, 0.012, 0])
      .box(0x9aa0a8, [0.05, 0.03, 0.012], [0.27, 0.016, 0.036])
      .box(0x9aa0a8, [0.05, 0.03, 0.012], [0.27, 0.016, -0.036])
      .build('hold:tongs'),
  ...PAPERWORK,
  ...CRASH_HOLDS,
  ...PUMP_HOLDS,
  ...HOME_HOLDS,
  ...DIAPER_HOLDS,
  shotgun: () => lyingLongGun('shotgun', 'hold:shotgun'),
  rifle: () => lyingLongGun('rifle', 'hold:rifle'),
  lmg: () => lyingLongGun('lmg', 'hold:lmg'),
  pinchedPistol,
  boxCutter,
  /** The phone held up on its side to take a picture (with `photo` arms). */
  phoneUp: () => buildItem('phone'),
  phoneEar: () => buildItem('phone'),
  foodBagArm: () => CRASH_HOLDS.foodBag!(),
  // Lying along +x, like the phone: they stick out of the fist toward the reader.
  papers: () =>
    new PartKit()
      .box(0xf6f2e6, [0.24, 0.004, 0.17], [0.1, 0.004, 0], [0, 0.05, 0])
      .box(0xe8f0f6, [0.23, 0.004, 0.16], [0.11, 0.009, 0.008], [0, -0.07, 0.02])
      .box(0x8a8f98, [0.15, 0.002, 0.008], [0.11, 0.013, 0.03], [0, -0.07, 0.02])
      .box(0x8a8f98, [0.15, 0.002, 0.008], [0.11, 0.013, 0], [0, -0.07, 0.02])
      .box(0x8a8f98, [0.1, 0.002, 0.008], [0.09, 0.013, -0.03], [0, -0.07, 0.02])
      .build('hold:papers'),
  envelope: () =>
    new PartKit()
      .box(0xfbfaf4, [0.22, 0.008, 0.11], [0.1, 0.004, 0])
      .box(0xd8d4c6, [0.12, 0.002, 0.006], [0.1, 0.009, 0.02], [0, 0.5, 0])
      .box(0xd8d4c6, [0.12, 0.002, 0.006], [0.1, 0.009, -0.02], [0, -0.5, 0])
      .build('hold:envelope'),
  pen: () =>
    new PartKit()
      .tube(0x20304a, [0.008, 0.008, 0.13], [0, 0.02, 0])
      .tube(0xd8dce2, [0.008, 0.002, 0.02], [0, 0.095, 0])
      .build('hold:pen'),
};
/** Every name `hold` may use. */
export const HOLD_KINDS: readonly string[] = [
  ...Object.keys(HOLDS),
  ...ITEM_KINDS.filter((k) => k !== 'cuffs'),
];

/** One held or put-down thing, resting on its base at the origin. */
export function buildHold(kind: string): THREE.Group | null {
  const make = HOLDS[kind];
  if (make) return make();
  return HOLD_KINDS.includes(kind) ? buildItem(kind as ItemKind) : null;
}

/** A thing in the right hand, for a hand of `size` (hangs where held things do, HELD_AT). grips.ts says how. */
export function inFist(kind: string, size: number): THREE.Group | null {
  const model = buildHold(kind);
  if (!model) return null;
  const g = new THREE.Group();
  g.add(model);
  const grip = GRIPS[kind]!;
  putInHand(model, grip);
  // Everything turns and grows about the middle of the fist.
  const spot = new THREE.Group();
  spot.name = 'spot';
  spotOf(grip, spot.position);
  spot.quaternion.copy(model.quaternion);
  g.add(spot);
  g.updateMatrixWorld(true);
  spot.attach(model);
  // The hand's own place, undoing what the held things hang from.
  g.position
    .set(...HAND_AT)
    .sub(new THREE.Vector3(...HELD_AT))
    .divideScalar(HELD_SIZE);
  g.scale.setScalar(size / HELD_SIZE);
  return g;
}

/** The pen in the left hand of somebody signing something: the right hand's, in a mirror. */
export function penInLeft(size: number): THREE.Group {
  const g = new THREE.Group();
  const pen = buildHold('pen')!;
  putInHand(pen, GRIPS.pen!);
  g.add(pen);
  g.position.set(...HAND_AT);
  g.scale.set(-size, size, size);
  return g;
}

/** `head`: the skull's own size, so it fits a big head too; `neck`: the joint. */
export type WornOn =
  'spine' | 'neck' | 'head' | 'hips' | 'footL' | 'footR' | 'handL' | 'thighL' | 'thighR' | 'shinL' | 'shinR';
type Worn = {
  on: WornOn;
  /** `fit`: the body it goes on (bodyFit.ts). */
  make: (fit: BodyFit) => THREE.Group;
  update?: (g: THREE.Group, t: number) => void;
  /** The rest of it, for something that lies on more than one joint. */
  more?: readonly { on: WornOn; make: (fit: BodyFit) => THREE.Group }[];
};

/** Straps over both shoulders and a bag on the back, clear of whoever's back it is. `b` is how far it had to move. */
function backpack(hex: number, dark: number, fit: BodyFit): { k: PartKit; b: number } {
  const k = new PartKit();
  const b = -shove(fit, patch(0, 0.27, -0.155, 0.34, 0.4), [0, 0, -1]);
  k.box(hex, [0.36, 0.4, 0.17], [0, 0.27, b - 0.24]);
  k.tube(hex, [0.18, 0.18, 0.17], [0, 0.46, b - 0.24], [H, 0, 0], 12);
  k.box(dark, [0.28, 0.17, 0.05], [0, 0.17, b - 0.34]);
  k.box(dark, [0.29, 0.02, 0.055], [0, 0.265, b - 0.34]);
  k.box(dark, [0.08, 0.03, 0.03], [0, 0.65, b - 0.21]);
  for (const s of [-1, 1]) harness(k, fit, dark, s, 0.14, b);
  return { k, b };
}

const GOWN = 0xb7ced6;
/** How flat the gown is from front to back. */
const GOWN_Z = 0.86;
/** One cone of the gown, with the little pattern on it: radius at the top and bottom, height, middle. */
function gownPart(top: number, low: number, h: number, mid: number, fit: BodyFit): PartKit {
  const k = new PartKit();
  const cone = new THREE.CylinderGeometry(top, low, h, 36, 10).scale(1, 1, GOWN_Z).translate(0, mid, 0);
  k.add(paint(GOWN), swell(fit, cone, 0.012, GOWN_MOST), [0, 0, 0]);
  for (let i = 0; i < 30; i++) {
    const a = i * 2.4;
    const u = (i + 0.5) / 30;
    const r = low + (top - low) * u + 0.002;
    const [x, y, z] = [Math.sin(a) * r, mid - h / 2 + h * u, Math.cos(a) * r * GOWN_Z];
    const out = 1 + swellBy(fit, [x, y, z], 0.013, GOWN_MOST) / Math.hypot(x, z);
    k.box(0x6d93a6, [0.022, 0.022, 0.006], [x * out, y, z * out], [0, a, 0.78]);
  }
  return k;
}
/** How far it may bulge at the sides. */
const GOWN_MOST = 0.1;
/** The gown from the belly to the knees: soft, laid over the legs every frame (`LAID`). */
function gownSkirt(fit: BodyFit): THREE.Group {
  const geo = swell(fit, skirtShape(GOWN_FALL, { belly: 0, wide: 1 }, [1, 1]), 0.014, GOWN_MOST);
  const g = new THREE.Group();
  g.name = 'wear:gown';
  const m = new THREE.Mesh(ownFlap(geo), paint(GOWN));
  m.castShadow = m.receiveShadow = true;
  m.name = LAID;
  return g.add(m);
}
/** What the skirt hangs from: the front of it up to the collar, and the ties. */
function gownTop(fit: BodyFit): THREE.Group {
  const k = gownPart(0.255, 0.315, 0.38, 0.2, fit);
  for (const y of [0.14, 0.34]) {
    const z = -0.33 + y * 0.15;
    const back = shove(fit, patch(0, y, z * GOWN_Z, 0.1, 0.02), [0, 0, -1], 0.016);
    k.box(0xe6eef0, [0.1, 0.022, 0.012], [0, y, z * GOWN_Z - back], [0, 0, 0.3]);
  }
  return k.build('wear:gownTop');
}
function wristband(): THREE.Group {
  return new PartKit()
    .add(paint(0xf4f4ee, 0.4), new THREE.CylinderGeometry(0.082, 0.082, 0.035, 14, 1, true), [0, 0.05, 0])
    .box(0x3a6a9a, [0.03, 0.02, 0.004], [0, 0.05, 0.083])
    .build('wear:wristband');
}
/** A laced work boot over the bare foot. */
function boot(): THREE.Group {
  const k = new PartKit();
  k.add(paint(0x5a4028), new THREE.SphereGeometry(0.5, 12, 9).scale(0.31, 0.26, 0.62), [0, -0.205, 0.095]);
  k.tube(0x64482e, [0.115, 0.13, 0.16], [0, -0.11, -0.01], [0, 0, 0], 12);
  k.box(0x24201c, [0.25, 0.035, 0.58], [0, -0.287, 0.095]);
  for (let i = 0; i < 3; i++) k.box(0xd8c79a, [0.09, 0.01, 0.012], [0, -0.08 - i * 0.022, 0.14 + i * 0.045]);
  return k.build('wear:boot');
}

const steamMat = () =>
  new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
    fog: true,
  });
let steamShared: THREE.MeshBasicMaterial | null = null;
const PUFFS = 5;

/** Light in the air: added to what is behind it. `map` fades it out. */
const glow = (opacity: number, map: THREE.Texture) =>
  new THREE.MeshBasicMaterial({
    color: 0xfff2d0,
    map,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
/** A small grey picture made from a brightness at each (u, v). */
function fade(size: number, f: (u: number, v: number) => number): THREE.Texture {
  const px = new Uint8Array(size * size * 4);
  for (let i = 0; i < size * size; i++) {
    const b = 255 * f(((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size);
    px.set([b, b, b, 255], i * 4);
  }
  const t = new THREE.DataTexture(px, size, size);
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
const beamFade = () => fade(32, (_u, v) => v ** 2);
const haloFade = () =>
  fade(64, (u, v) => {
    const r = Math.min(1, 2 * Math.hypot(u - 0.5, v - 0.5));
    return (1 - r) ** 2.2;
  });
let lampMats: { beam: THREE.Material; glare: THREE.Material } | null = null;
const at0 = new THREE.Vector3();
const dir0 = new THREE.Vector3();
const to0 = new THREE.Vector3();
const s0 = new THREE.Vector3();
const q0 = new THREE.Quaternion();

/** Where a strap goes round the head: half its width, its height and half its depth, tipped like a hat. */
const HAT_BAND = [HAT.w + 0.004, EDGE_Y + BAND_MID - EDGE_DROP * EDGE_Z, HAT.d + 0.004] as const;
const TIPPED = [-Math.atan(EDGE_DROP), 0, 0] as const;

const WEARS: Record<string, Worn> = {
  /** A hospital gown over whatever else they have on, tied at the back (or not). */
  gown: { on: 'hips', make: gownSkirt },
  gownTop: { on: 'spine', make: gownTop },
  /** The paper band a hospital puts round a wrist. */
  wristband: { on: 'handL', make: wristband },
  bootL: { on: 'footL', make: boot },
  bootR: { on: 'footR', make: boot },
  ...FIRE_WEARS,
  ...BRAWL_WEARS,
  ...THIRD_TIME_WEARS,
  airTank: { on: 'spine', make: airTank },
  neckBrace: { on: 'neck', make: neckBrace },
  lanyard: { on: 'spine', make: lanyard },
  headphones: { on: 'spine', make: headphones },
  napkinCollar: { on: 'spine', make: napkinCollar },
  bikeLock: { on: 'hips', make: bikeLock },
  waistGrip: { on: 'hips', make: waistGrip },
  dyed: { on: 'spine', make: dyed },
  ...DUFFEL_WEARS,
  ...DONUT_WEARS,
  ...DIAPER_WEARS,
  backpack: { on: 'spine', make: (fit) => backpack(0x2c4a7a, 0x1a2c4c, fit).k.build('wear:backpack') },
  whiteBackpack: {
    on: 'spine',
    make: (fit) => backpack(0xf2f0e8, 0xb8b4a8, fit).k.build('wear:whiteBackpack'),
  },
  /** The white one with raw steaks in it: a pink wet patch, and a drip down the side. */
  steakBackpack: {
    on: 'spine',
    make: (fit) => {
      const { k, b } = backpack(0xf2f0e8, 0xb8b4a8, fit);
      const wet = paint(0xd8788a, 0.15);
      k.add(wet, new THREE.CircleGeometry(0.11, 12), [0.03, 0.36, b - 0.327], [0, Math.PI, 0]);
      k.add(wet, new THREE.CircleGeometry(0.06, 10), [-0.08, 0.32, b - 0.3275], [0, Math.PI, 0]);
      k.add(wet, new THREE.CircleGeometry(0.08, 10), [0.182, 0.2, b - 0.24], [0, H, 0]);
      k.add(wet, new THREE.CircleGeometry(0.08, 10), [-0.182, 0.2, b - 0.24], [0, -H, 0]);
      return k.build('wear:steakBackpack');
    },
  },
  /** The white one with a hot chicken in it: a spreading grease patch, and steam out of the top. */
  chickenBackpack: {
    on: 'spine',
    make: (fit) => {
      const { k, b } = backpack(0xf2f0e8, 0xb8b4a8, fit);
      const grease = paint(0xb07a2a, 0.12);
      k.add(grease, new THREE.CircleGeometry(0.1, 12), [0.05, 0.36, b - 0.327], [0, Math.PI, 0]);
      k.add(grease, new THREE.CircleGeometry(0.055, 10), [-0.06, 0.31, b - 0.3275], [0, Math.PI, 0]);
      k.add(grease, new THREE.CircleGeometry(0.075, 10), [0.182, 0.26, b - 0.24], [0, H, 0]);
      const g = k.build('wear:chickenBackpack');
      steamShared ??= steamMat();
      g.userData.back = b;
      for (let i = 0; i < PUFFS; i++) {
        const p = new THREE.Mesh(new THREE.IcosahedronGeometry(0.06, 1), steamShared);
        p.castShadow = p.receiveShadow = false;
        p.userData.puff = i / PUFFS;
        g.add(p);
      }
      return g;
    },
    update: (g, t) => {
      for (const p of g.children) {
        if (p.userData.puff === undefined) continue;
        const k = (t * 0.45 + Number(p.userData.puff)) % 1;
        p.position.set(
          0.05 * Math.sin(t * 1.3 + k * 9),
          0.62 + k * 0.5,
          Number(g.userData.back) - 0.25 - 0.07 * k,
        );
        p.scale.setScalar(0.35 + 1.1 * Math.sin(Math.PI * k));
      }
    },
  },
  /**
   * A headlamp that is on: strap, lamp, a beam that goes where the head goes, and a glare that fills
   * the camera when he looks straight at it. No real light.
   */
  headlamp: {
    on: 'head',
    make: () => {
      const k = new PartKit();
      const [w, , d] = HAT_BAND;
      const y = HAT_BAND[1];
      k.add(paint(0x1c1c20), new THREE.CylinderGeometry(0.97, 1, 0.03, 24).scale(w, 1, d), [0, y, 0], TIPPED);
      k.box(0x2a2a30, [0.07, 0.05, 0.03], [0, y, d + 0.01]);
      k.add(shine(0xfff6dc, 3), new THREE.CircleGeometry(0.022, 12), [0, y, d + 0.026]);
      const g = k.build('wear:headlamp');
      lampMats ??= { beam: glow(0.05, beamFade()), glare: glow(1, haloFade()) };
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.02, 1.1, 5, 18, 1, true).translate(0, -2.5, 0).rotateX(-H),
        lampMats.beam,
      );
      beam.position.set(0, y, d + 0.02);
      beam.rotation.x = 0.12;
      const glare = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), lampMats.glare);
      glare.position.set(0, y, d + 0.05);
      // Faces the camera, and grows the more squarely the lamp points at it.
      glare.onBeforeRender = (_r, _s, cam) => {
        glare.getWorldPosition(at0);
        glare.parent!.getWorldDirection(dir0);
        const on = Math.max(0, dir0.dot(to0.setFromMatrixPosition(cam.matrixWorld).sub(at0).normalize()));
        const size = 0.12 + 1.5 * on ** 6;
        glare.matrixWorld.compose(at0, q0.setFromRotationMatrix(cam.matrixWorld), s0.setScalar(size));
        glare.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, glare.matrixWorld);
      };
      for (const m of [beam, glare]) {
        m.castShadow = m.receiveShadow = false;
        m.frustumCulled = false;
        g.add(m);
      }
      return g;
    },
  },
};
/** Every name `wear` may use. */

/** Worn on a foot: part of the sculpted leg (anatomy.ts), so it fits, bends and bleeds like a shoe. */
const ON_FOOT: Record<string, Feet> = {
  sockL: { L: 'sock' },
  sandalL: { L: 'sandal' },
  sandalR: { R: 'sandal' },
  flipFlopL: { L: 'flipflop' },
  flipFlopR: { R: 'flipflop' },
};

/** `bare` and `bareHead` (the hat or mask is off) in a call are no models: the body itself changes (`setBare` and `setBareHead` in humanView.ts). */
export const WEAR_KINDS: readonly string[] = [...Object.keys(WEARS), ...Object.keys(ON_FOOT)];

export type Carry = {
  /** What is in the right hand (undefined: nothing). */
  hold(kind: string | undefined): void;
  /** Their phone is out: it takes the place of whatever they hold. */
  phone(out: boolean): void;
  kind(): string | undefined;
  /** False while something is on its way into the hand. */
  settled(): boolean;
  wear(kinds: readonly string[] | undefined): void;
  /** The body has another shape: what lies on it is made again to fit. */
  refit(): void;
  /** What hangs from the fist now: where it hangs, how it sits in the hand, and points all over it (its space). */
  hanging():
    | { spot: THREE.Object3D; rest: THREE.Quaternion; shell: readonly THREE.Vector3[]; hugged: boolean }
    | undefined;
  /** What is in the right hand that the left one takes hold of too. */
  inBoth(): { kind: string; spot: THREE.Object3D } | undefined;
  /** `by`: who carries it, once `bagClear.ts` has made room for it. */
  update(t: number, by?: Carrier): void;
};

/** The phone is one phone, however it is held, and the bag is one bag. */
const SAME: Record<string, string> = { phoneEar: 'phone', phoneUp: 'phone', foodBagArm: 'foodBag' };
const modelOf = (kind: string) => SAME[kind] ?? kind;
/** The grocery bag in the crook of the arm, against the chest. */
const HUGGED = 'foodBagArm';
const POCKET_S = 0.25;
const sizeOf = (kind: string) => GRIPS[kind]?.size ?? 1;

/** The things one body carries. Models are built when they first change, never per frame. */
export function createCarry(
  hand: THREE.Object3D,
  at: Record<WornOn, THREE.Object3D>,
  /** Something worn changes the body itself: other feet, or hair pressed under a strap. */
  onBody: (feet: Feet | undefined, strapped: boolean) => void = () => {},
  /** The body as it is now, in a joint's space. */
  fitOf: (on: WornOn) => BodyFit = () => NO_BODY,
  /** How big this body's hands are (1: a man's). */
  handSize: () => number = () => 1,
): Carry {
  type Lie = { p: THREE.Vector3; q: THREE.Quaternion; s: number };
  type Held = {
    kind: string;
    /** Turning from one way of being held to another. */
    start?: Lie;
    to?: Lie;
    g: THREE.Group;
    spot: THREE.Object3D;
    from: number;
    leaving: boolean;
    swing?: (t: number, by?: Carrier) => void;
    rest: THREE.Quaternion;
    shell?: THREE.Vector3[];
  };
  /** What is in the hand, and what is just leaving it. */
  let things: Held[] = [];
  let asked: string | undefined;
  let phoneOut = false;
  let heldKind: string | undefined;
  let clock: number | undefined;
  const change = () => {
    const kind = phoneOut ? 'phone' : asked;
    if (kind === heldKind) return;
    heldKind = kind;
    const before = things.find((h) => !h.leaving);
    const same = !!before && !!kind && modelOf(before.kind) === modelOf(kind);
    for (const h of things)
      if (!h.leaving) {
        h.leaving = true;
        // A phone goes down to the pocket in the hand.
        h.from = (clock ?? -Infinity) + (modelOf(h.kind) === 'phone' ? POCKET_S : 0);
      }
    const g = kind ? inFist(kind, handSize()) : null;
    if (!g) return;
    hand.add(g);
    const spot = g.getObjectByName('spot') ?? g.children[0]!;
    // Seen for the first time: they had it all along.
    const from = clock ?? -Infinity;
    const swing = GRIPS[kind!]?.hangs ? createSwing(spot) : undefined;
    const now: Held = {
      kind: kind!,
      g,
      spot,
      from,
      leaving: false,
      rest: spot.quaternion.clone(),
      ...(swing ? { swing } : {}),
    };
    if (same) {
      // The same phone, held another way: it turns over in the hand.
      now.to = { p: spot.position.clone(), q: spot.quaternion.clone(), s: 1 };
      now.start = { p: before.spot.position.clone(), q: before.spot.quaternion.clone(), s: sizeOf(before.kind) / sizeOf(kind!) }; // prettier-ignore
      before.from = -Infinity;
    }
    things.push(now);
  };
  let worn: { g: THREE.Group; update?: Worn['update'] }[] = [];
  let wornKey = '';
  let shod: Feet | undefined;
  let strapped = false;
  let kindsNow: readonly string[] = [];
  const dress = () => {
    for (const w of worn) dropModel(w.g);
    worn = kindsNow.flatMap((k) => {
      const def = WEARS[k];
      if (!def) return [];
      const g = def.make(fitOf(def.on));
      at[def.on].add(g);
      const rest = (def.more ?? []).map(({ on, make }) => {
        const m = make(fitOf(on));
        at[on].add(m);
        return { g: m };
      });
      return [{ g, ...(def.update ? { update: def.update } : {}) }, ...rest];
    });
  };
  return {
    hold(kind) {
      asked = kind;
      change();
    },
    phone(out) {
      phoneOut = out;
      change();
    },
    kind: () => heldKind,
    hanging() {
      const h = things.find((x) => !x.leaving && (x.swing || x.kind === HUGGED));
      return (
        h && {
          spot: h.spot,
          rest: h.rest,
          hugged: !h.swing,
          shell: (h.shell ??= shellOf(h.spot, h.swing ? -0.05 : undefined)),
        }
      );
    },
    inBoth() {
      const h = things.find((x) => !x.leaving && GRIPS[x.kind]?.other);
      return h && { kind: h.kind, spot: h.spot };
    },
    settled: () => things.every((h) => h.leaving || (clock ?? 0) - h.from >= Math.max(TAKE_S, TURN_S)),
    wear(kinds) {
      const key = kinds?.join() ?? '';
      if (key === wornKey) return;
      wornKey = key;
      const feet = (kinds ?? []).map((k) => ON_FOOT[k]).filter((f) => !!f);
      const now: Feet | undefined = feet.length ? Object.assign({}, ...feet) : undefined;
      const strap = !!kinds?.some(PRESSES);
      kindsNow = kinds ?? [];
      // Only when the body changes: it builds the whole of it again.
      if (now?.L !== shod?.L || now?.R !== shod?.R || strap !== strapped)
        onBody((shod = now), (strapped = strap));
      dress();
    },
    refit() {
      if (worn.length) dress();
    },
    update(t, by) {
      // A cut or a rewind shows things where they end up.
      const cut = clock !== undefined && (t < clock || t - clock > 0.5);
      clock = t;
      things = things.filter((h) => {
        if (cut) h.from = -Infinity;
        const s = t - h.from;
        if (h.leaving && s >= LEAVE_S) {
          dropModel(h.g);
          return false;
        }
        if (h.start && h.to && !h.leaving) {
          const k = turned(s);
          h.spot.position.lerpVectors(h.start.p, h.to.p, k);
          h.spot.quaternion.slerpQuaternions(h.start.q, h.to.q, k);
          h.spot.scale.setScalar(h.start.s + (1 - h.start.s) * k);
        } else h.spot.scale.setScalar(taken(s, h.leaving));
        h.swing?.(t, by);
        return true;
      });
      for (const w of worn) w.update?.(w.g, t);
    },
  };
}

/** Things people put down or dropped, lying where the frame says. */
export function createLitter(scene: THREE.Object3D): { apply(list: Frame['litter']): void } {
  let shown: Frame['litter'];
  let models: THREE.Group[] = [];
  return {
    apply(list) {
      if (list === shown) return;
      shown = list;
      for (const m of models) dropModel(m);
      models = (list ?? []).flatMap(({ item, pos, ry }) => {
        const m = buildHold(item);
        if (!m) return [];
        m.position.set(pos.x, pos.y, pos.z);
        m.rotation.y = ry;
        if (item === 'lostShoe') m.scale.setScalar(1.45);
        const lies = LIES[item];
        if (lies) {
          m.rotation.set(H, ry, item === 'bigFish' ? H : 0, 'YXZ');
          m.position.y += lies;
        }
        scene.add(m);
        return [m];
      });
    },
  };
}
