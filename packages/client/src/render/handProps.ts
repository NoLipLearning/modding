import * as THREE from 'three';
import { deskPlant } from './bankKit';
import { PAPERWORK } from './paperwork';
import { PartKit } from './partKit';
import { toon } from './style';

/**
 * What the officer's own hands hold during a gesture, placed in hand space (handRig.ts: wrist at the
 * origin, fingers +y, thumb +x on the right hand, palm +z). Written for the right hand; `flip` -1 puts
 * a thing on the thumb's side of a left one.
 */
type Make = (flip: 1 | -1) => THREE.Object3D;

/** A flat thing (long side +x, face +y) lying along the fingers, its face the way the palm faces. */
const FLAT = new THREE.Matrix4().makeBasis(
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
  new THREE.Vector3(1, 0, 0),
);
const lay = (o: THREE.Object3D, x: number, y: number, z: number, turn = 0): THREE.Object3D => {
  const g = new THREE.Group();
  o.applyMatrix4(FLAT);
  g.add(o);
  g.position.set(x, y, z);
  g.rotation.z = turn;
  return g;
};
/** Between the tips of the pinching thumb and finger (handPoses.ts `pinch`). */
export const PINCH = { x: 0.04, y: 0.108, z: 0.074 };

const MAKE: Record<string, Make> = {
  notepad: (f) =>
    lay(
      new PartKit()
        .box(0x20242e, [0.15, 0.007, 0.1], [0.075, 0.0035, 0])
        .box(0xf4f1e6, [0.142, 0.012, 0.094], [0.074, 0.013, 0])
        .box(0x8a9098, [0.012, 0.02, 0.09], [0.146, 0.01, 0])
        .box(0x3a4a80, [0.004, 0.001, 0.07], [0.115, 0.0195, 0.004])
        .box(0x3a4a80, [0.004, 0.001, 0.055], [0.098, 0.0195, -0.003])
        .box(0x3a4a80, [0.004, 0.001, 0.066], [0.081, 0.0195, 0.002])
        .build('hold:notepad'),
      0.004 * f,
      0.055,
      0.022,
    ),
  /** Standing on the open palm. */
  plant: (f) => {
    const g = new THREE.Group();
    const p = deskPlant();
    p.rotation.x = Math.PI / 2;
    g.add(p);
    g.position.set(0.004 * f, 0.075, 0.03);
    g.scale.setScalar(0.72);
    return g;
  },
  ticketBook: (f) => lay(PAPERWORK.ticketBook!(), 0.004 * f, 0.045, 0.022),
  license: (f) =>
    lay(
      new PartKit()
        .box(0xe8eef4, [0.058, 0.002, 0.09], [0.029, 0.001, 0])
        .box(0x2a5ab0, [0.011, 0.001, 0.09], [0.0525, 0.0024, 0])
        .box(0xc49a78, [0.03, 0.001, 0.024], [0.024, 0.0024, -0.028])
        .box(0x3a2a20, [0.008, 0.001, 0.024], [0.037, 0.0026, -0.028])
        .box(0x3a3c44, [0.004, 0.001, 0.04], [0.038, 0.0024, 0.015])
        .box(0x3a3c44, [0.004, 0.001, 0.034], [0.028, 0.0024, 0.012])
        .box(0x3a3c44, [0.004, 0.001, 0.038], [0.018, 0.0024, 0.014])
        .build('hold:license'),
      (PINCH.x - 0.012) * f,
      PINCH.y - 0.008,
      PINCH.z - 0.004,
      0.15 * f,
    ),
  pen: (f) => {
    const g = new THREE.Group();
    const p = new PartKit()
      .tube(0x14161c, [0.0062, 0.0062, 0.13], [0, 0, 0])
      .tube(0xc8ccd2, [0.0062, 0.0014, 0.02], [0, -0.075, 0])
      .tube(0xc8ccd2, [0.0066, 0.0066, 0.014], [0, 0.057, 0])
      .build('hold:pen');
    g.add(p);
    // From the web of the thumb, out past the fingertips.
    const down = new THREE.Vector3(-0.62 * f, 0.6, 0.5).normalize();
    p.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), down);
    g.position.set(PINCH.x * f, PINCH.y, PINCH.z);
    return g;
  },
  cuffs: (f) => {
    const g = new THREE.Group();
    const m = toon(0xb8bec8, { smooth: true });
    const ring = (y: number, turn: number) => {
      const o = new THREE.Mesh(new THREE.TorusGeometry(0.031, 0.0052, 6, 18, Math.PI * 1.75), m);
      o.position.set(0, y, 0);
      o.rotation.set(0, turn, 0.4);
      return o;
    };
    const link = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0028, 5, 10), m);
    link.position.y = 0.043;
    const link2 = link.clone();
    link2.position.y = 0.055;
    link2.rotation.y = Math.PI / 2;
    g.add(ring(0.008, 0.2), link, link2, ring(0.092, 1.1));
    g.position.set(PINCH.x * f, PINCH.y + 0.012, PINCH.z);
    g.rotation.x = 0.5;
    return g;
  },
  /** The shoulder mic in the palm, its curly cord running back down the arm. */
  mic: (f) => {
    const g = new PartKit()
      .box(0x15181e, [0.05, 0.075, 0.03], [0, 0, 0])
      .box(0x2a2f38, [0.042, 0.03, 0.006], [0, 0.015, 0.017])
      .box(0x4a515c, [0.034, 0.003, 0.002], [0, 0.022, 0.021])
      .box(0x4a515c, [0.034, 0.003, 0.002], [0, 0.015, 0.021])
      .box(0x4a515c, [0.034, 0.003, 0.002], [0, 0.008, 0.021])
      .box(0xe0862a, [0.006, 0.028, 0.012], [0.027, 0.004, 0])
      .build('hold:mic') as THREE.Object3D;
    const cord = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const r = new THREE.Mesh(
        new THREE.TorusGeometry(0.0075, 0.0026, 5, 9),
        toon(0x15181e, { smooth: true }),
      );
      r.rotation.x = Math.PI / 2;
      r.position.set(0, -0.043 - i * 0.0075, i * 0.0022);
      cord.add(r);
    }
    g.add(cord);
    g.position.set(0.002 * f, 0.085, 0.046);
    return g;
  },
  gauze: (f) => {
    const g = new PartKit()
      .tube(0xf4efe2, [0.026, 0.026, 0.055], [0, 0, 0], [0, 0, Math.PI / 2])
      .tube(0xc84a40, [0.009, 0.009, 0.057], [0, 0, 0], [0, 0, Math.PI / 2])
      .build('hold:gauze');
    g.position.set(0.004 * f, 0.09, 0.05);
    return g;
  },
  /** The folded spike strip, across both hands. */
  strip: (f) => {
    const k = new PartKit().box(0x1a1c20, [0.3, 0.04, 0.03], [0.12 * f, 0, 0]);
    for (let i = 0; i < 9; i++)
      k.box(0xc8ccd2, [0.008, 0.02, 0.008], [(0.12 + (i - 4) * 0.033) * f, 0.026, 0]);
    const g = k.build('hold:strip');
    g.position.set(0, 0.088, 0.05);
    return g;
  },
};

export const HAND_PROPS = Object.keys(MAKE);
export function handProp(kind: string, side: 'L' | 'R'): THREE.Object3D {
  const p = MAKE[kind]!(side === 'L' ? -1 : 1);
  p.traverse((o) => (o.frustumCulled = false));
  return p;
}
