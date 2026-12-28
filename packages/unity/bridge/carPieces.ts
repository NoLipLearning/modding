/**
 * What comes off a car, cut out of the car as it is drawn (and dented) by then: its bumpers, hubcaps and front doors. Cars.cs
 * says where they are (cars.ts beside this).
 */
import * as THREE from 'three';
import { DOOR_PIVOT } from '../../client/src/render/carShapes';
import { std } from '../../client/src/render/materials';

/** How high a bumper's own middle is on the car (`Cars.High`), and the middles of the wheels (`Cars.Hub`). */
const HIGH = 0.44;
export const HUB = 0.34;

/** The half of a shape that is in front (`end` 1) or behind (-1), or on the left (1) or right (-1) by `x`; null if there is none. */
function half(geo: THREE.BufferGeometry, end: number, by: 'x' | 'z' = 'z'): THREE.BufferGeometry | null {
  const all = geo.index ? geo.toNonIndexed() : geo;
  const pos = all.getAttribute('position');
  const at = (i: number) => (by === 'x' ? pos.getX(i) : pos.getZ(i));
  const mine: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3)
    if ((at(i) + at(i + 1) + at(i + 2)) * end > 0) mine.push(i, i + 1, i + 2);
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

/** Takes the bumper off the car, bent as it is by now, as a thing of its own. */
function loosen(group: THREE.Object3D, end: number, seat: number): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose bumper';
  for (const o of [...group.children]) {
    const m = o as THREE.Mesh;
    const part = m.userData.part as string | undefined;
    if (!m.isMesh || !(part === 'bumper' || (end > 0 && (part === 'push' || part === 'frontPlate'))))
      continue;
    m.updateMatrix();
    const own = m.geometry.clone().applyMatrix4(m.matrix);
    const goes = half(own, end)?.translate(0, -HIGH, -seat);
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

/** The middle of a front door from its hinge (`Cars.Middle`), and where the hinges are (carShapes.ts). */
export const LEAF = { x: -0.005, y: 0.23, z: -0.575 };
/**
 * A door that was hit is bent, and its lettering is a sheet of four corners that bent another way: half of it went into the
 * door. Here it is laid on the door again, whatever shape that has by now.
 */
function letter(sheet: THREE.Mesh, panel: THREE.Mesh, side: number): void {
  const door = panel.geometry.index ? panel.geometry.toNonIndexed() : panel.geometry;
  const pos = door.getAttribute('position');
  const tri = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const at = new THREE.Vector3();
  /** How far out the door is at that height and place along the car. */
  const out = (y: number, z: number): number => {
    let most = 0;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const [a, b, c] = tri.map((t, k) => t.fromBufferAttribute(pos, i + k)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3]; // prettier-ignore
      const whole = (b.y - a.y) * (c.z - a.z) - (c.y - a.y) * (b.z - a.z);
      if (Math.abs(whole) < 1e-4) continue;
      const u = ((y - a.y) * (c.z - a.z) - (c.y - a.y) * (z - a.z)) / whole;
      const v = ((b.y - a.y) * (z - a.z) - (y - a.y) * (b.z - a.z)) / whole;
      if (u < -0.02 || v < -0.02 || u + v > 1.02) continue;
      most = Math.max(most, side * (a.x + (b.x - a.x) * u + (c.x - a.x) * v));
    }
    return most;
  };
  const flat = new THREE.PlaneGeometry(1.02, 0.51, 16, 8);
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
function unhang(group: THREE.Object3D, side: number): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose door';
  const mine = group.children.filter((o) => o.userData.door === side) as THREE.Mesh[];
  const panel = mine.find((o) => o.userData.part === 'door');
  // (Of what belongs to a door only the lettering is no part of the body.)
  for (const o of mine) if (panel && !o.userData.part) letter(o, panel, side);
  for (const o of mine) {
    // (The same thing goes on hanging in there: its window can still be shot out.)
    o.position.x -= side * (DOOR_PIVOT.x + LEAF.x);
    o.position.y -= DOOR_PIVOT.y + LEAF.y;
    o.position.z -= DOOR_PIVOT.z + LEAF.z;
    out.add(o);
  }
  group.parent!.add(out);
  return out;
}

const steel = std(0x2a2d31);
const nut = std(0x9a9da1);
const CAP = 0.22;
const HUBCAP = new Set(['details', 'trim', 'chrome']);
/** What a wheel looks like with no cap: a dark dish with five nuts. In the wheel's own place on the car. */
function bare(side: number, z: number): THREE.Mesh[] {
  const dish = new THREE.CylinderGeometry(CAP * 0.97, CAP * 0.97, 0.02, 16).rotateZ(Math.PI / 2);
  const nuts: number[] = [];
  const normals: number[] = [];
  for (let i = 0; i < 5; i++) {
    const g = new THREE.CylinderGeometry(0.018, 0.018, 0.03, 6).rotateZ(Math.PI / 2).toNonIndexed();
    const a = (i * Math.PI * 2) / 5;
    g.translate(0, Math.cos(a) * 0.085, Math.sin(a) * 0.085);
    nuts.push(...(g.getAttribute('position').array as Float32Array));
    normals.push(...(g.getAttribute('normal').array as Float32Array));
    g.dispose();
  }
  const bolts = new THREE.BufferGeometry();
  bolts.setAttribute('position', new THREE.Float32BufferAttribute(nuts, 3));
  bolts.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  return [
    new THREE.Mesh(dish.translate(side * 0.985, HUB, z), steel),
    new THREE.Mesh(bolts.translate(side * 0.998, HUB, z), nut),
  ];
}
/** Takes the cap off one wheel: it turned with the wheel, and the wheel turns on without it. */
function uncap(group: THREE.Object3D, end: number, side: number): THREE.Group {
  const out = new THREE.Group();
  out.name = 'loose hubcap';
  const back = new THREE.Mesh(new THREE.CylinderGeometry(CAP, CAP, 0.012, 16).rotateZ(Math.PI / 2), steel);
  back.position.x = -side * 0.008;
  out.add(back);
  const road = group.getObjectByName(end > 0 ? 'road:F' : 'road:B');
  const pivot = road?.children[0];
  if (pivot) {
    const z = pivot.position.z;
    const parts = pivot.children[0]!;
    for (const o of [...parts.children]) {
      const m = o as THREE.Mesh;
      if (m.userData.part === 'rim') back.material = m.material;
      if (!m.isMesh || !HUBCAP.has(m.userData.part as string)) continue;
      const goes = half(m.geometry, side, 'x')?.translate(-side * 0.985, -HUB, -z);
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
    for (const m of own?.children ?? []) if (HUBCAP.has(m.userData.part as string)) m.visible = false;
    for (const m of bare(side, z)) {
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
export function takeOff(group: THREE.Object3D, e: number, seat: (end: number) => number): THREE.Group {
  const side = e % 2 ? -1 : 1;
  if (e < 2) return loosen(group, side, seat(side));
  return e < 6 ? uncap(group, e < 4 ? 1 : -1, side) : unhang(group, side);
}
