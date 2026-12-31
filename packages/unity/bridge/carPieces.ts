/**
 * What comes off a car, cut out of the car as it is drawn (and dented) by then: its bumpers, hubcaps and front doors. Cars.cs
 * says where they are (cars.ts beside this).
 */
import * as THREE from 'three';
import { std } from '../../client/src/render/materials';

type Three = readonly [number, number, number];
/** Where the parts of a vehicle are that can come off, in its own space (x to its left, z to its front): told to `Cars.Shape`. */
export type Pieces = {
  /** The middles of the wheels: how high up, how far out their caps are and how big (m), and where along it (front, rear). */
  hub: number;
  face: number;
  cap: number;
  wheel: readonly [number, number];
  /** What a hubcap is made of. */
  shell: ReadonlySet<string>;
  /** Its bumpers, front and rear: the middle, and half the size. */
  beam: readonly [Three, Three];
  bar: readonly [Three, Three];
  /** A front door on the left: its hinge, its middle from there, half its size. */
  hinge: Three;
  middle: Three;
  leaf: Three;
  /** Its rims, and its tyres: how far out their middles are and how wide a mark they leave (front, rear). */
  rim: number;
  out: readonly [number, number];
  tread: readonly [number, number];
  /** What a tyre is made of. */
  tyre: ReadonlySet<string>;
};
const CAR: Pieces = {
  hub: 0.34,
  face: 0.985,
  cap: 0.22,
  wheel: [1.45, -1.45],
  shell: new Set(['details', 'trim', 'chrome']),
  beam: [[0, 0.44, 2.3], [0, 0.44, -2.3]], // prettier-ignore
  bar: [[0.9, 0.11, 0.13], [0.9, 0.11, 0.13]], // prettier-ignore
  hinge: [0.93, 0.62, 0.85],
  middle: [-0.005, 0.23, -0.575],
  leaf: [0.05, 0.49, 0.58],
  rim: 0.22,
  out: [0.86, 0.86],
  tread: [0.2, 0.2],
  tyre: new Set(['rubber']),
};
/** In front its push bar, behind the strip under the tailgate; a black star with a bright middle on each wheel. */
const SUV: Pieces = {
  ...CAR,
  hub: 0.36,
  cap: 0.2,
  shell: new Set(['dark', 'rim']),
  beam: [[0, 0.67, 2.46], [0, 0.45, -2.36]], // prettier-ignore
  bar: [[0.4, 0.25, 0.04], [0.75, 0.08, 0.04]], // prettier-ignore
  // (Its window goes up higher.)
  middle: [-0.005, 0.45, -0.575],
  leaf: [0.05, 0.71, 0.58],
  rim: 0.24,
  out: [0.84, 0.84],
};
/** Behind, the step. */
const AMBULANCE: Pieces = {
  hub: 0.4,
  face: 1.045,
  cap: 0.25,
  wheel: [2, -1.72],
  shell: new Set(['dark', 'chrome']),
  beam: [[0, 0.52, 2.89], [0, 0.37, -2.87]], // prettier-ignore
  bar: [[1, 0.12, 0.07], [1, 0.04, 0.1]], // prettier-ignore
  hinge: [0.98, 1.34, 1.47],
  middle: [-0.03, 0, -0.385],
  leaf: [0.05, 0.7, 0.385],
  rim: 0.27,
  out: [0.9, 0.85],
  tread: [0.24, 0.34],
  tyre: new Set(['rubber', 'trim']),
};
/** In front the tray with the hose in it. Its doors stay shut: they are painted on. */
const ENGINE: Pieces = {
  ...AMBULANCE,
  hub: 0.5,
  face: 1.125,
  cap: 0.31,
  wheel: [2.2, -1.95],
  beam: [[0, 0.62, 3.5], [0, 0.45, -3.44]], // prettier-ignore
  bar: [[1.12, 0.15, 0.13], [1.1, 0.06, 0.17]], // prettier-ignore
  rim: 0.34,
  out: [0.95, 0.86],
  tread: [0.3, 0.48],
};
/** The edge of a bare rim stands so far out from the painted one (m): that is what it runs on. */
export const LIP = 0.012;
export const pieces = (c: { engine?: unknown; ambulance?: unknown; suv?: unknown }): Pieces =>
  c.engine ? ENGINE : c.ambulance ? AMBULANCE : c.suv ? SUV : CAR;
export const sizes = (p: Pieces): Float32Array =>
  new Float32Array([
    ...[p.hub, p.face, p.cap, ...p.wheel],
    ...[...p.beam[0], ...p.bar[0], ...p.beam[1], ...p.bar[1]],
    ...[...p.hinge, ...p.middle, ...p.leaf],
    ...[p.rim + LIP, ...p.tread, ...p.out],
  ]);
/** What a mesh of a car is made of: an ambulance and a fire engine have it in its name. */
export const stuff = (o: THREE.Object3D) =>
  (o.userData.part as string | undefined) ?? o.name.split(':')[1] ?? '';

/** The faces of a shape whose middle passes `takes`, as a shape of their own; null if there are none. */
export function cut(
  geo: THREE.BufferGeometry,
  takes: (x: number, y: number, z: number) => boolean,
): THREE.BufferGeometry | null {
  const all = geo.index ? geo.toNonIndexed() : geo;
  const pos = all.getAttribute('position');
  const mine: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3) {
    const mid = (a: 'getX' | 'getY' | 'getZ') => (pos[a](i) + pos[a](i + 1) + pos[a](i + 2)) / 3;
    if (takes(mid('getX'), mid('getY'), mid('getZ'))) mine.push(i, i + 1, i + 2);
  }
  if (!mine.length) return null;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(all.attributes)) {
    const to = new Float32Array(mine.length * a.itemSize);
    mine.forEach((from, i) => {
      for (let c = 0; c < a.itemSize; c++) to[i * a.itemSize + c] = a.getComponent(from, c);
    });
    out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize));
  }
  return out;
}
/** The half of a shape that is in front (`end` 1) or behind (-1), or on the left (1) or right (-1) by `x`; null if there is none. */
export const half = (
  geo: THREE.BufferGeometry,
  end: number,
  by: 'x' | 'z' = 'z',
): THREE.BufferGeometry | null => cut(geo, (x, _y, z) => (by === 'x' ? x : z) * end > 0);

/** Takes the bumper off the car, bent as it is by now, as a thing of its own. */
function loosen(group: THREE.Object3D, end: number, high: number, seat: number): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose bumper';
  for (const o of [...group.children]) {
    const m = o as THREE.Mesh;
    const part = m.userData.part as string | undefined;
    const mine = m.userData.bumper || part === 'bumper';
    if (!m.isMesh || !(mine || (end > 0 && (part === 'push' || part === 'frontPlate')))) continue;
    m.updateMatrix();
    const own = m.geometry.clone().applyMatrix4(m.matrix);
    const goes = half(own, end)?.translate(0, -high, -seat);
    if (!goes) continue;
    const piece = new THREE.Mesh(goes, m.material);
    piece.castShadow = m.castShadow;
    piece.receiveShadow = m.receiveShadow;
    out.add(piece);
    const stays = half(own, -end);
    if (stays) {
      // (What it was may be shared with other cars: those keep it.)
      m.geometry = stays;
      m.position.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
    } else m.visible = false;
  }
  group.parent!.add(out);
  return out;
}

/**
 * A door that was hit is bent, and its lettering is a sheet of four corners that bent another way: half of it went into the
 * door. Here it is laid on the door again, whatever shape that has by now.
 */
function letter(sheet: THREE.Mesh, panel: THREE.Mesh, side: number): void {
  const door = panel.geometry.index ? panel.geometry.toNonIndexed() : panel.geometry;
  const pos = door.getAttribute('position');
  const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const at = new THREE.Vector3();
  panel.updateMatrix();
  /** How far out the door is at that height and place along the car. */
  const out = (y: number, z: number): number => {
    let most = 0;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const [a, b, c] = tri.map((t, k) => t.fromBufferAttribute(pos, i + k).applyMatrix4(panel.matrix)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]; // prettier-ignore
      const whole = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z);
      if (Math.abs(whole) < 1e-4) continue;
      const u = ((y - a.y) * (c.z - a.z) - (c.y - a.y) * (z - a.z)) / whole;
      const v = ((b.y - a.y) * (z - a.z) - (y - a.y) * (b.z - a.z)) / whole;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
      most = Math.max(most, side * (a.x + (b.x - a.x) * u + (c.x - a.x) * v));
    }
    return most;
  };
  // (Its size is what it was built with: a dent only moves its corners.)
  const { w, h } = sheet.userData as { w?: number; h?: number };
  const flat = new THREE.PlaneGeometry(w ?? 1.02, h ?? 0.51, 16, 8);
  sheet.updateMatrix();
  const back = sheet.matrix.clone().invert();
  const p = flat.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i).applyMatrix4(sheet.matrix);
    const x = out(at.y, at.z);
    if (x) at.x = side * (x + 0.008);
    at.applyMatrix4(back);
    p.setXYZ(i, at.x, at.y, at.z);
  }
  flat.computeVertexNormals();
  sheet.geometry = flat;
}
/** Takes a front door off the car, with its window, mirror and lettering. */
function unhang(group: THREE.Object3D, side: number, { hinge, middle }: Pieces): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose door';
  // An ambulance has its cab doors on hinges of their own.
  const own = group.children.find((o) => o.name === 'ambulanceCabDoor' && o.position.x * side > 0);
  for (const o of own?.children ?? []) o.position.add(own!.position);
  const mine = (
    own ? [...own.children] : group.children.filter((o) => o.userData.door === side)
  ) as THREE.Mesh[];
  const panel = mine.find((o) => ['door', 'white'].includes(stuff(o)));
  // (Of what belongs to a door only the lettering is no part of the body.)
  for (const o of mine) if (panel && !stuff(o)) letter(o, panel, side);
  for (const o of mine) {
    // (The same thing goes on hanging in there: its window can still be shot out.)
    o.position.x -= side * (hinge[0] + middle[0]);
    o.position.y -= hinge[1] + middle[1];
    o.position.z -= hinge[2] + middle[2];
    out.add(o);
  }
  group.parent!.add(out);
  return out;
}

const steel = std(0x2a2d31);
const nut = std(0x9a9da1);
/** What a wheel looks like with no cap: a dark dish with five nuts. In the wheel's own place on the car. */
function bare(side: number, z: number, { cap, face, hub }: Pieces): THREE.Mesh[] {
  const dish = new THREE.CylinderGeometry(cap * 0.97, cap * 0.97, 0.02, 16).rotateZ(Math.PI / 2);
  const nuts: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.CylinderGeometry(cap * 0.082, cap * 0.082, 0.03, 6)
      .rotateZ(Math.PI / 2)
      .toNonIndexed();
    const a = (i * Math.PI * 2) / 5;
    g.translate(0, Math.cos(a) * cap * 0.39, Math.sin(a) * cap * 0.39);
    nuts.push(...(g.getAttribute('position').array as Float32Array));
    normals.push(...(g.getAttribute('normal').array as Float32Array));
    g.dispose();
  }
  const bolts = new THREE.BufferGeometry();
  bolts.setAttribute('position', new THREE.Float32BufferAttribute(nuts, 3));
  bolts.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return [
    new THREE.Mesh(dish.translate(side * face, hub, z), steel),
    new THREE.Mesh(bolts.translate(side * (face + 0.013), hub, z), nut),
  ];
}
/** Takes the cap off one wheel: it turned with the wheel, and the wheel turns on without it. */
function uncap(group: THREE.Object3D, end: number, side: number, p: Pieces): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose hubcap';
  const back: THREE.Mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(p.cap, p.cap, 0.012, 16).rotateZ(Math.PI / 2),
    steel,
  );
  back.position.x = -side * 0.008;
  out.add(back);
  const road = group.getObjectByName(end > 0 ? 'road:F' : 'road:B');
  const pivot = road?.children[0];
  if (pivot) {
    const z = pivot.position.z;
    const parts = pivot.children[0]!;
    for (const o of [...parts.children]) {
      const m = o as THREE.Mesh;
      if (stuff(m) === 'rim' && !p.shell.has('rim')) back.material = m.material;
      if (!m.isMesh || !p.shell.has(stuff(m))) continue;
      const goes = half(m.geometry, side, 'x')?.translate(-side * p.face, -p.hub, -z);
      if (goes) out.add(new THREE.Mesh(goes, m.material));
      // (Shared with other cars, so this wheel pair gets a shape of its own.)
      const none = new THREE.BufferGeometry().setAttribute(
        'position',
        new THREE.Float32BufferAttribute([], 3),
      );
      m.geometry = half(m.geometry, -side, 'x') ?? none;
    }
    // Front wheels that have steered are two of their own (wheels.ts).
    const own = road.children.find((g) => g.name === `steer:${side}`);
    const at = own?.children[0]?.position;
    for (const m of own?.children ?? []) if (p.shell.has(stuff(m))) m.visible = false;
    for (const m of bare(side, z, p)) {
      m.userData.noDent = true;
      parts.add(m);
      if (!own || !at) continue;
      const too = new THREE.Mesh(m.geometry, m.material);
      too.position.copy(at);
      own.add(too);
    }
  }
  for (const o of out.children) o.castShadow = true;
  group.parent!.add(out);
  return out;
}
/** Part `e` of `Cars.Sits`, as a thing of its own. */
export function takeOff(
  group: THREE.Object3D,
  e: number,
  p: Pieces,
  seat: (end: number) => number,
): THREE.Group {
  const side = e % 2 ? -1 : 1;
  if (e < 2) return loosen(group, side, p.beam[e as 0 | 1][1], seat(side));
  return e < 6 ? uncap(group, e < 4 ? 1 : -1, side, p) : unhang(group, side, p);
}
