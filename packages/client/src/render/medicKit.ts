import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import type { HumanView } from './humanView';
import { dropModel, paint, PartKit, shine } from './partKit';
import { CHUNK } from './sculpt/body';
import { toon, toonUnique } from './style';

/**
 * What the ambulance crew carries, puts on people and leaves on the ground. What they have in their hand is
 * named in the frame (`medicHolds` in sim/src/emsPose.ts); the bag, the mask, the bandage and the sheet
 * come from `Frame.ems`.
 */
const H = Math.PI / 2;
const RED = 0xc4231a;
const STEEL = 0xb8bec6;
const clear = (hex: number, opacity: number) =>
  toon(hex, { transparent: true, opacity, side: THREE.DoubleSide, emissive: hex, emissiveIntensity: 0.12 });

/** A red bag with a white star on it, standing on its base with its handles up. */
function bag(k: PartKit, y: number): PartKit {
  k.box(RED, [0.2, 0.26, 0.44], [0, y, 0]);
  k.box(0x9c1a13, [0.21, 0.03, 0.45], [0, y + 0.08, 0]);
  for (const z of [-0.14, 0.14]) k.box(0xe8e6da, [0.206, 0.262, 0.03], [0, y, z]);
  for (const s of [-1, 1]) {
    k.box(0x9c1a13, [0.05, 0.15, 0.24], [s * 0.115, y - 0.04, 0]);
    for (const a of [0, 1, 2])
      k.box(0xffffff, [0.006, 0.12, 0.03], [s * 0.143, y - 0.03, 0], [(a * Math.PI) / 3, 0, 0]);
  }
  return k;
}

/** A sticky pad: white, with its picture of where it goes. */
const pad = (k: PartKit, [x, y, z]: readonly [number, number, number], turn: number): PartKit =>
  k
    .box(0xf4f2ea, [0.1, 0.135, 0.012], [x, y, z], [0, 0, turn])
    .box(0xe0671c, [0.055, 0.085, 0.016], [x, y, z], [0, 0, turn]);

/** Things in the right hand: +z points out along the arm, +y is up when the forearm is level (grips.ts has the hold). */
export const MEDIC_HOLDS: Record<string, () => THREE.Group> = {
  penlight: () =>
    new PartKit()
      .tube(0x2a2d34, [0.013, 0.013, 0.13], [0, 0.03, 0.05], [H, 0, 0], 8)
      .tube(STEEL, [0.016, 0.014, 0.03], [0, 0.03, 0.12], [H, 0, 0], 8)
      .add(shine(0xfff6d8, 4), new THREE.SphereGeometry(0.013, 8, 6), [0, 0.03, 0.137])
      .add(
        clear(0xfff6d8, 0.16),
        new THREE.CylinderGeometry(0.09, 0.012, 0.3, 12, 1, true),
        [0, 0.03, 0.29],
        [H, 0, 0],
      ) // prettier-ignore
      .build('hold:penlight'),
  gauze: () =>
    new PartKit()
      .tube(0xf4f1e6, [0.048, 0.048, 0.07], [0, 0.0, 0.06], [0, 0, H], 14)
      .tube(0xcfcabb, [0.018, 0.018, 0.074], [0, 0.0, 0.06], [0, 0, H], 10)
      .box(0xf4f1e6, [0.068, 0.006, 0.15], [0, -0.05, 0.12], [0.35, 0, 0])
      .build('hold:gauze'),
  narcan: () =>
    new PartKit()
      .box(0xf6f6f2, [0.06, 0.03, 0.045], [0, 0.02, 0.06])
      .tube(0xf6f6f2, [0.011, 0.018, 0.09], [0, 0.02, 0.12], [H, 0, 0], 10)
      .tube(0xd83a8a, [0.02, 0.02, 0.035], [0, 0.02, 0.025], [H, 0, 0], 10)
      .build('hold:narcan'),
  /** The bag they breathe for you with: between both hands, its mask away from them. */
  bagMask: () =>
    new PartKit()
      .add(
        paint(0x7a4fa8, 0.2),
        new THREE.SphereGeometry(0.1, 16, 10).scale(0.85, 0.85, 1.25),
        [0.14, 0.02, 0.02],
      )
      .tube(0xd8dce2, [0.026, 0.026, 0.07], [0.14, 0.02, 0.17], [H, 0, 0], 10)
      .add(
        clear(0xbfe4f0, 0.5),
        new THREE.CylinderGeometry(0.075, 0.03, 0.07, 14, 1, true),
        [0.14, 0.02, 0.24],
        [H, 0, 0],
      ) // prettier-ignore
      .add(paint(0x5aa0c8, 0.2), new THREE.TorusGeometry(0.074, 0.013, 6, 16), [0.14, 0.02, 0.275])
      .tube(0x9adfb0, [0.007, 0.007, 0.24], [0.14, -0.08, -0.12], [0.5, 0, 0], 5)
      .build('hold:bagMask'),
  /** One of the sticky pads of the defibrillator, its wire trailing. */
  defibPad: () =>
    pad(new PartKit(), [0.02, -0.02, 0.1], 0)
      .tube(0x2a2d34, [0.005, 0.005, 0.22], [0.17, -0.01, 0.105], [0.05, 0, H - 0.25], 5)
      .build('hold:defibPad'),
  /** The oxygen mask, on its way to somebody's face. */
  oxygen: () =>
    new PartKit()
      .add(
        clear(0xc4e8d4, 0.6),
        new THREE.SphereGeometry(0.075, 14, 10, 0, 7, 0, H).rotateX(-H),
        [0.1, -0.02, 0.1],
      )
      .tube(0x3f9a5c, [0.018, 0.022, 0.04], [0.1, -0.02, 0.02], [H, 0, 0], 10)
      .tube(0xd6e6ee, [0.006, 0.006, 0.36], [0.1, 0.14, -0.08], [-0.45, 0, 0], 5)
      .build('hold:oxygen'),
  /** The sheet, still folded, across both hands. */
  sheet: () =>
    new PartKit()
      .box(0xf1efe8, [0.46, 0.036, 0.24], [0.16, 0.003, 0.1])
      .box(0xdedbd0, [0.47, 0.006, 0.245], [0.16, 0.008, 0.1])
      .box(0xf1efe8, [0.44, 0.2, 0.02], [0.16, -0.1, 0.2], [0.12, 0, 0])
      .build('hold:sheet'),
  medicBoard: () => {
    const k = new PartKit();
    const tilt = [-0.3, 0, 0] as const;
    k.box(0x3a4048, [0.23, 0.012, 0.31], [0.05, 0.05, 0.13], tilt);
    k.box(0xf6f3e8, [0.2, 0.006, 0.27], [0.05, 0.06, 0.125], tilt);
    k.box(STEEL, [0.09, 0.02, 0.025], [0.05, 0.105, 0.265], tilt);
    for (let i = 0; i < 6; i++) k.box(i ? 0x8a9098 : RED, [i % 3 ? 0.15 : 0.11, 0.003, 0.008], [0.045, 0.034 + i * 0.012, 0.03 + i * 0.037], tilt); // prettier-ignore
    return k.build('hold:medicBoard');
  },
  /** A bag of fluid held up by its corner, its line hanging down. */
  drip: () => {
    const g = new PartKit()
      .add(clear(0xcfe6f2, 0.7), new THREE.BoxGeometry(0.14, 0.045, 0.22), [0, -0.17, 0.0])
      .box(0xf6f6f2, [0.1, 0.05, 0.07], [0, -0.17, 0.01])
      .box(0x2f5fa8, [0.08, 0.052, 0.018], [0, -0.17, 0.01])
      .tube(0x2a2d34, [0.02, 0.02, 0.2], [0, -0.09, 0.11], [0, 0, 0], 8)
      .tube(0x2f5fa8, [0.045, 0.045, 0.03], [0, 0.005, 0.11], [0, 0, 0], 10)
      .tube(0xe8eef2, [0.012, 0.012, 0.06], [0, -0.17, -0.14], [H, 0, 0], 6)
      .tube(0xd6e6ee, [0.006, 0.006, 0.44], [0, -0.196, -0.37], [H + 0.12, 0, 0], 5)
      .build('hold:drip');
    // Built lying along the arm: stood up, it hangs from its hook, which lies along +x.
    g.children.forEach((c) => (c as THREE.Mesh).geometry.rotateX(-H).rotateY(-H));
    return g;
  },
  /** The jump bag, hanging from the fist at their side. */
  jumpBag: () => {
    const k = bag(new PartKit(), -0.27);
    for (const s of [-1, 1]) k.add(paint(0x1c1c20), new THREE.TorusGeometry(0.11, 0.012, 5, 12, Math.PI), [s * 0.01, -0.13, 0], [0, H, 0]); // prettier-ignore
    k.tube(0x1c1c20, [0.026, 0.026, 0.2], [0, -0.024, 0], [H, 0, 0], 8);
    // The wrap's rubber ends, where the thumb rests.
    for (const z of [-0.085, 0.085]) k.tube(0x3a3e46, [0.045, 0.045, 0.03], [0, -0.024, z], [H, 0, 0], 10);
    const g = k.build('hold:jumpBag');
    // Its long way, and its handles, along +x.
    g.children.forEach((c) => (c as THREE.Mesh).geometry.rotateY(H));
    return g;
  },
};

/** The bag, open on the ground beside whoever they are treating: pockets, rolls, bottles, a mess. */
function groundBag(): THREE.Group {
  const k = new PartKit();
  k.box(RED, [0.28, 0.13, 0.46], [0, 0.07, 0]);
  k.box(0x3a0f0c, [0.24, 0.02, 0.42], [0, 0.132, 0]);
  // The lid, thrown back.
  k.box(RED, [0.26, 0.03, 0.46], [0.25, 0.06, 0], [0, 0, -0.35]);
  k.box(0xe8e6da, [0.2, 0.012, 0.36], [0.24, 0.084, 0], [0, 0, -0.35]);
  for (const [x, z, c] of [
    [-0.07, -0.15, 0xf4f1e6],
    [0.05, -0.13, 0xf4f1e6],
    [-0.06, 0.0, 0x5aa0c8],
  ] as const)
    k.tube(c, [0.04, 0.04, 0.06], [x, 0.16, z], [0, 0, 0], 12);
  for (let i = 0; i < 3; i++) k.tube([0xe6b422, 0x3f9a5c, 0xd8dce2][i]!, [0.018, 0.018, 0.09], [0.06, 0.17, 0.02 + i * 0.06], [0, 0, 0], 8); // prettier-ignore
  k.box(0x7a4fa8, [0.09, 0.05, 0.12], [-0.06, 0.16, 0.13], [0, 0.4, 0]);
  // Wrappers and a glove that missed.
  k.box(0xf4f1e6, [0.09, 0.004, 0.06], [-0.24, 0.006, 0.16], [0, 0.6, 0]);
  k.box(0xdfe6ea, [0.07, 0.004, 0.05], [-0.28, 0.006, -0.06], [0, -0.4, 0]);
  k.box(0x5a86c8, [0.06, 0.02, 0.09], [-0.2, 0.012, -0.2], [0, 1, 0]);
  return k.build('medic:bag');
}

/** The defibrillator beside it: a yellow case, a flat line, and two leads. */
function defib(): THREE.Group {
  const k = new PartKit();
  k.box(0xe6b422, [0.3, 0.2, 0.2], [0, 0.1, 0]);
  k.box(0x24262c, [0.31, 0.04, 0.21], [0, 0.03, 0]);
  k.box(0x0c1a16, [0.17, 0.11, 0.012], [-0.045, 0.125, 0.1]);
  k.add(shine(0x50ff80, 2.4), new THREE.BoxGeometry(0.15, 0.007, 0.004), [-0.045, 0.12, 0.109]);
  k.add(
    shine(0xff4030, 2),
    new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12),
    [0.09, 0.14, 0.103],
    [H, 0, 0],
  );
  k.box(0xf6f6f2, [0.05, 0.04, 0.008], [0.09, 0.085, 0.102]);
  k.add(paint(0x24262c), new THREE.TorusGeometry(0.075, 0.013, 6, 12, Math.PI), [0, 0.2, 0]);
  for (const s of [-1, 1]) k.tube(0x24262c, [0.006, 0.006, 0.4], [s * 0.05, 0.02, 0.28], [H, s * 0.25, 0], 5);
  return k.build('medic:defib');
}

let back: THREE.Material | null = null;
/** What it says on their back, in letters that shine: they like to point this out. */
function backPatch(): THREE.Group {
  if (!back) {
    const c = typeof document === 'undefined' ? null : document.createElement('canvas');
    if (!c) return new THREE.Group(); // no letters without a page to draw them on
    c.width = 256;
    c.height = 128;
    const x = c.getContext('2d')!;
    x.fillStyle = '#eef0e6';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '900 84px sans-serif';
    x.fillText('EMS', 128, 52);
    x.fillStyle = '#d8e23a';
    x.fillRect(8, 102, 240, 16);
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    back = toonUnique({
      map,
      transparent: true,
      alphaTest: 0.3,
      emissive: 0x8a8c80,
      emissiveIntensity: 0.12,
    });
  }
  const arc = 1.5;
  const geo = new THREE.CylinderGeometry(1, 0.98, 0.17, 14, 1, true, Math.PI - arc / 2, arc).scale(
    0.235,
    1,
    0.215,
  );
  const g = new THREE.Group();
  g.name = 'wear:emsBack';
  const m = new THREE.Mesh(geo, back);
  m.position.y = 0.3;
  g.add(m);
  return g;
}
export const MEDIC_WEARS = { emsBack: { on: 'spine' as const, make: backPatch } };

/** The mask on a patient's face, its bag of oxygen and the strap round the back; in the neck's space. */
export function oxygenMask(): THREE.Group {
  const k = new PartKit();
  k.add(
    clear(0xc4e8d4, 0.55),
    new THREE.SphereGeometry(0.062, 14, 10).scale(0.95, 1, 0.8),
    [0, 0.135, 0.108],
  );
  k.tube(0x3f9a5c, [0.016, 0.02, 0.035], [0, 0.115, 0.16], [H, 0, 0], 10);
  k.add(clear(0xdff2e6, 0.6), new THREE.BoxGeometry(0.06, 0.09, 0.03), [0, 0.055, 0.155]);
  k.add(paint(0x3f9a5c), new THREE.TorusGeometry(0.125, 0.006, 5, 20), [0, 0.15, 0], [H, 0, 0]);
  const g = k.build('medic:mask');
  g.scale.setScalar(CHUNK.neck![0]);
  return g;
}

/** Both pads on the chest: under one collarbone and on the ribs across from it. In the spine's space. */
const chestPads = (): THREE.Group =>
  pad(pad(new PartKit(), [-0.09, 0.34, 0.205], 0.35), [0.12, 0.13, 0.2], -0.3).build('medic:pads');

/** Where a bandage goes for each part of the body (`HIT_PARTS`): the joint, how far down it, how big round. */
type Wrap = readonly [joint: 'neck' | 'spine' | 'hips' | 'shoulderL' | 'elbowL' | 'shoulderR' | 'elbowR' | 'hipL' | 'kneeL' | 'hipR' | 'kneeR', y: number, rx: number, rz: number, h: number]; // prettier-ignore
const WRAPS: readonly Wrap[] = [
  ['neck', 0.42, 0.255, 0.26, 0.1],
  ['spine', 0.2, 0.225, 0.19, 0.17],
  ['hips', 0.02, 0.23, 0.19, 0.14],
  ['shoulderL', -0.12, 0.085, 0.085, 0.12],
  ['elbowL', -0.1, 0.078, 0.078, 0.12],
  ['shoulderR', -0.12, 0.085, 0.085, 0.12],
  ['elbowR', -0.1, 0.078, 0.078, 0.12],
  ['hipL', -0.14, 0.125, 0.125, 0.13],
  ['kneeL', -0.08, 0.11, 0.11, 0.12],
  ['hipR', -0.14, 0.125, 0.125, 0.13],
  ['kneeR', -0.08, 0.11, 0.11, 0.12],
];
/** Turns of white bandage, coming through red on one side. */
function bandage([, y, rx, rz, h]: Wrap): THREE.Group {
  const k = new PartKit();
  for (let i = 0; i < 3; i++)
    k.add(
      paint(i % 2 ? 0xe6e1d2 : 0xf6f3e8, 0.15),
      new THREE.CylinderGeometry(1, 1, h * 0.42, 18).scale(
        rx * (1 + (i % 2) * 0.02),
        1,
        rz * (1 + (i % 2) * 0.02),
      ),
      [0, y + (i - 1) * h * 0.3, 0],
      [0.05 * (i - 1), 0, 0.07 * (1 - i)],
    );
  k.add(paint(0x8a1410, 0.1), new THREE.CircleGeometry(h * 0.24, 10).scale(1.2, 0.9, 1), [
    rx * 0.2,
    y,
    rz * 1.03,
  ]);
  return k.build('medic:bandage');
}

/** Every part of a body the sheet hangs from: the joint, a point in its space, and how thick it is there. */
const LUMPS: readonly [keyof HumanView['pivots'], number, number][] = [
  ['neck', 0.34, 0.45],
  ['neck', 0.05, 0.2],
  ['spine', 0.32, 0.27],
  ['spine', 0.1, 0.26],
  ['hips', 0, 0.3],
  ['hipL', -0.12, 0.27],
  ['hipR', -0.12, 0.27],
  ['kneeL', 0, 0.25],
  ['kneeR', 0, 0.25],
  ['kneeL', -0.2, 0.2],
  ['kneeR', -0.2, 0.2],
  ['kneeL', -0.36, 0.23],
  ['kneeR', -0.36, 0.23],
  ['shoulderL', -0.1, 0.17],
  ['shoulderR', -0.1, 0.17],
  ['elbowL', 0, 0.16],
  ['elbowR', 0, 0.16],
  ['elbowL', -0.2, 0.2],
  ['elbowR', -0.2, 0.2],
  ['elbowL', -0.4, 0.25],
  ['elbowR', -0.4, 0.25],
];
const SHEET = { w: 1.6, l: 2.1, nx: 36, nz: 46 };
let sheetMat: THREE.Material | null = null;
function linen(): THREE.Material {
  if (sheetMat) return sheetMat;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f1efe8';
  x.fillRect(0, 0, 256, 256);
  // It has come through, about where it would.
  x.fillStyle = '#7a0f0c';
  for (const [px, py, r] of [
    [138, 104, 17],
    [150, 113, 11],
    [126, 112, 9],
    [160, 96, 5],
  ] as const) {
    x.beginPath();
    x.ellipse(px, py, r, r * 0.75, 0.4, 0, 7);
    x.fill();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return (sheetMat = toonUnique({ map, side: THREE.DoubleSide }));
}
/** A sheet laid over somebody as they lie: it hangs from what is under it and pools on the ground round them. */
function drape(h: HumanView, ground: (x: number, z: number) => number): THREE.Mesh {
  h.root.updateWorldMatrix(true, true);
  const p = new THREE.Vector3();
  const lumps = LUMPS.flatMap(([joint, y, r]) => {
    const o = h.pivots[joint];
    if (!o) return [];
    o.localToWorld(p.set(0, y, 0));
    return [{ x: p.x, y: p.y, z: p.z, r }];
  });
  const [head, hip] = [lumps[0]!, lumps[4]!];
  const yaw = Math.atan2(head.x - hip.x, head.z - hip.z);
  // Pulled right up over the face, whatever that leaves showing at the other end.
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const mid = { x: head.x - s * (SHEET.l / 2 - 0.62), z: head.z - c * (SHEET.l / 2 - 0.62) };
  const geo = new THREE.PlaneGeometry(SHEET.w, SHEET.l, SHEET.nx, SHEET.nz).rotateX(-H).rotateY(Math.PI);
  const at = geo.attributes.position!;
  const base = ground(mid.x, mid.z);
  for (let i = 0; i < at.count; i++) {
    const [lx, lz] = [at.getX(i), at.getZ(i)];
    const wx = mid.x + lx * c + lz * s;
    const wz = mid.z - lx * s + lz * c;
    const floor = ground(wx, wz) - base + 0.014;
    let y = floor;
    for (const l of lumps) {
      const d = Math.hypot(wx - l.x, wz - l.z);
      const top = l.y - base + Math.sqrt(Math.max(0, l.r ** 2 - Math.min(d, l.r * 0.8) ** 2)) + 0.02;
      const k = Math.max(0, Math.min(1, 1 - (d - l.r * 0.75) / (l.r * 0.4 + 0.16)));
      y = Math.max(y, floor + (top - floor) * k * k * (3 - 2 * k));
    }
    const low = Math.max(0, 1 - (y - floor) * 7);
    y += low * 0.018 * (1 + Math.sin(lx * 23 + lz * 9) * Math.sin(lz * 17 - lx * 5));
    at.setY(i, y);
    at.setX(i, lx + low * 0.02 * Math.sin(lz * 13));
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, linen());
  m.name = 'medic:sheet';
  m.position.set(mid.x, base, mid.z);
  m.rotation.y = yaw;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Draws what the crew has put down and put on people. `body` finds the body with a patient's id. */
export function createMedicKit(
  scene: THREE.Object3D,
  body: (id: string) => HumanView | undefined,
  ground: (x: number, z: number) => number,
) {
  let open: THREE.Group | null = null;
  let shocker: THREE.Group | null = null;
  let worn: { key: string; parts: THREE.Group[] } | null = null;
  const sheets = new Map<string, { mesh: THREE.Mesh; x: number; z: number }>();
  const lift = (id: string) => {
    const s = sheets.get(id);
    if (!s) return;
    s.mesh.removeFromParent();
    s.mesh.geometry.dispose();
    sheets.delete(id);
  };
  return {
    apply(e: Frame['ems']): void {
      if (e && !open) {
        // Made as they pull up, not as they kneel down.
        open = groundBag();
        shocker = defib();
        scene.add(open, shocker);
      }
      if (open && shocker) {
        open.visible = !!e?.kit;
        shocker.visible = !!e?.kit?.defib;
        if (e?.kit) {
          const { x, z, yaw } = e.kit;
          open.position.set(x, ground(x, z), z);
          open.rotation.y = yaw;
          const [dx, dz] = [x + Math.sin(yaw) * 0.42, z + Math.cos(yaw) * 0.42];
          shocker.position.set(dx, ground(dx, dz), dz);
          shocker.rotation.y = yaw + 2.4;
        }
      }
      const on = e?.on;
      const h = on && body(on.id);
      const key = h ? `${on.id}/${on.mask ?? ''}/${on.pads ?? ''}/${on.bandage ?? ''}` : '';
      if (key !== (worn?.key ?? '')) {
        worn?.parts.forEach(dropModel);
        worn = null;
        if (h) {
          const parts: THREE.Group[] = [];
          const hang = (joint: keyof HumanView['pivots'], g: THREE.Group) => {
            h.pivots[joint]?.add(g);
            parts.push(g);
          };
          if (on.mask) hang('neck', oxygenMask());
          if (on.pads) hang('spine', chestPads());
          const w = on.bandage !== undefined && WRAPS[on.bandage];
          if (w) hang(w[0], bandage(w));
          worn = { key, parts };
        }
      }
      const ids = e?.covered ?? [];
      for (const id of [...sheets.keys()]) if (!ids.includes(id)) lift(id);
      for (const id of ids) {
        const b = body(id);
        const s = sheets.get(id);
        if (!b?.root.visible || !b.pivots.hips) {
          lift(id);
          continue;
        }
        const at = b.pivots.hips.getWorldPosition(new THREE.Vector3());
        // Still settling, or somebody has kicked them.
        if (s && Math.hypot(s.x - at.x, s.z - at.z) < 0.04) continue;
        lift(id);
        const mesh = drape(b, ground);
        scene.add(mesh);
        sheets.set(id, { mesh, x: at.x, z: at.z });
      }
    },
  };
}
