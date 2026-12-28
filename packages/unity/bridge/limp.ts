/**
 * Unity's own physics (Assets/Scripts/Limp.cs, `globalThis.hosts.limp`) for a suspect shot in the leg: his body, the gun he
 * lets go of, and what stands on the tables. For the eye only. The rules go on moving their own body, which is the one
 * that gets hit, cuffed and carried; Unity's starts as he stood when the round landed and is drawn towards the rules' one.
 * Without `hosts.limp` (or with --old-bodies) everything is as the rules have it.
 */
import * as THREE from 'three';
import { FURNITURE, levelGeometry, heightAt, type Piece } from '@ci/shared';
import {
  driverSkeletonFromFrame,
  particlesFromSkeleton,
  ragdollSkeleton,
  type Frame,
  type World,
} from '@ci/sim';
import { Batch } from '../../client/src/render/batch';
import { elsewhere } from '../../client/src/render/elsewhere';

type Host = {
  /** A new place: the boxes that stand fast there (six numbers each: middle, half sizes). */
  Room(boxes: Float32Array, ground: number): void;
  /** A thing that can be knocked about: `[x, y, z, half x, half y, half z, turn, weight]`. Heavy ones spring back. */
  Thing(id: number, about: Float32Array, stays: boolean): void;
  Again(): void;
  Fall(
    who: number,
    now: Float32Array,
    was: Float32Array,
    dt: number,
    part: number,
    x: number,
    z: number,
  ): void;
  Gun(from: Float32Array, to: Float32Array, turn: number): void;
  Hit(who: number, x: number, y: number, z: number, dx: number, dy: number, dz: number): void;
  /** Where the rules have him; `hold` is how hard Unity's body goes after it (0 to 1). */
  Want(who: number, at: Float32Array, hold: number): void;
  Free(who: number): void;
  Step(dt: number): void;
  Body(who: number, to: Float32Array): void;
  /** Place and turn of the gun (7 numbers), then of every thing. */
  Things(to: Float32Array): void;
};
const host = () => (globalThis as unknown as { hosts?: { limp?: Host } }).hosts?.limp;

/** Only this long after the round can a fall still be picked up; after that the rules' body is on show already. */
const FRESH = 0.25;
/** Handing the body back takes this long (s). */
const BACK = 0.35;
/** After a fall things may still roll about. */
const SETTLE = 12;

type Thing = { group: THREE.Group; rest: THREE.Matrix4; p: Piece };
let world: () => World | null = () => null;
let things: Thing[] = [];
let level: unknown = null;
let call: World | null = null;
let at = -1;
let until = -1;
let gun: { t: number } | null = null;
let shots = 0;
/** `lean`: how much of the rules' body is in the picture (0 to 1), for when Unity's is stuck behind something. */
type Body = { at: number; out: Float32Array; back: number; lean: number };
const bodies_ = new Map<number, Body>();
const given = new Map<number, number>();

const TABLES = ['table', 'coffeeTable'];
/** Weight (kg) of a thing, by how much room it takes: a mug is some 300 g, a laptop a kilo and a half. */
const heavy = (s: THREE.Vector3) => Math.min(2, Math.max(0.15, s.x * s.y * s.z * 900));

class Loose extends Batch {
  constructor(
    private root: THREE.Object3D,
    private piece: Piece,
  ) {
    super();
  }
  override add(...a: Parameters<Batch['add']>): void {
    const one = new Batch();
    one.add(...a);
    const g = new THREE.Group();
    one.flush(g, true);
    this.root.add(g);
    const b = new THREE.Box3().setFromObject(g);
    // It stood where the piece is, turned any way: the box round it, unturned, is near enough for a mug.
    const [x, y, z, o = {}] = [a[2], a[3], a[4], a[5]];
    void [x, y, z];
    const ry = (o.ry ?? 0) + (o.frame?.ry ?? 0);
    a[1].computeBoundingBox();
    const size = a[1].boundingBox!.getSize(new THREE.Vector3());
    hold(g, b.getCenter(new THREE.Vector3()), size, ry, heavy(size), false, this.piece);
  }
}
class Whole extends Batch {}

const pending: { group: THREE.Group; about: number[]; stays: boolean; rest: THREE.Matrix4; p: Piece }[] = [];
function hold(
  group: THREE.Group,
  mid: THREE.Vector3,
  size: THREE.Vector3,
  ry: number,
  kg: number,
  stays: boolean,
  p: Piece,
): void {
  const rest = new THREE.Matrix4().makeRotationY(ry).setPosition(mid);
  pending.push({ group, about: [mid.x, mid.y, mid.z, size.x / 2, size.y / 2, size.z / 2, ry, kg], stays, rest: rest.invert(), p }); // prettier-ignore
}

export function bodies(w: () => World | null): void {
  if (!host()) return;
  world = w;
  elsewhere.piece = (p, root) => {
    if (!TABLES.includes(p.furniture!)) return null;
    const g = new THREE.Group();
    root.add(g);
    const s = FURNITURE[p.furniture!];
    const b = new Whole();
    // What it is made of comes right after this call; by the first picture it is all in.
    void Promise.resolve().then(() => b.flush(g, true));
    hold(g, new THREE.Vector3(p.center.x, p.center.y, p.center.z), new THREE.Vector3(s.w, s.h, s.d), (p.turns ?? 0) * (Math.PI / 2), 18, true, p); // prettier-ignore
    return b;
  };
  elsewhere.onTop = (p, root) => (TABLES.includes(p.furniture!) ? new Loose(root, p) : null);
  elsewhere.body = body;
  elsewhere.gun = flung;
}

/** The place of this call, once: what stands fast, and what can be knocked. */
function room(w: World): void {
  const h = host()!;
  if (w === call) return;
  call = w;
  at = until = -1;
  gun = null;
  shots = w.events.length;
  bodies_.clear();
  given.clear();
  if (w.level.id === level && !pending.length) {
    h.Again();
    lay();
    return;
  }
  level = w.level.id;
  const fast = levelGeometry(w.level).colliders.filter(
    (c) => !TABLES.some((t) => c.tag === `furniture:${t}`),
  );
  h.Room(new Float32Array(fast.flatMap((c) => [c.center.x, c.center.y, c.center.z, c.half.x, c.half.y, c.half.z])), 0); // prettier-ignore
  things = pending.splice(0).map(({ group, rest, p, about, stays }, i) => {
    h.Thing(i, new Float32Array(about), stays);
    return { group, rest, p };
  });
}

/** Frames of a video of the call are older than the call itself: those show what the rules had. */
const live = (w: World | null, f: Frame): w is World => !!w && w.frames.length > 1 && f.t > w.t - 0.2;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
let where = new Float32Array(7);
function lay(): void {
  if (where.length !== 7 + things.length * 7) where = new Float32Array(7 + things.length * 7);
  host()!.Things(where);
  things.forEach((x, i) => {
    const o = 7 + i * 7;
    _m.compose(_p.fromArray(where, o), _q.fromArray(where, o + 3), _one).multiply(x.rest);
    x.group.matrixAutoUpdate = false;
    x.group.matrix.copy(_m);
    x.group.matrixWorldNeedsUpdate = true;
  });
}

const suspect = (w: World, i: number) => (i ? w.extras[i - 1] : w.driver);
const shown = (f: Frame, i: number) => (i ? f.extras?.[i - 1] : f.driver);
const points = (d: Frame['driver']) => new Float32Array(d.ragdoll ?? particlesFromSkeleton(driverSkeletonFromFrame(d))); // prettier-ignore

/** Moves everything on to this picture, once a picture. */
function on(w: World, f: Frame): void {
  if (f.t === at) return;
  const dt = at < 0 ? 0 : f.t - at;
  at = f.t;
  if (f.t > until || dt <= 0) return;
  const h = host()!;
  for (; shots < w.events.length; shots++) {
    const e = w.events[shots]!;
    if (e.type !== 'shot' || e.hit?.kind !== 'driver') continue;
    const b = bodies_.get(e.si ?? 0);
    if (b && e.t > b.at + 0.01) h.Hit(e.si ?? 0, e.hit.p.x, e.hit.p.y, e.hit.p.z, e.dir.x, e.dir.y, e.dir.z);
  }
  for (const [i, b] of bodies_) {
    const d = shown(f, i);
    if (!d?.ragdoll) {
      h.Free(i);
      bodies_.delete(i);
      given.set(i, b.at);
      continue;
    }
    const t = f.t - b.at;
    // Nearly a free fall first, led just enough to come down on the same side of things. Then the rules' body, which by
    // now lies about there, has the last word.
    h.Want(i, new Float32Array(d.ragdoll), Math.max(0.16, Math.min(1, (t - 0.4) / 1.3)));
  }
  h.Step(Math.min(0.1, dt));
  for (const [i, b] of bodies_) {
    h.Body(i, b.out);
    const r = shown(f, i)!.ragdoll!;
    const off = Math.hypot(b.out[6]! - r[6]!, b.out[8]! - r[8]!);
    const stuck = f.t - b.at > 2.2 && off > 0.22;
    b.lean = Math.max(0, Math.min(1, b.lean + (stuck ? dt : -dt) * 0.6));
    if (b.lean) for (let j = 0; j < 45; j++) b.out[j]! += (r[j]! - b.out[j]!) * b.lean;
  }
  lay();
}

function start(w: World, i: number, f: Frame): Body | null {
  const l = suspect(w, i)?.legDrop;
  if (!l || given.get(i) === l.at || f.t - l.at > FRESH) return null;
  // The last two ticks he was on his feet.
  const up = w.frames.filter((x) => x.t > l.at - 0.3 && shown(x, i) && !shown(x, i)!.ragdoll);
  const b = shown(up[up.length - 1] ?? f, i)!;
  const a = up.length > 1 ? shown(up[up.length - 2]!, i)! : b;
  const now = points(b);
  host()!.Fall(i, now, points(a), 1 / 30, l.part, l.dir.x, l.dir.z);
  const g = w.groundGun;
  const y = heightAt(w.level, g.pos.x, g.pos.z);
  if (g.visible && w.events.some((e) => e.type === 'drop' && Math.abs(e.t - l.at) < 0.05)) {
    host()!.Gun(now.slice(24, 27), new Float32Array([g.pos.x, y + 0.02, g.pos.z]), g.ry);
    gun = { t: l.at };
  }
  const made = { at: l.at, out: now, back: -1, lean: 0 };
  bodies_.set(i, made);
  until = f.t + SETTLE + 8;
  return made;
}

function body(i: number, f: Frame): ReturnType<typeof ragdollSkeleton> | null {
  const w = world();
  if (!live(w, f)) return null;
  room(w);
  let b = bodies_.get(i) ?? null;
  if (!b && !(b = start(w, i, f))) return null;
  on(w, f);
  const d = shown(f, i)!;
  // The cuffs, the medics and whoever else has hands on him go by the rules' body: from here on so does the picture.
  if (b.back < 0 && (d.cuffs || suspect(w, i)!.handsBehind || suspect(w, i)!.state !== 'prone')) b.back = f.t;
  if (b.back < 0) return ragdollSkeleton(Array.from(b.out));
  const k = (f.t - b.back) / BACK;
  if (k >= 1) {
    host()!.Free(i);
    bodies_.delete(i);
    given.set(i, b.at);
    return null;
  }
  const u = k * k * (3 - 2 * k);
  return ragdollSkeleton(d.ragdoll!.map((v, j) => b.out[j]! + (v - b.out[j]!) * u));
}

const lies = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
function flung(f: Frame): typeof lies | null {
  const w = world();
  if (!live(w, f)) return null;
  room(w);
  on(w, f);
  if (!gun) return null;
  if (f.t > gun.t + 4) {
    gun = null;
    return null;
  }
  lies.p.fromArray(where, 0);
  lies.q.fromArray(where, 3);
  return lies;
}

/** How far the body on show is from the rules' one, at the hips and at the worst point (m), for the checks. */
export function apart(): { hips: number; worst: number } | null {
  const w = world();
  const b = bodies_.get(0);
  const r = w?.driver.ragdoll?.pos;
  if (!b || !r) return null;
  const off = (p: number) => Math.hypot(b.out[p * 3]! - r[p * 3]!, b.out[p * 3 + 1]! - r[p * 3 + 1]!, b.out[p * 3 + 2]! - r[p * 3 + 2]!); // prettier-ignore
  return { hips: off(2), worst: Math.max(...Array.from({ length: 15 }, (_, p) => off(p))) };
}
