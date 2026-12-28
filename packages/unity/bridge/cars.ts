/**
 * Cars on real springs, and bumpers that tear off (Assets/Scripts/Cars/Cars.cs, `globalThis.hosts.cars`). For the eye
 * only: where a car is and whom it hits stays with the rules. In a call it is fed the rules' own ticks, one after the
 * other, so what it makes of them does not depend on how many pictures a computer manages, and both players of a co-op
 * call see the same. Without `hosts.cars` (or with --old-cars) cars are as in the browser.
 */
import * as THREE from 'three';
import { levelGeometry } from '@ci/shared';
import { AMBULANCE_HALF, CAR_HALF, ENGINE_HALF, type Frame, type World } from '@ci/sim';
import { elsewhere, type Sits } from '../../client/src/render/elsewhere';
import { RAIL_TOP } from '../../client/src/render/railKit';
import { crumpled, crumples } from './crumple';
import { carSits, groundY } from '../../client/src/render/terrain';

type Car = NonNullable<Frame['cars']>[number];
type Host = {
  Room(boxes: Float32Array): void;
  Come(
    id: number,
    track: number,
    front: number,
    rear: number,
    weight: number,
    sag: number,
    wide: number,
    lng: number,
    bumpers: boolean,
  ): void;
  Go(id: number): void;
  Hurt(id: number, x: number, z: number, deep: number, old: boolean): void;
  Next(ids: Float32Array, at: Float32Array): void;
  Sits(id: number, k: number, to: Float32Array): void;
  Seat(id: number, end: number): number;
};
const host = () => (globalThis as unknown as { hosts?: { cars?: Host } }).hosts?.cars;

const TICK = 1 / 30;
/** Further than this between two ticks (m) it is another car, or one put somewhere else. */
const JUMP = 4;
/** What `Cars.Sits` writes, and how high the bumper's own middle is on the car (`Cars.High`). */
const SIZE = 19;
const HIGH = 0.44;
/** How far in front of a car and behind it the ground is measured, for what drags there (`Cars.Ahead`). */
const AHEAD = 3.2;
/** The car tips about the middles of its wheels (`Cars.Hub`). */
const HUB = 0.34;

/** How far out the wheels are, how high up the weight is, how far the springs give under it (m). */
const build = (c: Car) =>
  c.engine
    ? { track: 1, axle: 2.3, weight: 1.15, sag: 0.09, half: ENGINE_HALF }
    : c.ambulance
      ? { track: 0.9, axle: 1.9, weight: 0.95, sag: 0.1, half: AMBULANCE_HALF }
      : { track: 0.86, axle: 1.45, weight: c.suv || c.hirail ? 0.68 : 0.55, sag: 0.11, half: CAR_HALF };
/** Only the plain car and the patrol car have a bumper of their own so far. */
const hasBumper = (c: Car) => !c.engine && !c.ambulance && !c.hirail && !c.suv;
const kind = (c: Car) =>
  `${c.engine ? 'e' : c.ambulance ? 'a' : c.hirail ? 'r' : c.suv ? 's' : c.police ? 'p' : ''}${c.color ?? ''}`;

type Known = { id: number; kind: string; x: number; z: number; dents: number; sag: number };
/** The cars as they were in the last tick, in the rules' order. */
let known: Known[] = [];
let ids = 0;
/** The last tick that was handed over, and where the cars were then and one before. */
let fed = -1;
let now: readonly Car[] = [];
let was: readonly Car[] = [];
/** The last picture, for a film: its ticks are worked out from the pictures. */
let shown: { t: number; cars: readonly Car[] } | null = null;
let world: () => World | null = () => null;
let level: unknown = null;
const pose: Float32Array[] = [];
let late: { x: number; y: number; z: number }[] = [];

const settled = (c: Car) => {
  const s = carSits(c.pos, c.yaw);
  return { ...s, y: s.y + (c.hirail ? RAIL_TOP : 0) - (c.flats ? 0.035 : 0) };
};
const standing = (f: Frame) => f.cars?.filter((c) => !c.stopped) ?? [];

function forget(): void {
  for (const k of known) host()!.Go(k.id);
  known = [];
  fed = -1;
  now = was = [];
  shown = null;
}

/** Which car of the last tick each of these is: the list can lose one in the middle. */
function match(cars: readonly Car[]): Known[] {
  const h = host()!;
  const left = new Set(known);
  const near = (k: Known | undefined, c: Car) =>
    k && left.has(k) && k.kind === kind(c) ? Math.hypot(k.x - c.pos.x, k.z - c.pos.z) : Infinity;
  const next = cars.map((c, i) => {
    let best = near(known[i], c) < JUMP ? known[i] : undefined;
    if (!best) for (const k of left) if (near(k, c) < Math.min(JUMP, near(best, c))) best = k;
    const dents = c.dents?.length ?? 0;
    // (Fewer dents: it was mended.)
    if (best && best.dents <= dents) left.delete(best);
    else best = undefined;
    const b = build(c);
    const k = best ?? { id: ids++, kind: kind(c), x: 0, z: 0, dents: 0, sag: b.sag };
    if (!best) h.Come(k.id, b.track, b.axle, -b.axle, b.weight, b.sag, b.half.x, b.half.z, hasBumper(c));
    for (const d of c.dents?.slice(k.dents) ?? []) h.Hurt(k.id, d.x, d.z, d.deep, !best);
    [k.x, k.z, k.dents] = [c.pos.x, c.pos.z, dents];
    return k;
  });
  for (const k of left) h.Go(k.id);
  return next;
}

function tick(cars: readonly Car[], t: number): void {
  known = match(cars);
  const at = new Float32Array(cars.length * 8);
  cars.forEach((c, i) => {
    const s = settled(c);
    const [x, z] = [Math.sin(c.yaw) * AHEAD, Math.cos(c.yaw) * AHEAD];
    const [ahead, behind] = [groundY(c.pos.x + x, c.pos.z + z), groundY(c.pos.x - x, c.pos.z - z)];
    at.set([c.pos.x, s.y, c.pos.z, c.yaw, s.nose, s.left, ahead, behind], i * 8);
  });
  host()!.Next(new Float32Array(known.map((k) => k.id)), at);
  // (A car that was not there a tick ago was where it is now.)
  const before = now;
  was = cars.map((c, i) => {
    const b = before[i];
    return b && Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) < JUMP ? b : c;
  });
  now = cars;
  fed = t;
}

const turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
/** The cars between two moments that are known. */
const between = (a: readonly Car[], b: readonly Car[], k: number): readonly Car[] =>
  b.map((c, i) => {
    const o = a[i];
    if (!o || Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) > JUMP * 4) return c;
    const mix = (x: number, y: number) => x + (y - x) * k;
    return { ...c, pos: { ...c.pos, x: mix(o.pos.x, c.pos.x), z: mix(o.pos.z, c.pos.z) }, yaw: turn(o.yaw, c.yaw, k) }; // prettier-ignore
  });
/** Up to `cars` at `t`, in steps of a tick, when some of the way is not known. */
function fill(from: readonly Car[], since: number, cars: readonly Car[], t: number): void {
  const start = fed;
  for (let n = 1; start + n * TICK <= t + 1e-4; n++) {
    const at = start + n * TICK;
    tick(t - since < 1e-6 ? cars : between(from, cars, Math.min(1, (at - since) / (t - since))), at);
  }
}

function picture(cars: readonly Car[], t: number): void {
  crumpled();
  const w = world();
  if (w && w.level.id !== level) {
    level = w.level.id;
    forget();
    host()!.Room(new Float32Array(levelGeometry(w.level).colliders.flatMap((c) => [c.center.x, c.center.y, c.center.z, c.half.x, c.half.y, c.half.z]))); // prettier-ignore
  }
  const frames = w?.frames;
  // Films of a call show frames older than the call itself.
  const live = !!w && !!frames && frames.length > 1 && t > w.t - 0.2 && t <= w.t + 0.05;
  if (fed >= 0 && (t < fed - 0.2 || t > fed + 0.5)) forget();
  if (live) {
    for (const f of frames.slice(-8)) {
      if (f.t <= fed + 1e-4) continue;
      if (fed >= 0 && f.t - fed > TICK * 1.5) fill(now, fed, standing(f), f.t);
      else tick(standing(f), f.t);
    }
  } else if (fed < 0) tick(cars, t);
  else if (shown) fill(shown.cars, shown.t, cars, t);
  shown = { t, cars };
  // A call shows what lies between its last two ticks; a film is a tick behind, and catches up below.
  const k = Math.max(0, Math.min(1, live ? (t - fed) / TICK + 1 : (t - fed) / TICK));
  const h = host()!;
  while (pose.length < cars.length) pose.push(new Float32Array(SIZE));
  late = cars.map((c, i) => {
    const [a, b] = [was[i], now[i]];
    if (!known[i]) return { x: 0, y: 0, z: 0 };
    h.Sits(known[i]!.id, k, pose[i]!);
    if (!a || !b) return { x: 0, y: 0, z: 0 };
    const [sa, sb, s] = [settled(a), settled(b), settled(c)];
    return {
      x: c.pos.x - a.pos.x - (b.pos.x - a.pos.x) * k,
      y: s.y - sa.y - (sb.y - sa.y) * k,
      z: c.pos.z - a.pos.z - (b.pos.z - a.pos.z) * k,
    };
  });
}

const flat: Sits = { heave: 0, pitch: 0, roll: 0 };
function sits(i: number): Sits {
  const p = pose[i];
  return known[i] && p ? { heave: p[0]!, pitch: p[1]!, roll: p[2]! } : flat;
}

/** What a car model has that is moved on its own: axles, the shadow under it, and what came off it. */
type Rig = {
  roads: { g: THREE.Object3D; z: number; r: number }[];
  shades: { g: THREE.Object3D; rest: THREE.Matrix4 }[];
  off: (THREE.Group | null)[];
};
const rigs = new Map<THREE.Object3D, Rig>();
function rigOf(group: THREE.Object3D): Rig {
  let r = rigs.get(group);
  if (r) return r;
  // Models that are gone take their loose bumpers with them.
  for (const [g, old] of rigs)
    if (!g.parent) {
      old.off.forEach(bin);
      rigs.delete(g);
    }
  r = { roads: [], shades: [], off: [null, null] };
  for (const g of group.children) {
    if (g.name.startsWith('road:')) {
      const axle = g.children[0]!.position;
      r.roads.push({ g, z: axle.z, r: axle.y });
    }
    if (g.name === 'shade') {
      g.updateMatrix();
      r.shades.push({ g, rest: g.matrix.clone() });
    }
  }
  rigs.set(group, r);
  return r;
}
function bin(g: THREE.Group | null): void {
  g?.parent?.remove(g);
  g?.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
}

/** The half of a shape that is in front (`end` 1) or behind (-1), moved by `dz` and `dy`; null if there is none. */
function half(geo: THREE.BufferGeometry, end: number, dy = 0, dz = 0): THREE.BufferGeometry | null {
  const all = geo.index ? geo.toNonIndexed() : geo;
  const pos = all.getAttribute('position');
  const mine: number[] = [];
  for (let i = 0; i + 2 < pos.count; i += 3)
    if ((pos.getZ(i) + pos.getZ(i + 1) + pos.getZ(i + 2)) * end > 0) mine.push(i, i + 1, i + 2);
  if (!mine.length) return null;
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(all.attributes)) {
    const to = new Float32Array(mine.length * a.itemSize);
    mine.forEach((from, i) => {
      for (let c = 0; c < a.itemSize; c++) to[i * a.itemSize + c] = a.getComponent(from, c);
    });
    out.setAttribute(name, new THREE.BufferAttribute(to, a.itemSize));
  }
  return out.translate(0, dy, dz);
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
    const goes = half(own, end, -HIGH, -seat);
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

const _r = new THREE.Matrix4();
const _g = new THREE.Matrix4();
const _a = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
const lay = (g: THREE.Object3D, m: THREE.Matrix4) => {
  g.matrixAutoUpdate = false;
  g.matrix.copy(m);
  g.matrixWorldNeedsUpdate = true;
};

function placed(i: number, group: THREE.Object3D, by: number): void {
  const k = known[i];
  const p = pose[i];
  if (!k || !p) return;
  const rig = rigOf(group);
  const [heave, pitch, roll] = [p[0]! * by, p[1]! * by, p[2]! * by];
  // The road under it, as the car would lie on it with no springs.
  const turned = group.rotation;
  _g.compose(
    _v.copy(group.position).setY(group.position.y - heave),
    _q.setFromEuler(_e.set(turned.x - pitch, turned.y, turned.z - roll, 'YXZ')),
    _one,
  );
  const back = Math.sin(pitch) * HUB;
  group.position.x -= Math.sin(turned.y) * back;
  group.position.z -= Math.cos(turned.y) * back;
  _r.compose(group.position, _q.setFromEuler(turned), _one).invert().multiply(_g);
  const track = 0.86;
  for (const { g, z, r } of rig.roads) {
    // A wheel follows its corner up only once its spring is all the way out.
    const up = (x: number) => Math.max(0, heave - pitch * z + roll * x - k.sag);
    const [l, o] = [up(track), up(-track)];
    _a.makeRotationZ(Math.atan2(l - o, 2 * track)).setPosition(0, (l + o) / 2 + r, z);
    lay(g, _a.premultiply(_r).multiply(_g.makeTranslation(0, -r, -z)));
  }
  for (const { g, rest } of rig.shades) lay(g, _a.multiplyMatrices(_r, rest));
  for (const e of [0, 1]) {
    const n = 3 + e * 8;
    const state = p[n]!;
    if (!state) continue;
    const g = (rig.off[e] ??= loosen(group, e ? -1 : 1, host()!.Seat(k.id, e ? -1 : 1)));
    g.visible = state < 3;
    g.position.set(p[n + 1]!, p[n + 2]!, p[n + 3]!);
    if (state === 1) g.position.add(late[i]!);
    g.quaternion.set(p[n + 4]!, p[n + 5]!, p[n + 6]!, p[n + 7]!);
  }
}

export function springs(w: () => World | null): void {
  crumples();
  if (!host()) return;
  world = w;
  elsewhere.cars = {
    picture,
    sits,
    placed,
    clear() {
      forget();
      for (const r of rigs.values()) r.off.forEach(bin);
      rigs.clear();
    },
  };
}

/** What a check wants to know: every car's springs and bumpers in this picture. */
export const cars = () =>
  known.map((k, i) => ({ id: k.id, ...sits(i), bumpers: [pose[i]?.[3], pose[i]?.[11]] }));
