/**
 * How a flat tyre looks (Cars.cs says how flat, and how far it was driven on, `placed` in cars.ts where the wheel is): squashed
 * under its rim at first, then strips of it hang loose and slap round, fly off one after the other, and at last a bare
 * steel rim runs on the road and sparks.
 */
import * as THREE from 'three';
import { elsewhere } from '../../client/src/render/elsewhere';
import { std } from '../../client/src/render/materials';
import { half, LIP, stuff, type Pieces } from './carPieces';

/** `Cars.Loosens` and `Cars.Bare` (m). */
const LOOSENS = 4;
const BARE = 26;
const STRIPS = 3;
/** The k-th strip has flown off after so many metres. */
const flies = (k: number) => LOOSENS + ((k + 1) * (BARE - LOOSENS)) / STRIPS;
const steel = std(0x4b4e53);
const RUBBER = [0x0b0b0d, 0x17171a];
const SPARKS = [0xffd27a, 0xffa030];
/** Corners round the tyre, and across it. */
const ROUND = 28;
const ACROSS = 8;
/** Pieces along a strip. */
const LONG = 6;

export type Flat = {
  /** Which side it is on, how far out, how wide, how large. */
  side: number;
  x: number;
  wide: number;
  r: number;
  rim: number;
  z: number;
  /** The rubber: it does not turn, the road holds it flat below. */
  tyre: THREE.Mesh;
  strips: THREE.Mesh[];
  /** How far down it was when it was last shaped, and how far it had gone in the last picture. */
  down: number;
  ran: number;
  turned: number;
};

function net(rows: number, across: number, round: boolean): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  const count = rows * across;
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  const index: number[] = [];
  for (let i = 0; i < (round ? rows : rows - 1); i++)
    for (let j = 0; j + 1 < across; j++) {
      const [a, b] = [i * across + j, ((i + 1) % rows) * across + j];
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  g.setIndex(index);
  return g;
}

/** Takes the rubber off one wheel, down to the rim. Null if it cannot be found. */
export function deflate(group: THREE.Object3D, end: number, side: number, p: Pieces): Flat | null {
  const road = group.getObjectByName(end > 0 ? 'road:F' : 'road:B');
  const pivot = road?.children[0];
  const parts = pivot?.children[0];
  if (!road || !pivot || !parts) return null;
  const [r, z] = [pivot.position.y, pivot.position.z];
  const reach = new THREE.Box3();
  let of: THREE.Material | THREE.Material[] | undefined;
  for (const o of [...parts.children]) {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !p.tyre.has(stuff(m))) continue;
    const mine = half(m.geometry, side, 'x');
    if (!mine) continue;
    if (stuff(m) === 'rubber') {
      mine.computeBoundingBox();
      reach.union(mine.boundingBox!);
      of = m.material;
    }
    mine.dispose();
    // (The shape is shared with other cars, so this pair of wheels gets one of its own.)
    m.geometry =
      half(m.geometry, -side, 'x') ??
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
  }
  if (!of) return null;
  const [wide, x] = [reach.max.x - reach.min.x, (reach.max.x + reach.min.x) / 2];
  // Front wheels that have steered are two of their own (client/src/render/wheels.ts).
  const own = road.children.find((g) => g.name === `steer:${side}`);
  const at = own?.children[0]?.position.clone();
  for (const m of own?.children ?? []) if (p.tyre.has(stuff(m))) m.visible = false;
  // A drum with a lip on both sides, of few enough corners that it is seen to turn.
  for (const [radius, width] of [
    [p.rim + 0.004, wide * 0.96],
    [p.rim + LIP, 0.03],
    [p.rim + LIP, 0.031],
  ] as const) {
    const out = width > 0.1 ? 0 : (width === 0.03 ? 1 : -1) * (wide / 2 - 0.02);
    const drum = new THREE.CylinderGeometry(radius, radius, width, 14).rotateZ(Math.PI / 2);
    const m = new THREE.Mesh(drum.translate(x + out, r, z), steel);
    m.name = 'bare rim';
    m.castShadow = true;
    m.userData.noDent = true;
    parts.add(m);
    if (!own || !at) continue;
    const too = new THREE.Mesh(m.geometry, steel);
    too.position.copy(at);
    own.add(too);
  }
  const both = (Array.isArray(of) ? of[0]! : of).clone();
  both.side = THREE.DoubleSide;
  const mesh = (g: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(g, both);
    m.name = 'flat tyre';
    m.castShadow = true;
    m.userData.noDent = true;
    m.frustumCulled = false;
    road.add(m);
    return m;
  };
  return {
    side,
    x,
    wide,
    r,
    rim: p.rim,
    z,
    tyre: mesh(net(ROUND, ACROSS, true)),
    strips: Array.from({ length: STRIPS }, () => mesh(net(LONG + 1, 2, false))),
    down: NaN,
    ran: NaN,
    turned: 0,
  };
}

/** The rubber on the rim: `floor` is how high the road is in the wheel's own place, `lean` how far its axle leans towards it (up on the outside), `worn` how much of it is gone (0 to 1). */
function shape(f: Flat, floor: number, lean: number, worn: number): void {
  const pos = f.tyre.geometry.getAttribute('position') as THREE.BufferAttribute;
  const outer = f.r + (f.rim + 0.03 - f.r) * worn;
  // Across: from the rim out over one shoulder, the tread, and back in over the other.
  const radii = [f.rim * 0.9, (f.rim + outer) / 2, outer * 0.97, outer, outer, outer * 0.97, (f.rim + outer) / 2, f.rim * 0.9]; // prettier-ignore
  const at = [0.42, 0.5, 0.48, 0.34, -0.34, -0.48, -0.5, -0.42];
  for (let i = 0; i < ROUND; i++) {
    const a = (i / ROUND) * Math.PI * 2;
    for (let j = 0; j < at.length; j++) {
      const y = f.r + Math.cos(a) * radii[j]!;
      // What the road pushes up goes out to the sides.
      const push = Math.max(0, floor - lean * f.side * at[j]! * f.wide + 0.004 - y);
      const out = 1 + Math.min(0.28, push * 2.2) * (1 - worn * 0.7);
      pos.setXYZ(i * at.length + j, at[j]! * f.wide * out, y + push - f.r, Math.sin(a) * radii[j]!);
    }
  }
  pos.needsUpdate = true;
  f.tyre.geometry.computeVertexNormals();
}

/** Strip `k`, held at one end by the rim: the turning throws the other end out, the road pushes it in again. */
function slap(f: Flat, k: number, spin: number, floor: number, fast: number): void {
  const pos = f.strips[k]!.geometry.getAttribute('position') as THREE.BufferAttribute;
  const long = f.r * (0.95 + k * 0.2);
  const out = Math.min(1, fast * 0.22);
  const start = spin + (k * Math.PI * 2) / STRIPS;
  for (let i = 0; i <= LONG; i++) {
    const s = i / LONG;
    const r = f.rim + 0.015 + (f.r + 0.05 - f.rim) * out * Math.sin((s * Math.PI) / 2);
    // It trails: the wheel turns forwards (from the top towards +z).
    const a = start - (s * long) / f.r;
    const y = Math.max(floor + 0.008, f.r + Math.cos(a) * r - (1 - out) * s * 0.06);
    const wide = f.wide * 0.36 * (1 - s * 0.35);
    const x = Math.sin(k * 2 + 1) * f.wide * 0.14;
    pos.setXYZ(i * 2, x - wide, y - f.r, Math.sin(a) * r);
    pos.setXYZ(i * 2 + 1, x + wide, y - f.r, Math.sin(a) * r);
  }
  pos.needsUpdate = true;
  f.strips[k]!.geometry.computeVertexNormals();
}

const _p = new THREE.Vector3();
const _b = new THREE.Vector3();
/**
 * One picture of it. `down` is how far the wheel is down on it, `ran` how far it went since (m), `went` how far it went
 * since the last picture; `spin` and `steer` are how the wheel is turned.
 */
export function flatten(
  f: Flat,
  road: THREE.Object3D,
  now: { down: number; lean: number; ran: number; spin: number; steer: number; fast: number },
): void {
  const { down, lean, ran, spin, steer, fast } = now;
  const first = Number.isNaN(f.ran);
  const from = first ? ran : f.ran;
  f.ran = ran;
  const floor = -down;
  const worn = Math.max(0, Math.min(1, (ran - LOOSENS) / (BARE - LOOSENS)));
  f.tyre.visible = ran < BARE;
  for (const m of [f.tyre, ...f.strips]) {
    m.position.set(f.x, f.r, f.z);
    m.rotation.set(0, steer, 0);
  }
  if (f.tyre.visible && !(Math.abs(down - f.down) < 0.004)) {
    shape(f, floor, lean, worn);
    f.down = down;
  }
  const chips = elsewhere.bits;
  const seed = Math.round(ran * 100) + f.side * 7 + Math.round(f.z * 10);
  // (Told by a friend's computer, or a film that jumped: what flew off in between has long come down.)
  const saw = !first && ran > from && ran - from < 3;
  for (let k = 0; k < STRIPS; k++) {
    const m = f.strips[k]!;
    m.visible = ran > LOOSENS * (0.6 + k * 0.2) && ran < flies(k);
    if (m.visible) slap(f, k, spin, floor, fast);
    if (!saw || from >= flies(k) || ran < flies(k) || !chips) continue;
    road.localToWorld(_p.set(f.x, floor + 0.12, f.z - f.r));
    road.localToWorld(_b.set(f.x + f.side * 0.35, floor + 0.55, f.z - f.r - 0.8)).sub(_p).normalize(); // prettier-ignore
    chips.throw(_p, _b, 5, seed, RUBBER, true, { speed: 2.4, size: 2.6, what: 'tyre' });
  }
  // Every so far the rim strikes sparks (and only those: no pieces that stay).
  const every = 0.45;
  if (saw && chips && ran > BARE && Math.floor(ran / every) > Math.floor(from / every)) {
    road.localToWorld(_p.set(f.x, floor + 0.03, f.z - 0.05));
    road
      .localToWorld(_b.set(f.x + f.side * 0.1, floor + 0.5, f.z - 0.9))
      .sub(_p)
      .normalize();
    chips.throw(_p, _b, 0, seed, SPARKS, true, { speed: 1.4 + Math.min(3, fast * 0.3), size: 0.35, what: 'metal' }); // prettier-ignore
  }
}
