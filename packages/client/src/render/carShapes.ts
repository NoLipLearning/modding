import { civilianTrim, wheelFace } from './civilianTrim';
import * as THREE from 'three';
import { CAR_ROOF } from '@ci/sim';
import { Kit, type Axle } from './carKit';
import { FOOTWELL, underCar } from './footwell';
import { elsewhere } from './elsewhere';
import { suvParts, suvRearDoor, SUV_REAR_DOOR, SUV_ROOF } from './suvShape';
import { TRUCK_DOOR, truckDoor, truckParts } from './truckShape';

/**
 * The shapes of the car bodies. A body is the extruded side profile (wheel arches cut out, hood and
 * trunk sloped, nose and tail pulled in), a hollow glass greenhouse on pillars, and the details
 * (bumpers, grille, lamps, door seams, handles, mirrors, wheels). Parts are merged per material key
 * and cached per body type, so every car of a type shares the same geometry.
 *
 * Visual only: the sim's footprint (about 1.82 x 4.7) is untouched and the front-door pivot and the
 * simulation seat anchors stay where they were. Car frame: +x to the driver's side, +z forward.
 */

/** The last two are only ever asked for by name (the $80 ticket stop); traffic never picks them. */
export type CarType = TrafficType | 'workTruck' | 'patrolSuv';
type TrafficType = 'sedan' | 'pickup' | 'hatch';
export const CAR_TYPES: readonly CarType[] = ['sedan', 'pickup', 'hatch'];

type Spec = {
  roof: number;
  /** Windshield base and top z. */
  fb: number;
  ft: number;
  /** Rear window base and top z. */
  rb: number;
  rt: number;
  /** Rear wheel z (front is +1.45). */
  rw: number;
  archR: number;
};
const SPECS: Record<TrafficType | 'patrolSuv', Spec> = {
  sedan: { roof: CAR_ROOF, fb: 0.95, ft: 0.7, rb: -1.62, rt: -1.28, rw: -1.45, archR: 0.42 },
  hatch: { roof: CAR_ROOF, fb: 0.95, ft: 0.7, rb: -2.08, rt: -1.88, rw: -1.45, archR: 0.42 },
  patrolSuv: { roof: SUV_ROOF, fb: 0.95, ft: 0.62, rb: -2.2, rt: -1.98, rw: -1.45, archR: 0.42 },
  pickup: { roof: CAR_ROOF, fb: 0.95, ft: 0.72, rb: -1.5, rt: -1.45, rw: -1.5, archR: 0.4 },
};

export const BELT = 0.96;
/** The metal floor under the front seats. */
export const CABIN_FLOOR = 0.4;
/** The front door's hinge, as the sim and the traffic stop expect it. */
export const DOOR_PIVOT = new THREE.Vector3(0.93, 0.62, 0.85);
export const doorPivot = (type: CarType): THREE.Vector3 => (type === 'workTruck' ? TRUCK_DOOR : DOOR_PIVOT);
/**
 * How far the stopped car's front door is drawn open, for the rules' `doorAngle`. They open it to 60 degrees, where
 * whoever gets out stands in the middle of it: nearly all the time in 40 stops. At 89 degrees it is beside them.
 */
export const drawnDoor = (angle: number): number => angle * 1.48;
export { SUV_REAR_DOOR };
/** Where the B-pillar (and the front door's rear edge) is. */
const BPILLAR = -0.3;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** The lower body: side profile extruded across, with a small chamfer, then the plan tapered. */
function bodyGeo(type: TrafficType): THREE.BufferGeometry {
  const sp = SPECS[type];
  const s = new THREE.Shape();
  const bot = 0.36;
  s.moveTo(-2.35, bot);
  s.lineTo(sp.rw - sp.archR, bot);
  s.absarc(sp.rw, bot, sp.archR, Math.PI, 0, true);
  s.lineTo(-0.3, bot);
  s.lineTo(0.03, FOOTWELL.under);
  s.lineTo(0.94, FOOTWELL.under);
  s.lineTo(0.97, bot);
  s.lineTo(1.45 - sp.archR, bot);
  s.absarc(1.45, bot, sp.archR, Math.PI, 0, true);
  s.lineTo(2.35, bot);
  s.lineTo(2.35, 0.66);
  s.lineTo(2.3, 0.84);
  s.lineTo(2.05, 0.9);
  s.lineTo(1.6, 0.94);
  s.lineTo(1.0, BELT);
  // Hollow from the pedals to the back seat, for everybody's legs.
  s.lineTo(0.88, BELT);
  s.lineTo(FOOTWELL.front, FOOTWELL.metal);
  s.lineTo(FOOTWELL.back, FOOTWELL.metal);
  s.lineTo(FOOTWELL.back, CABIN_FLOOR);
  s.lineTo(-0.72, CABIN_FLOOR);
  s.lineTo(-0.72, 0.505);
  s.lineTo(-0.986, 0.505);
  s.lineTo(-0.986, BELT);
  if (type === 'sedan') {
    s.lineTo(-1.7, BELT);
    s.lineTo(-2.05, 0.98);
    s.lineTo(-2.3, 0.93);
    s.lineTo(-2.35, 0.74);
  } else if (type === 'hatch') {
    s.lineTo(-2.2, BELT);
    s.lineTo(-2.33, 0.88);
    s.lineTo(-2.35, 0.74);
  } else {
    s.lineTo(-1.52, BELT);
    s.lineTo(-1.52, 0.86);
    s.lineTo(-2.35, 0.86);
  }
  s.lineTo(-2.35, bot);
  const depth = 1.74;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelOffset: -0.03,
    bevelSegments: 1,
    curveSegments: 4,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  const pos = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const t = smooth((Math.abs(z) - 1.5) / 0.85);
    pos.setX(i, pos.getX(i) * (1 - (z > 0 ? 0.11 : 0.08) * t));
  }
  g.computeVertexNormals();
  return g;
}

/** Everything that hangs on the front door (or sits where it would): panel, window, handle, mirror. */
function doorParts(k: Kit, s: number, o: THREE.Vector3, sp: Spec, police: boolean): void {
  const X = (lx: number) => o.x + s * lx;
  const P = (wx: number, wy: number, wz: number) =>
    V(X(wx - DOOR_PIVOT.x), o.y + wy - DOOR_PIVOT.y, o.z + wz - DOOR_PIVOT.z);
  const gy = sp.roof - 0.05;
  k.box('door', 0.05, 0.6, 1.15, X(-0.005), o.y + 0.04, o.z - 0.575);
  k.box('chrome', 0.03, 0.03, 0.17, X(0.04), o.y + 0.22, o.z - 0.95);
  k.box('chrome', 0.02, 0.02, 1.12, X(0.015), o.y + 0.35, o.z - 0.575);
  k.quad(
    'glassDoor',
    P(0.8, 0.97, sp.fb),
    P(0.71, gy, sp.ft),
    P(0.71, gy, BPILLAR),
    P(0.8, 0.97, BPILLAR),
    V(s, 0.2, 0),
  );
  // A frame round it, or the glass of an open door hangs in the air like a sheet of paper.
  const frame = [P(0.8, 0.97, sp.fb), P(0.71, gy, sp.ft), P(0.71, gy, BPILLAR), P(0.8, 0.97, BPILLAR)];
  for (let i = 0; i < 3; i++) k.strut('trim', frame[i]!, frame[i + 1]!, 0.03, 0.03);
  if (!police) {
    k.box('lining', 0.065, 0.55, 1.14, X(-0.062), o.y + 0.055, o.z - 0.575);
    k.box('lining', 0.104, 0.065, 0.62, X(-0.13), o.y + 0.144, o.z - 0.552);
    k.box('chrome', 0.015, 0.026, 0.144, X(-0.104), o.y + 0.242, o.z - 0.371);
    k.box('trim', 0.014, 0.037, 1.13, X(0.028), o.y - 0.064, o.z - 0.575);
  }
  // Mirror: stalk, housing and a bright back.
  k.box('trim', 0.1, 0.03, 0.03, X(0.03), o.y + 0.44, o.z - 0.07);
  k.box('door', 0.1, 0.09, 0.2, X(0.09), o.y + 0.44, o.z - 0.07);
  k.box('chrome', 0.09, 0.07, 0.012, X(0.09), o.y + 0.44, o.z - 0.176);
}

function carParts(k: Kit, type: TrafficType, police: boolean): void {
  const sp = SPECS[type];
  const { roof, fb, ft, rb, rt } = sp;
  const gy = roof - 0.05;
  const top = roof - 0.03;
  // Under the body, so the arches and the gap below the doors read as dark.
  underCar(k);
  // Greenhouse: roof, pillars (the B-pillar blacked out), glass.
  k.box('paint', 1.56, 0.07, ft - rt + 0.18, 0, roof - 0.035, (ft + rt) / 2);
  // Pressed up a little in the middle, or it is a slab. A patrol car has its number there.
  if (!police) k.box('paint', 1.3, 0.02, ft - rt - 0.08, 0, roof + 0.008, (ft + rt) / 2);
  for (const s of [-1, 1]) {
    k.strut('paint', V(s * 0.82, BELT, fb), V(s * 0.72, top, ft), 0.07, 0.07);
    k.strut('paint', V(s * 0.82, BELT, rb), V(s * 0.72, top, rt), 0.1, 0.07);
    k.strut('trim', V(s * 0.82, BELT, BPILLAR), V(s * 0.72, top, BPILLAR), 0.07, 0.07);
    k.quad(
      'glass',
      V(s * 0.8, 0.97, BPILLAR),
      V(s * 0.71, gy, BPILLAR),
      V(s * 0.71, gy, rt),
      V(s * 0.8, 0.97, rb),
      V(s, 0.2, 0),
    );
  }
  k.quad('glass', V(-0.8, 0.97, fb), V(0.8, 0.97, fb), V(0.71, gy, ft), V(-0.71, gy, ft), V(0, 0.5, 1));
  k.quad('glass', V(-0.8, 0.97, rb), V(0.8, 0.97, rb), V(0.71, gy, rt), V(-0.71, gy, rt), V(0, 0.4, -1));
  k.box('trim', 1.6, 0.04, 0.1, 0, 0.975, fb + 0.06);
  // Light on the windscreen (on the passenger's half, clear of the driver's face), and two wipers on it.
  const pane = (x: number, u: number) =>
    V(x * (1 - 0.11 * u), 0.97 + (gy - 0.97) * u + 0.006, fb + (ft - fb) * u + 0.018);
  for (const [x, wide] of [
    [-0.62, 0.11],
    [-0.45, 0.045],
  ] as const)
    k.quad(
      'glint',
      pane(x, 0.12),
      pane(x + wide, 0.12),
      pane(x + wide + 0.26, 0.88),
      pane(x + 0.26, 0.88),
      V(0, 0.5, 1),
    );
  // Thin lines are drawn flat: as rods they cost six times as much for the same picture.
  const line = (a: THREE.Vector3, b: THREE.Vector3, wide: THREE.Vector3) =>
    k.quad('trim', a, b, b.clone().add(wide), a.clone().add(wide), V(0, 1, 0.2));
  for (const x of [-0.6, 0.12]) line(pane(x, 0.02), pane(x + 0.5, 0.13), V(0, 0.018, -0.008));
  // The gaps round the hood.
  for (const s of [-1, 1]) line(V(s * 0.7, 0.965, 1.12), V(s * 0.655, 0.908, 2.05), V(0.014, 0, 0));
  line(V(-0.655, 0.908, 2.043), V(0.655, 0.908, 2.043), V(0, 0, 0.014));
  if (type === 'hatch') {
    // Cargo floor behind the back seat, a roof spoiler and a wiper.
    k.box('trim', 1.5, 0.01, 0.8, 0, BELT + 0.006, -1.78);
    k.box('paint', 1.5, 0.04, 0.2, 0, roof + 0.03, rt - 0.12);
    k.box('trim', 0.2, 0.02, 0.02, 0, 1.3, rb - 0.03);
  }
  if (type === 'pickup') {
    // The bed: floor, side walls, tailgate; a bulge on the hood.
    k.quad(
      'dark',
      V(-0.83, 0.885, -2.35),
      V(0.83, 0.885, -2.35),
      V(0.83, 0.885, -1.51),
      V(-0.83, 0.885, -1.51),
      V(0, 1, 0),
    );
    // They follow the body's taper and come down over its rounded edge: a gap there drew a broken black line.
    for (const s of [-1, 1]) k.box('paint', 0.1, 0.41, 0.84, s * 0.82, 1.035, -1.93, 0, s * 0.087, 0);
    k.box('paint', 1.68, 0.41, 0.07, 0, 1.035, -2.33);
    k.box('trim', 1.7, 0.04, 0.12, 0, 1.25, -2.33);
    k.box('paint', 0.6, 0.07, 0.84, 0, 0.946, 1.58, 0.07);
    const [low, high, back] = [0.95, 1.05, rt - 0.09];
    k.quad(
      'trim',
      V(-0.85, low, back),
      V(0.85, low, back),
      V(0.85, high, back),
      V(-0.85, high, back),
      V(0, 0, -1),
    );
    k.quad(
      'trim',
      V(-0.85, high, back),
      V(0.85, high, back),
      V(0.85, high, back + 0.04),
      V(-0.85, high, back + 0.04),
      V(0, 1, 0),
    );
  }
  // Patrol cars retain the original solid body.
  // Bumpers (a straight middle and angled corners), grille, lamps.
  for (const z of [2.3, -2.3]) {
    k.box('bumper', 1.5, 0.22, 0.2, 0, 0.46, z);
    for (const s of [-1, 1])
      k.box('bumper', 0.42, 0.24, 0.3, s * 0.79, 0.46, z * 0.955, 0, s * 0.5 * Math.sign(z), 0);
    k.box('dark', 1.4, 0.06, 0.1, 0, 0.35, z * 1.005);
  }
  k.box('dark', 1.0, 0.17, 0.08, 0, 0.67, 2.35);
  if (!police) civilianTrim(k, type);
  // A pickup's lamps stand out past its tailgate, which hangs over their top half.
  const out = type === 'pickup' ? 0.025 : 0;
  for (const s of [-1, 1]) {
    k.box('dark', 0.42, 0.17, 0.05, s * 0.62, 0.745, 2.315);
    k.box('head', 0.36, 0.13, 0.06, s * 0.62, 0.745, 2.33);
    k.box('amber', 0.14, 0.07, 0.06, s * 0.68, 0.58, 2.33);
    k.box('dark', 0.42, 0.18, 0.05, s * 0.6, 0.84, -2.31);
    k.box('tail', 0.38, 0.14, 0.06, s * 0.6, 0.84, -2.33 - out);
    k.box('amber', 0.14, 0.07, 0.06, s * 0.68, 0.7, -2.335);
    // Sills and wheel arch trim.
    k.box('sill', 0.06, 0.1, 1.9, s * 0.915, 0.42, 0);
    for (const wz of [1.45, sp.rw]) {
      const t = new THREE.TorusGeometry(sp.archR + 0.015, 0.032, 4, 8, Math.PI);
      k.put('trim', t, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.9, 0.36, wz));
    }
  }
  k.cyl('chrome', 0.04, 0.2, 6, 0.5, 0.3, -2.4, Math.PI / 2, 0, 0);
  // Doors: the rear door panel and the seams; the front door is separate (it can swing open).
  for (const s of [-1, 1]) {
    // The body's cut-out starts a little ahead of the door: closed, or its bulkhead shows as a dark strip.
    k.box('paint', 0.03, 0.56, 0.08, s * 0.884, 0.68, 0.89);
    if (!police) {
      k.box('trim', 0.014, 0.037, 0.985, s * 0.958, 0.556, -0.81);
      k.box('lining', 0.06, 0.55, 0.988, s * 0.867, 0.674, -0.81);
    }
    k.box('door', 0.05, 0.6, 1.0, s * 0.925, 0.66, -0.81);
    k.box('chrome', 0.03, 0.03, 0.17, s * 0.96, 0.86, -1.15);
    k.box('chrome', 0.02, 0.02, 1.0, s * 0.94, 0.97, -0.81);
    for (const z of [0.85, BPILLAR, -1.32]) k.box('trim', 0.014, 0.6, 0.014, s * 0.952, 0.66, z);
  }
  // Wheels: tyre, rim, dark spokes and a bright cap, outer face only.
  const wheel = (s: number, wz: number) => {
    const wx = s * 0.86;
    k.cyl('rubber', 0.34, 0.24, 16, wx, 0.34, wz);
    if (!police) return wheelFace(k, type, s, wz);
    k.cyl('rim', 0.22, 0.25, 10, wx + s * 0.005, 0.34, wz);
    for (let i = 0; i < 5; i++)
      k.box('trim', 0.02, 0.4, 0.045, wx + s * 0.13, 0.34, wz, (i * Math.PI) / 5, 0, 0);
    k.cyl('chrome', 0.075, 0.03, 8, wx + s * 0.135, 0.34, wz);
  };
  for (const [key, z] of [
    ['F', 1.45],
    ['B', sp.rw],
  ] as const)
    k.axle({ key, r: 0.34, z }, () => [-1, 1].forEach((s) => wheel(s, z)));
  if (police) {
    // Light bar (red on the driver's side, blue on the other), push bar, spotlight and antenna.
    k.box('dark', 1.34, 0.05, 0.34, 0, roof + 0.025, -0.2);
    k.box('dark', 1.3, 0.02, 0.3, 0, roof + 0.16, -0.2);
    for (const s of [-1, 1]) {
      k.box('dark', 0.06, 0.12, 0.36, s * 0.66, roof + 0.08, -0.2);
      for (const x of [0.22, 0.48]) k.box(s > 0 ? 'red' : 'blue', 0.24, 0.1, 0.28, s * x, roof + 0.1, -0.2);
    }
    k.box('clear', 0.18, 0.1, 0.28, 0, roof + 0.1, -0.2);
    for (const s of [-1, 1]) {
      k.box(s > 0 ? 'red' : 'blue', 0.22, 0.05, 0.03, s * 0.3, 0.745, 2.385);
      k.box('push', 0.06, 0.5, 0.06, s * 0.4, 0.6, 2.46);
      k.box('push', 0.05, 0.05, 0.15, s * 0.4, 0.5, 2.4);
    }
    for (const y of [0.45, 0.76]) k.box('push', 0.95, 0.06, 0.06, 0, y, 2.46);
    k.cyl('trim', 0.05, 0.12, 8, 0.85, 1.2, 0.78, Math.PI / 2, 0, 0);
    k.cyl('clear', 0.04, 0.02, 8, 0.85, 1.2, 0.85, Math.PI / 2, 0, 0);
    k.cyl('trim', 0.012, 1.0, 5, 0.55, 1.47, -1.9, 0, 0, 0);
    k.put('trim', new THREE.SphereGeometry(0.03, 5, 4), new THREE.Matrix4().setPosition(0.55, 1.98, -1.9));
  }
}

export type CarGeo = {
  body: Record<string, THREE.BufferGeometry>;
  door: Record<string, THREE.BufferGeometry>;
  /** The patrol SUV's right rear door, about its own hinge. */
  rearDoor?: Record<string, THREE.BufferGeometry>;
  /** Its wheels: the parts are in `body`, under the axle's key. */
  axles: Axle[];
};
const cache = new Map<string, CarGeo>();

/** As the Unity version makes it, where there is one. */
function theirs(type: CarType, police: boolean): CarGeo | null {
  const name = `${type}${police ? ' police' : ''}`;
  const body = elsewhere.vehicle?.(`car ${name}`);
  const door = body && elsewhere.vehicle!(`door ${name}`);
  if (!door) return null;
  const rear = type === 'patrolSuv' ? elsewhere.vehicle!('rear door patrolSuv')?.parts : undefined;
  return { body: body.parts, axles: body.axles, door: door.parts, ...(rear && { rearDoor: rear }) };
}
function drawn(type: CarType, police: boolean): CarGeo {
  const k = new Kit();
  const truck = type === 'workTruck';
  if (truck) truckParts(k);
  else if (type === 'patrolSuv') suvParts(k);
  else {
    carParts(k, type, police);
    k.put('paint', bodyGeo(type));
  }
  const hang = (kit: Kit, s: number, o: THREE.Vector3) =>
    truck ? truckDoor(kit, s, o) : doorParts(kit, s, o, SPECS[type], police);
  const at = doorPivot(type);
  const body = k.build();
  const d = new Kit();
  hang(d, 1, V(0, 0, 0));
  const door = d.build();
  // The passenger-side front door sits fixed on the body: build it into the body set.
  const k2 = new Kit();
  hang(k2, -1, V(-at.x, at.y, at.z));
  const fixed = k2.build();
  // And the driver-side one, used when the car has no opening door.
  const k3 = new Kit();
  hang(k3, 1, V(at.x, at.y, at.z));
  const fixedR = k3.build();
  for (const [k4, g] of Object.entries(fixed)) body[`L:${k4}`] = g;
  for (const [k4, g] of Object.entries(fixedR)) body[`R:${k4}`] = g;
  const c: CarGeo = { body, door, axles: k.axles };
  if (type === 'patrolSuv') {
    const kr = new Kit();
    suvRearDoor(kr, -1, V(0, 0, 0));
    c.rearDoor = kr.build();
  }
  return c;
}

/** The merged geometry of a body type (shared by every car of it). */
export function carGeometry(type: CarType, police: boolean): CarGeo {
  const key = `${type}:${police}`;
  let c = cache.get(key);
  if (!c) {
    c = theirs(type, police) ?? drawn(type, police);
    cache.set(key, c);
  }
  return c;
}

/** Wheels sit 1.45 from the middle, the rear ones per body type. */
export const SPEC_OF = SPECS;
