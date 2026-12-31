import { hangAxles } from './wheels';
import { trimSheet, upholstery } from './civilianTrim';
import * as THREE from 'three';
import { toon, toonUnique } from './style';
import { carTypeFor, hash } from '@ci/sim';
import { buildInterior } from './carInterior';
import { isGlass, paneSetter } from './carPanes';
import { putTheirs } from './carKit';
import { mesh, plateTex, std } from './materials';
import { DOOR_PIVOT, SPEC_OF, SUV_REAR_DOOR, carGeometry, doorPivot, type CarType } from './carShapes';
import { TRUCK_GLASS_DROP, TRUCK_PLATE } from './truckShape';
import { doorFrontTex, doorRearTex, unitTex } from './carLivery';
import { LIVERIES, liveryOf, type Livery } from '../cosmetics';

export type { CarType } from './carShapes';
export type CarParams = {
  color: number;
  police?: boolean;
  plate?: string;
  door?: boolean;
  headOn?: boolean;
  tailOn?: boolean;
  /** Body type; by default picked from the plate and colour so the same car always looks the same. */
  type?: CarType;
  /** The plate this car wore in traffic: it keeps that car's body and seats once it is pulled over. */
  was?: string;
};
export type CarView = {
  group: THREE.Group;
  door: THREE.Group | null;
  /** The patrol SUV's right rear door: `rotation.y` from 0 (shut) to about 1.15 (open). */
  rearDoor?: THREE.Group;
  /** The ambulance's doors, radians from shut: both back ones (left, right), and the cab's. */
  openBack?(left: number, right?: number): void;
  openCab?(left: number, right: number): void;
  /** Winds the driver's window: 0 open to 1 shut (only the work truck's moves; it starts open). */
  setWindow?(shut: number): void;
  /** Takes out the windows that are broken (one bit each, see `PANES` in the sim's `carGlass.ts`). */
  setGlass?(broken: number): void;
  /** Patrol cars: the trunk lid (turns up about its hinge) and what's inside (spike strips first). */
  trunk?: { lid: THREE.Group; inside: THREE.Group; strips: THREE.Object3D[] };
  lightMats: { red: THREE.MeshToonMaterial; blue: THREE.MeshToonMaterial } | null;
  /** Turns the wheels for so many metres driven (backwards when below zero), the front ones steered (rad). */
  roll?(metres: number, steer?: number): void;
  /** Its own headlight and tail light materials, for a car that flashes when it is unlocked. */
  lamps?: { head: THREE.MeshToonMaterial; tail: THREE.MeshToonMaterial };
};

/** Materials every car shares, built once (so no new shader appears mid-play). */
let shared: {
  trim: THREE.Material;
  dark: THREE.Material;
  chrome: THREE.Material;
  rim: THREE.Material;
  rubber: THREE.Material;
  amber: THREE.Material;
  clear: THREE.Material;
  push: THREE.Material;
  glass: THREE.Material;
  /** The work truck's wind-up window: enough sky in it to see that it is shut. */
  glint: THREE.Material;
  pane: THREE.Material;
  white: THREE.Material;
  bumper: THREE.Material;
  bumperP: THREE.Material;
  ground: THREE.Material;
  tint: THREE.Material;
  tint2: THREE.Material;
  tintSuv: THREE.Material;
  seat: THREE.Material;
  primer: THREE.Material;
  strap: THREE.Material;
  tape: THREE.Material;
  paper: THREE.Material;
} | null = null;

/** A soft dark oval for under a car: the contact shadow that plants it on the road. */
function groundShadowTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 64, 4, 32, 64, 62);
  g.addColorStop(0, 'rgba(0,0,0,0.95)');
  g.addColorStop(0.6, 'rgba(0,0,0,0.8)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, 64, 128);
  return new THREE.CanvasTexture(c);
}

type LiveryMats = {
  paint: THREE.Material;
  door: THREE.Material;
  decal: { front: THREE.Material; rear: THREE.Material };
};
/** The patrol car's paint and door pictures per livery, built once each (when picked, in the menu). */
const liveries = new Map<string, LiveryMats>();
let activeLivery = 'classic';
/** The patrol SUV's own paint: all dark, gold lettering. Not in the locker; it comes with the car. */
const SUV_LIVERY: Livery = {
  ...LIVERIES[0]!,
  id: 'patrolSuv',
  paint: 0x151922,
  door: 0x151922,
  ground: '#12151f',
  ink: '#e8c25a',
  accent: '#8d9098',
};
function liveryMats(id: string): LiveryMats {
  let m = liveries.get(id);
  if (!m) {
    const l = id === SUV_LIVERY.id ? SUV_LIVERY : liveryOf(id);
    const decal = (map: THREE.Texture) =>
      toonUnique({ map, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m = {
      paint: std(l.paint, 0.32, 0.55),
      door: std(l.door, 0.35, 0.4),
      decal: { front: decal(doorFrontTex(l)), rear: decal(doorRearTex(l)) },
    };
    liveries.set(id, m);
  }
  return m;
}
/** Picks the patrol car livery for cars built from now on (the car views rebuild on a change). */
export function setLivery(id: string): void {
  activeLivery = LIVERIES.some((l) => l.id === id) ? id : 'classic';
  liveryMats(activeLivery);
}
export const currentLivery = (): string => activeLivery;
function mats() {
  shared ??= {
    trim: std(0x1c1e23, 0.7),
    dark: std(0x07080a, 0.9),
    chrome: std(0xa6acb6, 0.25, 0.9),
    rim: std(0x9ca2ac, 0.3, 0.8),
    rubber: std(0x0b0b0d, 0.9),
    amber: toon(0xff9a1a, { emissive: 0xff8010, emissiveIntensity: 0.5 }),
    clear: toon(0xe4ecff, { emissive: 0xcfdcff, emissiveIntensity: 0.4 }),
    push: std(0x3a3f4a, 0.6, 0.4),
    // Clear enough to see the seats, dash and driver through (playtest: at 0.9 metalness and
    // 0.42 opacity the windows read as solid black panels, so the interiors looked solid).
    glass: toonUnique({
      color: 0x1a2630,
      raw: true,
      roughness: 0.08,
      metalness: 0.25,
      transparent: true,
      opacity: 0.2,
      // Faces and blood are see-through pictures too: glass that writes depth wipes them off whoever is behind it.
      depthWrite: false,
    }),
    glint: toonUnique({ color: 0xe4f2ff, raw: true, transparent: true, opacity: 0.42, depthWrite: false }),
    pane: toonUnique({ color: 0x9fc0d8, raw: true, transparent: true, opacity: 0.34, depthWrite: false }),
    white: std(0xf2f3f6, 0.35, 0.4),
    // The work truck's: blacked-out back glass, a primer panel, the strap and tape holding it together.
    tint: std(0x0c1016, 0.1),
    tintSuv: std(0x0b0c0e, 0.1),
    // The patrol SUV's: a rear door window you can see a face through, and the plastic bench.
    tint2: toonUnique({ color: 0x0c1016, raw: true, transparent: true, opacity: 0.72, depthWrite: false }),
    seat: std(0x3a3c42, 0.7),
    primer: std(0x7d7f80, 0.9),
    strap: std(0xe07818, 0.8),
    tape: std(0xb01818, 0.6),
    paper: std(0xe8e4d8, 0.9),
    bumper: std(0x2b2d33, 0.6, 0.2),
    bumperP: std(0x15161a, 0.6, 0.2),
    ground: toonUnique({
      map: groundShadowTex(),
      raw: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
    }),
  };
  return shared;
}

const roofDecals = new Map<string, THREE.Material>();
const plates = new Map<string, THREE.Material>();
/** One picture for each plate: every car that drove by used to leave a new one on the graphics card. */
function plateMatOf(plate: string): THREE.Material {
  let m = plates.get(plate);
  if (!m) plates.set(plate, (m = toonUnique({ map: plateTex(plate), roughness: 0.5 })));
  return m;
}
function unitMat(unit: string): THREE.Material {
  let m = roofDecals.get(unit);
  if (!m) {
    m = toonUnique({
      map: unitTex(unit),
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    roofDecals.set(unit, m);
  }
  return m;
}

const CASTS = new Set(['paint', 'door', 'rubber', 'trim', 'bumper', 'dark']);

/** Adds a car's merged parts to `into`, each with the material its key names. */
function addParts(
  into: THREE.Object3D,
  geos: Record<string, THREE.BufferGeometry>,
  mat: (key: string) => THREE.Material | null,
): void {
  for (const [k, geo] of Object.entries(geos)) {
    const m = mat(k);
    if (!m) continue;
    const part = k.replace(/^[LRFBN]:/, '');
    // Glass panes get their own copy of the shared geometry, so a shot-out pane can be collapsed.
    const glass = isGlass(part);
    const me = new THREE.Mesh(glass ? geo.clone() : geo, m);
    me.userData.part = part;
    // (Which front door it belongs to: the one on the car's left, or on its right.)
    if (/^[LR]:/.test(k)) me.userData.door = k[0] === 'R' ? 1 : -1;
    // (Goes where the bumper goes.)
    if (k.startsWith('N:')) me.userData.bumper = true;
    me.castShadow = CASTS.has(part);
    me.receiveShadow = true;
    into.add(me);
  }
}

const decalPlane = (
  w: number,
  h: number,
  m: THREE.Material,
  x: number,
  y: number,
  z: number,
  parent: THREE.Object3D,
  ry: number,
): THREE.Mesh => {
  const p = mesh(new THREE.PlaneGeometry(w, h), m, { x, y, z }, parent, false);
  p.rotation.y = ry;
  p.receiveShadow = false;
  return p;
};

/**
 * The patrol car's trunk (plan 08, step K1): a lid hinged at the back window that the car views
 * lift when an officer opens it, and what is inside: two spike strips, a pair of cones, the
 * first-aid bag and a box of donuts. The inside is only shown while the lid is up.
 */
function buildTrunk(
  g: THREE.Group,
  paint: THREE.Material,
  unit: THREE.Material,
): { lid: THREE.Group; inside: THREE.Group; strips: THREE.Object3D[] } {
  const DECK = 0.992;
  const lid = new THREE.Group();
  lid.position.set(0, DECK + 0.012, -1.62);
  g.add(lid);
  if (!putTheirs('trunk lid', lid, { paint, unit }, (key) => key === 'paint')) {
    mesh(new THREE.BoxGeometry(1.58, 0.04, 0.72), paint, { x: 0, y: 0.02, z: -0.36 }, lid);
    // Its back edge comes down over the tail, which slopes away under it.
    mesh(new THREE.BoxGeometry(1.5, 0.1, 0.04), paint, { x: 0, y: -0.03, z: -0.7 }, lid);
    const num = mesh(new THREE.PlaneGeometry(0.36, 0.36), unit, { x: 0, y: 0.042, z: -0.38 }, lid, false);
    num.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
  }
  const inside = new THREE.Group();
  inside.visible = false;
  g.add(inside);
  const y = DECK + 0.01;
  const theirs = putTheirs('trunk', inside, {}, (key) => key === '#c4202a');
  // A dark liner so the tray reads as a hole, not as paint.
  if (!theirs)
    mesh(new THREE.BoxGeometry(1.5, 0.012, 0.66), std(0x15161a, 0.95), { x: 0, y, z: -1.97 }, inside, false);
  const strips: THREE.Object3D[] = [];
  const stripMat = std(0x2a2a2a, 0.8);
  const spikeMat = std(0xe8c21a, 0.6);
  for (const z of [-1.8, -1.95]) {
    const s = new THREE.Group();
    s.position.set(-0.2, y + 0.035, z);
    inside.add(s);
    strips.push(s);
    if (putTheirs('trunk strip', s)) continue;
    mesh(new THREE.BoxGeometry(0.95, 0.05, 0.1), stripMat, { x: 0, y: 0, z: 0 }, s, false);
    for (let i = 0; i < 6; i++)
      mesh(
        new THREE.BoxGeometry(0.06, 0.03, 0.11),
        spikeMat,
        { x: -0.4 + i * 0.16, y: 0.035, z: 0 },
        s,
        false,
      );
  }
  if (theirs) return { lid, inside, strips };
  const cone = std(0xff6a1a, 0.7);
  for (const x of [0.45, 0.62]) {
    const c = mesh(new THREE.ConeGeometry(0.08, 0.3, 8), cone, { x, y: y + 0.08, z: -2.12 }, inside, false);
    c.rotation.z = Math.PI / 2;
  }
  // First-aid bag, red with a white cross.
  mesh(
    new THREE.BoxGeometry(0.34, 0.18, 0.22),
    std(0xc4202a, 0.8),
    { x: 0.48, y: y + 0.09, z: -1.83 },
    inside,
  );
  const cross = std(0xffffff, 0.8);
  mesh(new THREE.BoxGeometry(0.12, 0.004, 0.035), cross, { x: 0.48, y: y + 0.182, z: -1.83 }, inside, false);
  mesh(new THREE.BoxGeometry(0.035, 0.004, 0.12), cross, { x: 0.48, y: y + 0.182, z: -1.83 }, inside, false);
  // The donuts. Evidence, technically.
  const box = mesh(
    new THREE.BoxGeometry(0.38, 0.08, 0.3),
    std(0xf3a6c6, 0.8),
    { x: -0.45, y: y + 0.04, z: -2.17 },
    inside,
    false,
  );
  box.rotation.y = 0.15;
  return { lid, inside, strips };
}

export function buildCar(pos: THREE.Vector3Like, p: CarParams, parent: THREE.Object3D): CarView {
  const g = new THREE.Group();
  g.position.set(pos.x, pos.y, pos.z);
  g.userData.car = { paint: p.color };
  parent.add(g);
  const sh = mats();
  const plate = p.plate ?? 'HC-0000';
  const suv = !!p.police && p.type === 'patrolSuv';
  const type: CarType = suv
    ? 'patrolSuv'
    : p.police
      ? 'sedan'
      : p.type && p.type !== 'patrolSuv'
        ? p.type
        : carTypeFor(p.was ?? plate, p.color);
  const truck = type === 'workTruck';
  const lv = p.police ? liveryMats(suv ? SUV_LIVERY.id : activeLivery) : null;
  const paint = lv ? lv.paint : std(p.color, 0.32, 0.55);
  const head = toonUnique({
    color: suv ? 0x4a4e55 : 0xb8bfc4,
    emissive: 0xfff2d8,
    emissiveIntensity: p.headOn ? 7 : 0,
  });
  const tail = toonUnique({
    color: 0x2a0505,
    emissive: 0xff1a10,
    emissiveIntensity: p.tailOn ? 3.5 : 0.3,
  });
  const red = p.police ? toonUnique({ color: 0x330000, emissive: 0xff1010, emissiveIntensity: 0 }) : null;
  const blue = p.police ? toonUnique({ color: 0x000033, emissive: 0x1a40ff, emissiveIntensity: 0 }) : null;
  const door = lv ? lv.door : paint;
  const bySide = (k: string): THREE.Material | null => {
    switch (k) {
      case 'lining':
        return sh.trim;
      case 'buckle':
        return std(0xb42922, 0.8);
      case 'details':
        return trimSheet();
      case 'fabric':
        return truck ? std(0x5f5e5c, 0.9) : upholstery(hash(p.was ?? plate));
      case 'paint':
        return paint;
      case 'door':
        return door;
      case 'sill':
        return lv ? lv.door : sh.trim;
      case 'bumper':
        return p.police ? sh.bumperP : sh.bumper;
      case 'head':
        return head;
      case 'tail':
        return tail;
      case 'red':
        return red;
      case 'blue':
        return blue;
      case 'glass':
        return sh.glass;
      case 'tint':
        return suv ? sh.tintSuv : sh.tint;
      case 'glassDoor':
        return suv ? sh.tint2 : sh.glass;
      default:
        return (sh as unknown as Record<string, THREE.Material>)[k] ?? null;
    }
  };

  const geo = carGeometry(type, !!p.police);
  // 'L:' and 'R:' parts are the fixed front doors (the driver's is missing when the car has an opening one).
  // 'F:' and 'B:' parts are the wheels, which turn (wheels.ts).
  addParts(g, geo.body, (k) =>
    /^[FB]:/.test(k) || (k.startsWith('R:') && p.door) ? null : bySide(k.replace(/^[LRN]:/, '')),
  );
  const roll = hangAxles(g, geo.axles, (into, at) =>
    addParts(into, geo.body, (k) => (k.startsWith(`${at}:`) ? bySide(k.slice(2)) : null)),
  );

  // Plates: rear on every car, front where there's no push bar.
  const plateMat = plateMatOf(plate);
  const rear = mesh(
    new THREE.PlaneGeometry(0.52, 0.26),
    plateMat,
    { x: 0, y: truck ? TRUCK_PLATE.rear.y : 0.72, z: truck ? TRUCK_PLATE.rear.z : suv ? -2.385 : -2.372 },
    g,
    false,
  );
  rear.rotation.y = Math.PI;
  if (!p.police)
    // (Screwed to the bumper: it goes where that goes.)
    mesh(
      new THREE.PlaneGeometry(0.52, 0.26),
      plateMat,
      { x: 0, y: truck ? TRUCK_PLATE.front.y : 0.46, z: truck ? TRUCK_PLATE.front.z : 2.406 },
      g,
      false,
    ).userData.part = 'frontPlate';

  if (!truck) buildInterior(g, { police: p.police, suv, key: `${p.was ?? p.plate ?? ''}:${p.color}` });
  // Planted on the road (playtest: cars looked like they floated). A dark underbody fills the see-
  // through gap under the sills, and a soft contact shadow sits under the whole car.
  const sh0 = mats();
  // The chassis, lower under the footwell so it doesn't lie over the floor in there (length, height, y, z).
  const chassis =
    truck || putTheirs('chassis', g, { dark: sh0.dark! })
      ? []
      : [
          [2.05, 0.2, 0.27, -1.025],
          [1, 0.11, 0.225, 0.5],
          [1.05, 0.2, 0.27, 1.525],
        ];
  for (const [l, h, y, z] of chassis as [number, number, number, number][])
    mesh(new THREE.BoxGeometry(1.62, h, l), sh0.dark, { x: 0, y, z }, g, false);
  const shadow = mesh(
    new THREE.PlaneGeometry(truck ? 2.7 : 2.5, truck ? 6.7 : 5.4),
    sh0.ground,
    { x: 0, y: 0.015, z: 0 },
    g,
    false,
  );
  shadow.name = 'shade';
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = -1;
  shadow.receiveShadow = false;
  const view: CarView = { group: g, door: null, lightMats: null, lamps: { head, tail }, roll };
  const roof = SPEC_OF[suv ? 'patrolSuv' : 'sedan'].roof;

  if (p.police) {
    // Door lettering, and the unit number on the roof and the trunk.
    const sx = [-1, 1] as const;
    for (const s of sx) {
      if (s < 0 || !p.door)
        decalPlane(1.02, 0.51, lv!.decal.front, s * 0.951, 0.66, DOOR_PIVOT.z - 0.575, g, (s * Math.PI) / 2).userData.door = s; // prettier-ignore
      if (!suv || s > 0) decalPlane(0.9, 0.45, lv!.decal.rear, s * 0.951, 0.66, -0.81, g, (s * Math.PI) / 2);
    }
    const unit = String(parseInt(/\d+/.exec(plate)?.[0] ?? '12', 10) || 12);
    const um = unitMat(unit);
    for (const [w, y, z] of [
      [0.5, roof + 0.004, -0.85],
      [0.36, 0.99, -2.0],
    ] as const) {
      if (suv && y < 1) continue;
      const d = mesh(new THREE.PlaneGeometry(w, w), um, { x: 0, y, z }, g, false);
      d.rotation.set(-Math.PI / 2, Math.PI, 0, 'YXZ');
      d.receiveShadow = false;
    }
    view.lightMats = { red: red as THREE.MeshToonMaterial, blue: blue as THREE.MeshToonMaterial };
    if (!suv) view.trunk = buildTrunk(g, paint, um);
    if (geo.rearDoor) {
      const rd = new THREE.Group();
      rd.position.copy(SUV_REAR_DOOR);
      g.add(rd);
      addParts(rd, geo.rearDoor, bySide);
      decalPlane(0.9, 0.45, lv!.decal.rear, -0.021, 0.04, -0.49, rd, -Math.PI / 2);
      view.rearDoor = rd;
    }
  }
  if (p.door) {
    const pivot = new THREE.Group();
    pivot.position.copy(doorPivot(type));
    g.add(pivot);
    addParts(pivot, geo.door, (k) =>
      k === 'door' ? door : k === 'glassDoor' ? (truck ? sh.pane : sh.glass) : bySide(k),
    );
    if (p.police) decalPlane(1.02, 0.51, lv!.decal.front, 0.0305, 0.04, -0.575, pivot, Math.PI / 2);
    view.door = pivot;
    const pane = truck ? pivot.children.find((o) => o.userData.part === 'glassDoor') : undefined;
    if (pane) {
      view.setWindow = (shut) => {
        const k = Math.min(1, Math.max(0, shut));
        // It leans in a little as it goes up, but never so far out that it shows through the door.
        pane.position.set(0.04 * (1 - k), -TRUCK_GLASS_DROP * (1 - k), 0);
        pane.visible = k > 0.03;
      };
      view.setWindow(0);
    }
  }
  view.setGlass = paneSetter(g, type);
  if (type === 'pickup') {
    // Something in the bed, the same every time for this truck.
    const h = hash(plate);
    const crate = std(0x9b7a4e, 0.9);
    const tarp = std([0x2b4a7a, 0x7a3b2b, 0x3b6a3f][h % 3]!, 0.9);
    if (h % 3 !== 2 && !putTheirs('bed crate', g, { crate }, () => true))
      mesh(new THREE.BoxGeometry(0.7, 0.4, 0.6), crate, { x: -0.25, y: 1.1, z: -1.95 }, g).rotation.y = 0.2;
    if (!putTheirs('bed tarp', g, { tarp }, () => true))
      mesh(new THREE.BoxGeometry(0.5, 0.18, 0.7), tarp, { x: 0.4, y: 1.0, z: -1.95 }, g).rotation.y = -0.1;
  }
  return view;
}
