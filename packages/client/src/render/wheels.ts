import * as THREE from 'three';
import type { Axle } from './carKit';

/** Anything further than this between two pictures (m) is a car put somewhere else, not one that drove. */
const JUMP = 4;

/**
 * The wheels of a car, one turning piece per axle (left and right together, so a car costs only a few
 * extra draws). Parts are built where they sit on the car; the pivot is the middle of the axle.
 */
export function hangAxles(
  car: THREE.Object3D,
  axles: readonly Axle[],
  add: (into: THREE.Object3D, key: string) => void,
): (metres: number, steer?: number) => void {
  const turning = axles.map((a) => {
    const pivot = new THREE.Group();
    pivot.name = `axle:${a.key}`;
    pivot.position.set(0, a.r, a.z);
    const parts = new THREE.Group();
    parts.position.set(0, -a.r, -a.z);
    pivot.add(parts);
    add(parts, a.key);
    // Where the axle is on the car: the body can rock on its springs while the wheels stay on the road (elsewhere.ts).
    const road = new THREE.Group();
    road.name = `road:${a.key}`;
    // A dent would make a turning wheel wobble like an egg.
    parts.traverse((o) => (o.userData.noDent = true));
    road.add(pivot);
    car.add(road);
    return { pivot, r: a.r };
  });
  const front = turning.reduce((a, b) => (b.pivot.position.z > a.pivot.position.z ? b : a), turning[0]!);
  let sides: THREE.Group[] | null = null;
  return (metres, steer = 0) => {
    for (const { pivot, r } of turning) pivot.rotation.x = (pivot.rotation.x + metres / r) % (Math.PI * 2);
    if (!front || (!sides && Math.abs(steer) < STEERS)) return;
    // Only a car that takes a bend pays for front wheels of their own.
    sides ??= apart(front.pivot);
    for (const s of sides) s.rotation.set(front.pivot.rotation.x, steer, 0);
  };
}

/** Front wheels turned less than this (rad) look straight. */
const STEERS = 0.03;
/** The most they turn (rad): any further and they come out through the wings. */
const LOCK = 0.42;
const BASE = 2.8;

/**
 * How far the front wheels are turned for a car that drove `metres` and swung round by `swung` (rad).
 * Worked out from the way it went, so it is right for every car, in co-op and in the video too. A
 * car that stands keeps its wheels as they were.
 */
export function steered(was: number, metres: number, swung: number, base = BASE): number {
  if (Math.abs(metres) < 0.004) return was;
  const round = Math.atan2(Math.sin(swung), Math.cos(swung));
  const to = Math.max(-LOCK, Math.min(LOCK, Math.atan((base * round) / metres)));
  return was + (to - was) * (1 - Math.exp(-Math.abs(metres) / 0.6));
}

const halves = new WeakMap<THREE.BufferGeometry, [THREE.BufferGeometry, THREE.BufferGeometry]>();
/** A pair of wheels built as one shape, as a left and a right one (kept: every car of a type shares them). */
function halved(geo: THREE.BufferGeometry): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const had = halves.get(geo);
  if (had) return had;
  const flat = geo.index ? geo.toNonIndexed() : geo;
  const pos = flat.getAttribute('position');
  const mine: [number[], number[]] = [[], []];
  for (let i = 0; i + 2 < pos.count; i += 3)
    mine[pos.getX(i) + pos.getX(i + 1) + pos.getX(i + 2) < 0 ? 0 : 1].push(i, i + 1, i + 2);
  const made = mine.map((list) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(flat.attributes)) {
      const out = new Float32Array(list.length * a.itemSize);
      list.forEach((from, i) => {
        for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(from, c);
      });
      g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    return g;
  }) as [THREE.BufferGeometry, THREE.BufferGeometry];
  halves.set(geo, made);
  return made;
}

/** Takes the front axle apart: each wheel turns about its own middle. The pair it was is hidden. */
function apart(pivot: THREE.Group): THREE.Group[] {
  const parts = pivot.children[0]!;
  const reach = new THREE.Box3();
  const meshes: THREE.Mesh[] = [];
  parts.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    const m = o as THREE.Mesh;
    m.geometry.computeBoundingBox();
    reach.union(m.geometry.boundingBox!);
    meshes.push(m);
  });
  const out = reach.max.x - 0.13;
  const sides = [-1, 1].map((side, k) => {
    const g = new THREE.Group();
    g.name = `steer:${side}`;
    g.position.set(side * out, pivot.position.y, pivot.position.z);
    g.rotation.order = 'YXZ';
    for (const m of meshes) {
      const half = halved(m.geometry)[k as 0 | 1];
      if (!half.getAttribute('position').count) continue;
      const wheel = new THREE.Mesh(half, m.material);
      wheel.name = m.name;
      wheel.position.set(-side * out, -pivot.position.y, -pivot.position.z);
      wheel.castShadow = m.castShadow;
      wheel.receiveShadow = m.receiveShadow;
      wheel.userData = { ...m.userData };
      g.add(wheel);
    }
    pivot.parent!.add(g);
    return g;
  });
  parts.visible = false;
  return sides;
}

/** How far a car drove, forwards (or backwards, below zero), since it was at `was`: what its wheels turn by. */
export function drove(
  was: { x: number; z: number } | undefined,
  now: { x: number; z: number },
  yaw: number,
): number {
  if (!was) return 0;
  const [dx, dz] = [now.x - was.x, now.z - was.z];
  return Math.hypot(dx, dz) > JUMP ? 0 : dx * Math.sin(yaw) + dz * Math.cos(yaw);
}
