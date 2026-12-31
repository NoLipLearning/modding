/**
 * Unity's own physics (Assets/Scripts/Limp.cs, `globalThis.hosts.limp`) for a suspect shot in the leg: his body, the gun he
 * lets go of, and what stands on the tables. For the eye only. The rules go on moving their own body, which is the one
 * that gets hit, cuffed and carried; Unity's starts as he stood when the round landed and is drawn towards the rules' one.
 * Its clock is the rules' own, tick by tick, and it is fed nothing but what the rules recorded, so every copy of a co-op call
 * sees the same fall however fast its pictures come. A Mac and a PC may still round differently: the gun and the body end
 * where the rules have them, and where a mug came to rest the player in the first seat tells the others (`tell`).
 * Without `hosts.limp` (or with --old-bodies) everything is as the rules have it.
 */
import * as THREE from 'three';
import { FURNITURE, levelGeometry, heightAt } from '@ci/shared';
import { clipping, freed, type Clip, type Solid } from './clipping';
import {
  driverSkeletonFromFrame,
  particlesFromSkeleton,
  ragdollSkeleton,
  type Frame,
  type World,
} from '@ci/sim';
import { Batch } from '../../client/src/render/batch';
import { elsewhere } from '../../client/src/render/elsewhere';

const otherFalls = !!(globalThis as unknown as { hosts?: { falls?: unknown } }).hosts?.falls;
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
  Gun(who: number, from: Float32Array, to: Float32Array, turn: number): void;
  Hit(who: number, x: number, y: number, z: number, dx: number, dy: number, dz: number): void;
  /** Where the rules have him; `hold` is how hard Unity's body goes after it (0 to 1). */
  Want(who: number, at: Float32Array, hold: number): void;
  /** From here on he lies as `Want` says, to the millimetre, and only pushes things out of his way. */
  Follow(who: number): void;
  Free(who: number): void;
  /** One tick of the rules. */
  Step(): void;
  /** Puts a thing down somewhere else: x, y, z and its turn. */
  Put(id: number, ...at: number[]): void;
  Body(who: number, to: Float32Array): void;
  /** Place and turn of the gun (7 numbers), then of every thing. */
  Things(to: Float32Array): void;
};
const host = () => (globalThis as unknown as { hosts?: { limp?: Host } }).hosts?.limp;

/** Only this long after the round can a fall still be picked up; after that the rules' body is on show already. */
const FRESH = 0.25;
/** Handing the body back takes this long (s). */
const BACK = 0.35;
/**
 * The fall is Unity's. Between these two (s after the round) it goes over into the rules' body, and from then on he is
 * where a round, a hand or a pair of cuffs finds him.
 */
const LED = 1;
const LIES = 1.8;
/** After a fall things may still roll about. */
const SETTLE = 12;

/** `home`: where it stands in a new call. `half`: of a table, for the checks. */
type Thing = { group: THREE.Group; rest: THREE.Matrix4; home: THREE.Vector3; half: THREE.Vector3 | null };
let world: () => World | null = () => null;
let things: Thing[] = [];
let level: unknown = null;
let call: World | null = null;
/** The last tick that went to Unity, and the one before: a picture is somewhere in between. */
let at = -1;
const TICKS = 30;
let before = -1;
let until = -1;
let gun: { t: number } | null = null;
let shots = 0;
/** `lean`: how much of the rules' body is in the picture (0 to 1). */
/** `out`, `was`: the last two ticks of Unity's body; `end`, `ends`: of the rules' one, out of what it was in (`freed`). */
type Body = {
  at: number;
  out: Float32Array;
  was: Float32Array;
  end: Float32Array;
  ends: Float32Array;
  back: number;
  lean: number;
};
const bodies_ = new Map<number, Body>();
const given = new Map<number, number>();

const TABLES = ['table', 'coffeeTable'];
/** Weight (kg) of a thing, by how much room it takes: a mug is some 300 g, a laptop a kilo and a half. */
const heavy = (s: THREE.Vector3) => Math.min(2, Math.max(0.15, s.x * s.y * s.z * 900));

class Loose extends Batch {
  constructor(private root: THREE.Object3D) {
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
    hold(g, b.getCenter(new THREE.Vector3()), size, ry, heavy(size), false);
  }
}
class Whole extends Batch {}

const pending: { group: THREE.Group; about: number[]; stays: boolean; rest: THREE.Matrix4 }[] = [];
function hold(
  group: THREE.Group,
  mid: THREE.Vector3,
  size: THREE.Vector3,
  ry: number,
  kg: number,
  stays: boolean,
): void {
  const rest = new THREE.Matrix4().makeRotationY(ry).setPosition(mid);
  pending.push({ group, about: [mid.x, mid.y, mid.z, size.x / 2, size.y / 2, size.z / 2, ry, kg], stays, rest: rest.invert() }); // prettier-ignore
}

export function bodies(w: () => World | null): void {
  world = w;
  if (!host()) return;
  elsewhere.piece = (p, root) => {
    if (!TABLES.includes(p.furniture!)) return null;
    const g = new THREE.Group();
    root.add(g);
    const s = FURNITURE[p.furniture!];
    const b = new Whole();
    // What it is made of comes right after this call; by the first picture it is all in.
    void Promise.resolve().then(() => b.flush(g, true));
    hold(g, new THREE.Vector3(p.center.x, p.center.y, p.center.z), new THREE.Vector3(s.w, s.h, s.d), (p.turns ?? 0) * (Math.PI / 2), 18, true); // prettier-ignore
    return b;
  };
  elsewhere.onTop = (p, root) => (TABLES.includes(p.furniture!) ? new Loose(root) : null);
  elsewhere.body = body;
  elsewhere.gun = flung;
  elsewhere.heard = heard;
}

/** The place of this call, once: what stands fast, and what can be knocked. */
function room(w: World): void {
  const h = host()!;
  if (w === call) return;
  // Put right by the server in the middle of a call: the same call, so what lies about goes on lying there.
  const same = call && name(call) === name(w) && Math.abs(w.t - at) < 5;
  call = w;
  if (same) {
    shots = w.events.filter((e) => e.t <= at + 1e-6).length;
    // Should the room have been built again for it, the same things lie in it.
    pending.splice(0).forEach(({ group, rest }, i) => Object.assign(things[i] ?? {}, { group, rest }));
    laid = -1;
    return;
  }
  at = before = until = rest = laid = heeded = -1;
  gun = said = slide = null;
  shots = w.events.length;
  bodies_.clear();
  given.clear();
  if (w.level.id === level && !pending.length) {
    h.Again();
    settle();
    return;
  }
  level = w.level.id;
  const table = (c: { tag?: string }) => TABLES.some((t) => c.tag === `furniture:${t}`);
  const fast = levelGeometry(w.level).colliders.filter((c) => !table(c));
  walls = fast.map((c) => ({ p: c.center, half: c.half }));
  h.Room(new Float32Array(fast.flatMap((c) => [c.center.x, c.center.y, c.center.z, c.half.x, c.half.y, c.half.z])), 0); // prettier-ignore
  things = pending.splice(0).map(({ group, rest, about, stays }, i) => {
    h.Thing(i, new Float32Array(about), stays);
    return {
      group,
      rest,
      home: new THREE.Vector3().fromArray(about),
      half: stays ? new THREE.Vector3().fromArray(about, 3) : null,
    };
  });
  settle();
}
/** Where everything stands in a new call. */
let stood = new Float32Array(0);
let walls: Solid[] = [];
/** All that he can be in, the tables as they stand now. */
const solids = (): Solid[] => [
  ...walls,
  ...things.flatMap(
    ({ half }, i) =>
    half ? [{ p: new THREE.Vector3().fromArray(where, 7 + i * 7), q: new THREE.Quaternion().fromArray(where, 10 + i * 7), half }] : [], // prettier-ignore
  ),
];
function settle(): void {
  read();
  stood = where.slice();
  whereWas.set(where);
  lay(0);
  laid = -1;
}

/** Frames of a video of the call are older than the call itself: those show what the rules had. */
const live = (w: World | null, f: Frame): w is World => !!w && w.frames.length > 1 && f.t > w.t - 0.2;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _p2 = new THREE.Vector3();
const _q2 = new THREE.Quaternion();
const _one = new THREE.Vector3(1, 1, 1);
let where = new Float32Array(7);
let whereWas = new Float32Array(7);
/** Where things were when a friend's copy put them down somewhere else, to slide there from (`tell`). */
let slide: { from: Float32Array; t: number } | null = null;
const SLIDE = 0.6;
function read(): void {
  const n = 7 + things.length * 7;
  if (where.length !== n) [where, whereWas] = [new Float32Array(n), new Float32Array(n)];
  host()!.Things(where);
}
/** Thing `o / 7 - 1` (0: the gun) as it is at `t`, into `p` and `q`. */
function between(o: number, t: number, p: THREE.Vector3, q: THREE.Quaternion): void {
  const u = at > before ? Math.max(0, Math.min(1, (t - before) / (at - before))) : 1;
  p.fromArray(whereWas, o).lerp(_p2.fromArray(where, o), u);
  q.fromArray(whereWas, o + 3).slerp(_q2.fromArray(where, o + 3), u);
  if (!slide || !o) return;
  const k = Math.min(1, Math.max(0, (t - slide.t) / SLIDE));
  p.lerp(_p2.fromArray(slide.from, o), 1 - k);
  q.slerp(_q2.fromArray(slide.from, o + 3), 1 - k);
}
let laid = -1;
function lay(t: number): void {
  if (t === laid) return;
  laid = t;
  things.forEach((x, i) => {
    between(7 + i * 7, t, _p, _q);
    _m.compose(_p, _q, _one).multiply(x.rest);
    x.group.matrixAutoUpdate = false;
    x.group.matrix.copy(_m);
    x.group.matrixWorldNeedsUpdate = true;
  });
  if (slide && t > slide.t + SLIDE) slide = null;
}

const suspect = (w: World, i: number) => (i ? w.extras[i - 1] : w.driver);
const shown = (f: Frame, i: number) => (i ? f.extras?.[i - 1] : f.driver);
const points = (d: Frame['driver']) => new Float32Array(d.ragdoll ?? particlesFromSkeleton(driverSkeletonFromFrame(d))); // prettier-ignore

/** Everything on to the tick this picture is on its way to. */
function on(w: World, f: Frame): void {
  // This may be the first picture for a while: the clock starts just before the fall, whoever draws it how late.
  if (at < 0) {
    const falls = Array.from(
      { length: w.extras.length + 1 },
      (_, i) => suspect(w, i)?.legDrop?.at ?? Infinity,
    );
    const first = Math.min(...falls, otherFalls ? f.t - 1 / TICKS : Infinity) - 1 / TICKS;
    at = before = w.frames.find((x) => x.t > first - 0.01 && x.t < first + FRESH)?.t ?? f.t;
  }
  if (at < f.t) {
    // Ticks come in order, and most often it is only the last one.
    let i = w.frames.length;
    while (i > 0 && w.frames[i - 1]!.t > at + 1e-6) i--;
    for (; i < w.frames.length && at < f.t - 1e-6; i++) {
      // Put right by the server, a copy can skip a few ticks: what lies about still gets all of its time.
      const missed = Math.min(30, Math.round((w.frames[i]!.t - at) * TICKS) - 1);
      if (at <= until) for (let n = 0; n < missed; n++) host()!.Step();
      tick(w, w.frames, i);
    }
  }
  if (f.t < until + 1 || slide) lay(f.t);
}

function tick(w: World, frames: readonly Frame[], n: number): void {
  const f = frames[n]!;
  before = at;
  at = f.t;
  for (let i = 0; i <= w.extras.length; i++) if (!bodies_.has(i)) fall(w, i, frames, n);
  // Also for somebody who joined long after it was all over.
  if (told?.limp === name(w) && at >= told.t) heed();
  if (at > until) return;
  const h = host()!;
  for (; shots < w.events.length && w.events[shots]!.t <= at + 1e-6; shots++) {
    const e = w.events[shots]!;
    if (e.type !== 'shot' || e.hit?.kind !== 'driver') continue;
    const b = bodies_.get(e.si ?? 0);
    if (b && e.t > b.at + 0.01) h.Hit(e.si ?? 0, e.hit.p.x, e.hit.p.y, e.hit.p.z, e.dir.x, e.dir.y, e.dir.z);
  }
  for (const [i, b] of bodies_) {
    const d = shown(f, i);
    const s = suspect(w, i);
    // The cuffs, the medics and whoever else has hands on him go by the rules' body: from here on so does the picture.
    if (b.back < 0 && (!d?.ragdoll || d.cuffs || !s || s.handsBehind || s.state !== 'prone')) b.back = at;
    if (!d?.ragdoll || (b.back >= 0 && at > b.back + BACK)) {
      h.Free(i);
      bodies_.delete(i);
      continue;
    }
    // Nearly a free fall first, led just enough to come down on the same side of things. Then the rules' body, which by
    // now lies about there, has the last word.
    b.ends = b.end;
    b.end = freed(d.ragdoll, solids());
    h.Want(i, b.end, Math.max(0.16, Math.min(1, (at - b.at - 0.4) / 1.1)));
  }
  h.Step();
  for (const [i, b] of bodies_) {
    b.was.set(b.out);
    h.Body(i, b.out);
    b.lean = Math.max(0, Math.min(1, (at - b.at - LED) / (LIES - LED)));
    if (b.lean === 1) h.Follow(i);
  }
  whereWas.set(where);
  read();
  if (rest > 0 && at >= rest - 0.01) tell(w);
}

/** His first tick on the way down: from here Unity has a body for him. */
function fall(w: World, i: number, frames: readonly Frame[], n: number): void {
  const f = frames[n]!;
  const drop = suspect(w, i)?.legDrop;
  const prev = n > 0 ? shown(frames[n - 1]!, i) : undefined;
  const current = shown(f, i);
  let l: { at: number; part: number; dir: { x: number; y?: number; z: number } } | undefined = drop;
  if (
    otherFalls &&
    (!drop || f.t - drop.at > FRESH) &&
    prev &&
    !prev.ragdoll &&
    current?.ragdoll &&
    !current.cuffs &&
    suspect(w, i)?.state !== 'tased'
  ) {
    const start = points(prev),
      landed = current.ragdoll;
    // Recorded pelvic travel gives the velocity of the impact without deciding damage.
    l = {
      at: f.t,
      part: -1,
      dir: { x: (landed[6]! - start[6]!) * TICKS, z: (landed[8]! - start[8]!) * TICKS },
    };
  }
  if (!l || given.get(i) === l.at || f.t < l.at - 1e-6 || !shown(f, i)?.ragdoll) return;
  given.set(i, l.at);
  // Somebody who joins later finds him lying there.
  if (f.t - l.at > FRESH) return;
  // The last two ticks he was on his feet.
  const up = frames.slice(Math.max(0, n - 9), n).filter((x) => shown(x, i) && !shown(x, i)!.ragdoll);
  const b = shown(up[up.length - 1] ?? f, i)!;
  const a = up.length > 1 ? shown(up[up.length - 2]!, i)! : b;
  const now = points(b);
  host()!.Fall(i, now, points(a), 1 / 30, l.part, l.dir.x, l.dir.z);
  const g = w.groundGun;
  if (l.part >= 0 && g.visible && w.events.some((e) => e.type === 'drop' && Math.abs(e.t - l.at) < 0.05)) {
    const y = heightAt(w.level, g.pos.x, g.pos.z);
    host()!.Gun(i, now.slice(24, 27), new Float32Array([g.pos.x, y + 0.02, g.pos.z]), g.ry);
    gun = { t: l.at };
  }
  bodies_.set(i, { at: l.at, out: now, was: now.slice(), end: now, ends: now, back: -1, lean: 0 });
  read();
  whereWas.set(where);
  until = at + SETTLE + 8;
  rest = at + SETTLE;
}

/** When what was knocked about lies still, for `tell`. */
let rest = -1;
/** What the first seat said, until this copy is as far. */
type Told = { limp: string; seat: number; t: number; at: number[][] };
let told: Told | null = null;
let heeded = -1;
/** Said already, and to whom: somebody who joins later hears it too. */
let said: { what: Told; to: Set<string> } | null = null;
const name = (w: World) => `${w.incident.id} ${w.seed}`;

function tell(w: World): void {
  // He may still shove things about as he crawls: again every so often, and once more when Unity is done with it all.
  rest = at < until - 0.01 ? Math.min(at + 2, until) : -1;
  const room = elsewhere.room?.();
  if (!room) return;
  const moved = things.flatMap((_, i) => {
    const o = 7 + i * 7;
    const a = Array.from(where.subarray(o, o + 7), (v) => Math.round(v * 1e4) / 1e4);
    return a.some((v, k) => Math.abs(v - stood[o + k]!) > 0.001) ? [[i, ...a]] : [];
  });
  if (said && JSON.stringify(said.what.at) === JSON.stringify(moved)) return;
  said = { what: { limp: name(w), seat: room.me, t: at, at: moved }, to: new Set() };
  pass();
}
function pass(): void {
  const room = said && elsewhere.room?.();
  if (!room) return;
  for (const p of room.all)
    if (p.seat > room.me && !said!.to.has(p.id)) {
      said!.to.add(p.id);
      room.tell(p.id, said!.what);
    }
}
/** From a friend's computer, so anything may be in it. */
function heard(data: unknown): boolean {
  const d = data as Told | null;
  if (!d || typeof d !== 'object' || typeof d.limp !== 'string') return false;
  // Who has only just joined may hear it before the call is on the screen: whether it is about this one is seen to later.
  const me = elsewhere.room?.()?.me ?? Infinity;
  if (typeof d.seat !== 'number' || d.seat >= me || typeof d.t !== 'number') return true;
  if (!Array.isArray(d.at) || d.at.length > 200) return true;
  if (told?.limp === d.limp && told.seat < d.seat) return true;
  told = { ...d, at: d.at.filter((a) => Array.isArray(a) && a.length === 8 && a.every(Number.isFinite)) };
  return true;
}
function heed(): void {
  if (told!.t > heeded) {
    heeded = told!.t;
    const from = where.slice();
    for (const [i, ...a] of told!.at) {
      const h = things[i!]?.home;
      if (h && Math.hypot(a[0]! - h.x, a[1]! - h.y, a[2]! - h.z) < 6) host()!.Put(i!, ...a);
    }
    read();
    whereWas.set(where);
    slide = { from, t: at };
  }
  told = null;
}

function body(i: number, f: Frame): ReturnType<typeof ragdollSkeleton> | null {
  const w = world();
  if (!live(w, f)) return null;
  room(w);
  on(w, f);
  const b = bodies_.get(i);
  const r = shown(f, i)!.ragdoll;
  if (!b || !r) return null;
  const k = b.back < 0 ? 0 : Math.max(0, Math.min(1, (f.t - b.back) / BACK));
  const soft = (x: number) => x * x * (3 - 2 * x);
  const lean = 1 - (1 - soft(b.lean)) * (1 - soft(k));
  const u = at > before ? Math.max(0, Math.min(1, (f.t - before) / (at - before))) : 1;
  // Cuffs and hands go by the rules' body to the millimetre, so there it is that one.
  const exact = soft(k);
  return ragdollSkeleton(
    r.map((v, j) => {
      const own = b.was[j]! + (b.out[j]! - b.was[j]!) * u;
      const end = b.ends[j]! + (b.end[j]! - b.ends[j]!) * u;
      return (seen[j] = own + (end + (v - end) * exact - own) * lean);
    }),
  );
}
/** The body in the last picture, for the checks. */
const seen = new Float32Array(45);

const lies = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
const FLIES = 4;
function flung(f: Frame): typeof lies | null {
  const w = world();
  if (!live(w, f)) return null;
  room(w);
  on(w, f);
  if (said) pass();
  if (!gun || f.t > gun.t + FLIES) return (gun = null);
  between(0, f.t, lies.p, lies.q);
  // The last bit of the way, if something was in between.
  const k = Math.max(0, Math.min(1, (f.t - gun.t - FLIES + 0.6) / 0.6));
  if (k) {
    const g = w.groundGun;
    lies.p.lerp(_p.set(g.pos.x, g.pos.y, g.pos.z), k);
    lies.q.slerp(_q.setFromAxisAngle(_p.set(0, 1, 0), g.ry), k);
  }
  return lies;
}

/**
 * For the checks: how far the body on show is from the rules' one, at the hips and at the worst point (m), and how deep
 * either of them is in the room or in himself.
 */
export function apart(): { hips: number; worst: number; each: number[]; unity: Clip; rules: Clip } | null {
  const w = world();
  const r = w?.driver.ragdoll?.pos;
  if (!w || !r) return null;
  const b = bodies_.get(0);
  const p = b ? seen : Float32Array.from(r);
  const still = levelGeometry(w.level).colliders.map((c): Solid => ({ p: c.center, half: c.half }));
  const off = (i: number) => Math.hypot(p[i * 3]! - r[i * 3]!, p[i * 3 + 1]! - r[i * 3 + 1]!, p[i * 3 + 2]! - r[i * 3 + 2]!); // prettier-ignore
  return {
    hips: off(2),
    worst: Math.max(...Array.from({ length: 15 }, (_, i) => off(i))),
    each: Array.from({ length: 15 }, (_, i) => Math.round(off(i) * 100)),
    unity: clipping(p, b ? solids() : still),
    rules: clipping(r, still),
  };
}
/** For the checks: the last tick, everybody Unity has a body for, and all that can be knocked about, the gun first. */
export const strewn = (): { t: number; bodies: number[]; things: number[] } => ({
  t: at,
  bodies: [...bodies_.values()].flatMap((b) => Array.from(b.out)),
  things: Array.from(where),
});
