/**
 * How a car's broken lamps, its cracked windscreen and its brake lights look (Lamps.cs says which and when, `placed` in
 * cars.ts hands it over). The bits that fall out are the scene's own chips (`elsewhere.bits`). A window that is shot out
 * is not made here: carPanes.ts takes it out, and the cracks go with it.
 */
import * as THREE from 'three';
import { elsewhere } from '../../client/src/render/elsewhere';
import { toonUnique } from '../../client/src/render/style';
import { std } from '../../client/src/render/materials';
import { cut, stuff } from './carPieces';

export type Lit = {
  broken: number;
  /** Its own rear lamps, and how bright they are when it does not brake. */
  tail: { m: THREE.MeshToonMaterial; rest: number }[] | null;
  brakes: boolean;
  /** What the cracks on the windscreen were drawn from. */
  drawn: string;
  cracks: THREE.Mesh | null;
  /** How bright its beam is with both lamps. */
  beam: number | undefined;
};
type Says = { broken: number; crack: number; from: number; brakes: boolean };

const CLEAR = [0xe8f0f4, 0xbfd0da];
const RED = [0xc4201a, 0x8a1410];
const BRAKES = 9;
/** Lamps lower than this belong to a corner; the strip up on the roof does not break with it. */
const HIGH = 1.45;
/** Panes a windscreen can be made of. */
const PANE = new Set(['glass', 'glassDoor', 'tint', 'tint2']);
const socket = std(0x08090b, 0.9);
const shard = { front: std(0xb9c8d0, 0.2), rear: std(0x7a1512, 0.4) };
let line: THREE.Material | null = null;

/** Everything that hangs straight on the car (not its wheels, doors and what lies loose). */
const parts = (group: THREE.Object3D) =>
  group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && !!(o as THREE.Mesh).geometry);

/** Puts out one lamp: `n` is 0 front left, 1 front right, 2 rear left, 3 rear right. */
function smash(group: THREE.Object3D, n: number, falls: boolean): void {
  const [front, side] = [n < 2, n % 2 ? -1 : 1];
  const box = new THREE.Box3();
  for (const m of parts(group)) {
    if (stuff(m) !== (front ? 'head' : 'tail')) continue;
    const mine = (x: number, y: number) => x * side > 0.25 && y < HIGH;
    const out = cut(m.geometry, mine);
    if (!out) continue;
    // (The shape is shared with other cars, so this one goes on with its own.)
    m.geometry =
      cut(m.geometry, (x, y) => !mine(x, y)) ??
      new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    const hole = new THREE.Mesh(out, socket);
    hole.name = 'broken lamp';
    hole.position.copy(m.position);
    group.add(hole);
    out.computeBoundingBox();
    box.union(out.boundingBox!);
  }
  if (box.isEmpty()) return;
  const [size, mid] = [box.getSize(new THREE.Vector3()), box.getCenter(new THREE.Vector3())];
  const way = front ? 1 : -1;
  const face = (front ? box.max.z : box.min.z) + way * 0.004;
  // Teeth of glass that stayed in its edge, no two alike.
  const teeth: number[] = [];
  for (let i = 0; i < 7; i++) {
    const low = i % 2 === 0;
    const x = mid.x + ((i + 0.5) / 7 - 0.5) * size.x;
    const [edge, long] = [low ? box.min.y : box.max.y, size.y * (0.22 + ((i * 37 + n * 11) % 10) * 0.035)];
    const w = size.x / 11;
    const corners = [x - w, edge, x + w, edge, x + w * (((i * 5) % 3) - 1), edge + (low ? long : -long)];
    // (Seen from in front its corners go round one way, seen from behind the other.)
    const order = low === front ? [0, 1, 2] : [1, 0, 2];
    for (const k of order) teeth.push(corners[k * 2]!, corners[k * 2 + 1]!, face);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(teeth, 3));
  g.computeVertexNormals();
  const left = new THREE.Mesh(g, front ? shard.front : shard.rear);
  left.name = 'broken lamp';
  group.add(left);
  const bits = elsewhere.bits;
  if (!falls || !bits) return;
  group.updateMatrixWorld();
  const from = group.localToWorld(new THREE.Vector3(mid.x, mid.y, face));
  const to = group.localToWorld(new THREE.Vector3(mid.x + side * 0.3, mid.y + 0.25, face + way)).sub(from).normalize(); // prettier-ignore
  const seed = Math.round((from.x * 31 + from.z * 17) * 10) + n;
  bits.throw(from, to, 12, seed, front ? CLEAR : [...RED, CLEAR[0]!], true, { speed: 1.8, size: 0.8, flat: true, what: 'glass' }); // prettier-ignore
}

/** The faces of the windscreen as it is now, bent or not, three corners each. */
function windscreen(group: THREE.Object3D): THREE.Vector3[][] {
  const out: THREE.Vector3[][] = [];
  const n = new THREE.Vector3();
  for (const m of parts(group)) {
    if (!PANE.has(stuff(m)) || m.userData.door !== undefined) continue;
    m.updateMatrix();
    const all = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    const pos = all.getAttribute('position');
    for (let i = 0; i + 2 < pos.count; i += 3) {
      const t = [0, 1, 2].map((k) =>
        new THREE.Vector3().fromBufferAttribute(pos, i + k).applyMatrix4(m.matrix),
      );
      n.crossVectors(t[1]!.clone().sub(t[0]!), t[2]!.clone().sub(t[0]!));
      const area = n.length() / 2;
      n.normalize();
      // It looks forwards and up, and is large. (A pane that was shot out has no size at all.)
      if (area < 0.03 || n.z < 0.3 || Math.abs(n.x) > 0.4) continue;
      if (t[0]!.z + t[1]!.z + t[2]!.z < 1) continue;
      out.push(t);
    }
  }
  return out;
}

/** Cracks from one spot, like a spider's web: the more, the longer and closer. */
function crack(group: THREE.Object3D, how: number, side: number): THREE.Mesh | null {
  const faces = windscreen(group);
  if (!faces.length) return null;
  const box = new THREE.Box3();
  for (const t of faces) for (const v of t) box.expandByPoint(v);
  const [size, mid] = [box.getSize(new THREE.Vector3()), box.getCenter(new THREE.Vector3())];
  /** The glass at a spot seen from in front, or null beside it. */
  const on = (x: number, y: number): THREE.Vector3 | null => {
    for (const [a, b, c] of faces as [THREE.Vector3, THREE.Vector3, THREE.Vector3][]) {
      const whole = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(whole) < 1e-5) continue;
      const u = ((x - a.x) * (c.y - a.y) - (c.x - a.x) * (y - a.y)) / whole;
      const v = ((b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y)) / whole;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const n = new THREE.Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      return new THREE.Vector3(x, y, a.z + (b.z - a.z) * u + (c.z - a.z) * v).addScaledVector(n, 0.006);
    }
    return null;
  };
  const corners: number[] = [];
  const draw = (x0: number, y0: number, x1: number, y1: number, w: number) => {
    const [a, b] = [on(x0, y0), on(x1, y1)];
    if (!a || !b) return;
    const long = Math.hypot(x1 - x0, y1 - y0) || 1;
    const [ox, oy] = [((y0 - y1) / long) * w, ((x1 - x0) / long) * w];
    // (Down the slope of the glass, so that it lies in it.)
    const lean = size.z / size.y;
    const at = (p: THREE.Vector3, s: number) => [p.x + ox * s, p.y + oy * s, p.z - oy * s * lean];
    const [p, q, r, s] = [at(a, 1), at(a, -1), at(b, -1), at(b, 1)];
    corners.push(...p, ...q, ...r, ...p, ...r, ...s);
  };
  const dice = (n: number) => {
    const v = Math.sin(n * 127.1 + side * 31.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const [cx, cy] = [mid.x + side * size.x * 0.3, mid.y - size.y * 0.12];
  const rays = Math.round(7 + how * 8);
  const reach = size.x * (0.16 + how * 0.7);
  const STEPS = 9;
  const web: [number, number][][] = [];
  for (let i = 0; i < rays; i++) {
    let a = ((i + dice(i) * 0.7) / rays) * Math.PI * 2;
    let [x, y] = [cx, cy];
    const ray: [number, number][] = [[x, y]];
    const step = (reach * (0.55 + dice(i + 50) * 0.45)) / STEPS;
    for (let k = 0; k < STEPS; k++) {
      a += (dice(i * 13 + k) - 0.5) * 0.5;
      const [nx, ny] = [x + Math.cos(a) * step, y + Math.sin(a) * step];
      draw(x, y, nx, ny, 0.0055 * (1 - k / (STEPS + 3)));
      [x, y] = [nx, ny];
      ray.push([x, y]);
    }
    web.push(ray);
  }
  // From ray to ray, in rings that do not close everywhere.
  for (let ring = 1; ring < 2 + how * 4; ring++)
    for (let i = 0; i < rays; i++) {
      if (dice(ring * 71 + i) > 0.72) continue;
      const [p, q] = [web[i]![ring]!, web[(i + 1) % rays]![ring]!];
      draw(p[0], p[1], q[0], q[1], 0.0035);
    }
  if (!corners.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  g.computeVertexNormals();
  line ??= toonUnique({ color: 0xe6eef2, raw: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }); // prettier-ignore
  const m = new THREE.Mesh(g, line);
  m.name = 'cracks';
  m.userData.noDent = true;
  m.renderOrder = 1;
  return m;
}

/** The rear lamps of this car alone: an ambulance shares them with every other. */
function own(group: THREE.Object3D): Lit['tail'] {
  const mine = new Map<THREE.Material, THREE.MeshToonMaterial>();
  for (const m of parts(group)) {
    if (stuff(m) !== 'tail') continue;
    const is = m.material as THREE.MeshToonMaterial;
    if (!mine.has(is)) mine.set(is, is.clone());
    m.material = mine.get(is)!;
  }
  return mine.size ? [...mine.values()].map((m) => ({ m, rest: m.emissiveIntensity })) : null;
}

/** One picture of one car. `state` changes when its shape or its windows do. */
export function lit(group: THREE.Object3D, was: Lit | undefined, says: Says, state: string): Lit {
  const l = was ?? { broken: 0, tail: null, brakes: false, drawn: '', cracks: null, beam: undefined };
  if (says.broken !== l.broken) {
    // (A car that comes with broken lamps lost their glass long ago.)
    for (let n = 0; n < 4; n++) if (((says.broken & ~l.broken) >> n) & 1) smash(group, n, !!was);
    l.broken = says.broken;
  }
  if (says.brakes !== l.brakes) {
    l.tail ??= own(group);
    for (const { m, rest } of l.tail ?? []) m.emissiveIntensity = says.brakes ? Math.max(BRAKES, rest) : rest;
    l.brakes = says.brakes;
  }
  const key = says.crack ? `${says.crack} ${state}` : '';
  if (key !== l.drawn) {
    l.drawn = key;
    l.cracks?.removeFromParent();
    l.cracks?.geometry.dispose();
    l.cracks = says.crack ? crack(group, says.crack, says.from) : null;
    if (l.cracks) group.add(l.cracks);
  }
  // The one beam of a patrol car comes out of the lamp that is left.
  const beam = l.broken & 3;
  for (const o of group.children) {
    const s = o as THREE.SpotLight;
    if (!s.isSpotLight) continue;
    l.beam ??= s.intensity;
    s.position.x = beam === 1 ? -0.6 : beam === 2 ? 0.6 : 0;
    s.intensity = beam === 3 ? 0 : l.beam * (beam ? 0.55 : 1);
  }
  return l;
}
