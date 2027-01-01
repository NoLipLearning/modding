/**
 * Unity's own physics (Assets/Scripts/Limp.cs, `globalThis.hosts.limp`) for a suspect shot in the leg: his body, the gun he
 * lets go of, and what stands on the tables; and for anybody at all who is hit by a car, with the cars he can land on. For the eye only. The rules go on moving their own body, which is the one
 * that gets hit, cuffed and carried; Unity's starts as he stood when the round landed and is drawn towards the rules' one.
 * Its clock is the rules' own, tick by tick, and it is fed nothing but what the rules recorded, so every copy of a co-op call
 * sees the same fall however fast its pictures come. A Mac and a PC may still round differently: the gun and the body end
 * where the rules have them, and where a mug came to rest the player in the first seat tells the others (`tell`).
 * Without `hosts.limp` (or with --old-bodies) everything is as the rules have it.
 */
import * as THREE from 'three';
import { FURNITURE, carOnGround, levelGeometry, heightAt } from '@ci/shared';
import { clipping, freed, type Clip, type Solid } from './clipping';
import {
  carSolid,
  driverSkeletonFromFrame,
  HANDLER,
  particlesFromSkeleton,
  ragdollSkeleton,
  type Frame,
  type LimpBody,
  type Ragdoll,
  type World,
} from '@ci/sim';
import { Batch } from '../../client/src/render/batch';
import { elsewhere } from '../../client/src/render/elsewhere';

const shocks = !!(globalThis as unknown as { hosts?: { shocks?: boolean } }).hosts?.shocks;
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
  /** Hit by a car: his last two ticks in the rules' own hands. */
  Throw(who: number, now: Float32Array, was: Float32Array, dt: number): void;
  /** Right after `Throw`: he is being tased, and goes over stiff and shaking. */
  Shock?(who: number): void;
  /** What a car is like from the side (see `carSolid`), and then where they all are at the end of a tick. */
  Shape(id: number, line: Float32Array, low: number, high: number): void;
  Cars(at: Float32Array): void;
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
/** Hit by a car, the same two: he is on his way for longer. */
const LANDED = 1.2;
const STILL = 2;
/** After a fall things may still roll about. */
const SETTLE = 12;

/** `home`: where it stands in a new call. `half`: of a table, for the checks. */
type Thing = {
  group: THREE.Group;
  rest: THREE.Matrix4;
  home: THREE.Vector3;
  half: THREE.Vector3 | null;
  size: number;
  still: Still;
};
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
  /** Hit by a car: who it is (see `limpOf`), and the walls he can end up against. */
  thrown?: { who: string; walls: Solid[] };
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

/**
 * Furniture and mugs that nobody has touched yet, some rooms' worth in one model, as the browser has them: hundreds of single
 * mugs across a town cost two milliseconds in every picture. The first one that moves breaks its model up into the single things.
 */
type Still = { batch: Batch; group: THREE.Group; broken: boolean };
const CELL = 20;
const open = new Map<string, Still>();
function still(root: THREE.Object3D, x: number, z: number): Still {
  const key = `${root.id} ${Math.floor(x / CELL)} ${Math.floor(z / CELL)}`;
  let c = open.get(key);
  if (!c) {
    c = { batch: new Batch(), group: new THREE.Group(), broken: false };
    // Not a part of the place: town.ts leaves it out when it counts.
    c.group.userData.loose = true;
    root.add(c.group);
    // What it is made of comes right after this call; by the first picture it is all in.
    if (!open.size)
      void Promise.resolve().then(() => {
        for (const x of open.values()) x.batch.flush(x.group, true, Infinity);
        open.clear();
      });
    open.set(key, c);
  }
  return c;
}
/** Breaks up the models of whatever is no longer where it stood. */
function stir(): void {
  things.forEach((x, i) => {
    if (x.still.broken) return;
    const o = 7 + i * 7;
    for (let k = 0; k < 7; k++)
      if (Math.abs(where[o + k]! - stood[o + k]!) > 0.0005) return show(x.still, true);
  });
}
function show(c: Still, broken: boolean): void {
  c.broken = broken;
  c.group.visible = !broken;
  for (const x of things)
    if (x.still === c) {
      x.group.visible = broken;
      if (broken && !x.group.parent) c.group.parent?.add(x.group);
    }
}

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
    const mid = b.getCenter(new THREE.Vector3());
    const c = still(this.root, mid.x, mid.z);
    c.batch.add(...a);
    // It stood where the piece is, turned any way: the box round it, unturned, is near enough for a mug.
    const [x, y, z, o = {}] = [a[2], a[3], a[4], a[5]];
    void [x, y, z];
    const ry = (o.ry ?? 0) + (o.frame?.ry ?? 0);
    a[1].computeBoundingBox();
    const size = a[1].boundingBox!.getSize(new THREE.Vector3());
    hold(g, mid, size, ry, heavy(size), false, c);
  }
}
class Whole extends Batch {
  constructor(private c: Still) {
    super();
  }
  override add(...a: Parameters<Batch['add']>): void {
    super.add(...a);
    this.c.batch.add(...a);
  }
}

const pending: { group: THREE.Group; about: number[]; stays: boolean; rest: THREE.Matrix4; still: Still }[] =
  [];
function hold(
  group: THREE.Group,
  mid: THREE.Vector3,
  size: THREE.Vector3,
  ry: number,
  kg: number,
  stays: boolean,
  c: Still,
): void {
  const rest = new THREE.Matrix4().makeRotationY(ry).setPosition(mid);
  pending.push({ group, about: [mid.x, mid.y, mid.z, size.x / 2, size.y / 2, size.z / 2, ry, kg], stays, rest: rest.invert(), still: c }); // prettier-ignore
  // Out of the scene altogether: hundreds that are only hidden are still gone through in every picture.
  group.removeFromParent();
}

export function bodies(w: () => World | null): void {
  world = w;
  if (!host()) return;
  elsewhere.piece = (p, root) => {
    if (!TABLES.includes(p.furniture!)) return null;
    const g = new THREE.Group();
    root.add(g);
    const s = FURNITURE[p.furniture!];
    const c = still(root, p.center.x, p.center.z);
    const b = new Whole(c);
    // What it is made of comes right after this call; by the first picture it is all in.
    void Promise.resolve().then(() => b.flush(g, true));
    hold(g, new THREE.Vector3(p.center.x, p.center.y, p.center.z), new THREE.Vector3(s.w, s.h, s.d), (p.turns ?? 0) * (Math.PI / 2), 18, true, c); // prettier-ignore
    return b;
  };
  elsewhere.onTop = (p, root) => (TABLES.includes(p.furniture!) ? new Loose(root) : null);
  elsewhere.body = body;
  elsewhere.limp = (who, f, b) => {
    const w = world();
    if (!live(w, f)) return null;
    room(w);
    on(w, f);
    return drawn(number(who), b, f);
  };
  elsewhere.gun = flung;
  elsewhere.picture = picture;
  elsewhere.heard = heard;
}

/**
 * Every picture, whoever is in it: a player who is run over does not see his own body, but his copy has to throw it all the
 * same, or what comes after it goes another way for him than for his friends.
 */
function picture(f: Frame, camera: THREE.PerspectiveCamera): void {
  const w = world();
  if (!live(w, f)) return;
  room(w);
  on(w, f);
  // A mug far away is less than three dots high: a town full of them costs time in every picture.
  const far = FAR / Math.tan(((camera.fov / 2) * Math.PI) / 180);
  camera.getWorldPosition(_eye);
  things.forEach((x, i) => {
    if (x.half || !x.still.broken) return;
    const o = 7 + i * 7;
    x.group.visible =
      _eye.distanceToSquared(_p.set(where[o]!, where[o + 1]!, where[o + 2]!)) < (x.size * far) ** 2;
  });
}
const FAR = 175;
const _eye = new THREE.Vector3();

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
    pending
      .splice(0)
      .forEach(({ group, rest, still }, i) => Object.assign(things[i] ?? {}, { group, rest, still }));
    stir();
    laid = -1;
    return;
  }
  at = before = until = rest = laid = heeded = -1;
  gun = said = slide = null;
  shots = w.events.length;
  bodies_.clear();
  given.clear();
  shapes.clear();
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
  things = pending.splice(0).map(({ group, rest, about, stays, still }, i) => {
    h.Thing(i, new Float32Array(about), stays);
    return {
      group,
      rest,
      still,
      home: new THREE.Vector3().fromArray(about),
      size: Math.max(about[3]!, about[4]!, about[5]!) * 2,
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
  for (const x of things) if (x.still.broken) show(x.still, false);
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
    const hits = w.events.flatMap((e) => (e.type === 'carHit' && e.t > f.t - FRESH ? [e.t] : []));
    const first = Math.min(...falls, ...hits, otherFalls ? f.t - 1 / TICKS : Infinity) - 1 / TICKS;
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
  thrown(w, frames, n);
  shocked(w, frames, n);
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
  drive(w, f);
  for (const [i, b] of bodies_) {
    if (b.thrown) {
      const r = limpOf(w, f, b.thrown.who);
      const s = i < OTHERS ? suspect(w, i) : null;
      // On his feet again, in cuffs, or lying just as the rules have him for a while already.
      if (b.back < 0 && (!r || s?.handsBehind || (s && shown(f, i)?.cuffs) || at > b.at + STILL + 0.3))
        b.back = at;
      if (!r || (b.back >= 0 && at > b.back + BACK)) {
        h.Free(i);
        bodies_.delete(i);
        continue;
      }
      b.ends = b.end;
      b.end = freed(r, b.thrown.walls);
      h.Want(i, b.end, Math.max(0.3, Math.min(1, 0.3 + (at - b.at - 0.5) * 0.7)));
      continue;
    }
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
    const [from, to] = b.thrown ? [LANDED, STILL] : [LED, LIES];
    b.lean = Math.max(0, Math.min(1, (at - b.at - from) / (to - from)));
    if (b.lean === 1) h.Follow(i);
  }
  whereWas.set(where);
  read();
  stir();
  if (rest > 0 && at >= rest - 0.01) tell(w);
}

/** His first tick on the way down: from here Unity has a body for him. */
function fall(w: World, i: number, frames: readonly Frame[], n: number): void {
  const f = frames[n]!;
  const drop = suspect(w, i)?.legDrop;
  const l = drop;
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

// ---- Hit by a car ----

/** Unity goes by numbers: suspects have their own, everybody else gets one from here on. */
const OTHERS = 100;
const numbers = new Map<string, number>();
function number(who: string): number {
  const [kind, i] = who.split(':');
  if (kind === 'suspect') return Number(i);
  if (!numbers.has(who)) numbers.set(who, OTHERS + numbers.size);
  return numbers.get(who)!;
}
/** The rules' limp body of anybody, by the name the rules have for them (sim/src/carHit.ts, `onFoot`). */
export function limpOf(w: Pick<World, 'civilians'>, f: Frame, who: string): LimpBody | null {
  const [kind, n] = who.split(':');
  const i = Number(n);
  const own = {
    suspect: () => shown(f, i)?.ragdoll,
    officer: () => (i ? f.others?.[i - 1] : f.officer)?.body,
    medic: () => f.ems?.medics[i]?.body,
    fire: () => f.fireCrew?.men.find((m) => m.i === i)?.body,
    walker: () => f.walkers?.[i]?.body,
    k9: () => f.k9?.handler.body,
  }[kind!];
  return (own ? own() : f.civilians?.[w.civilians.findIndex((c) => c.id === who)]?.body) ?? null;
}

/** Everybody a car hit just now. They start from the rules' body, one tick after it: by then it is known how fast that goes. */
function thrown(w: World, frames: readonly Frame[], n: number): void {
  const f = frames[n]!;
  const last = frames[n - 1];
  if (!last) return;
  for (let k = w.events.length - 1; k >= 0 && w.events[k]!.t > f.t - FRESH; k--) {
    const e = w.events[k]!;
    if (e.type !== 'carHit' || e.kind !== 'hit' || last.t < e.t - 1e-6) continue;
    const i = number(e.who);
    const [now, was] = [limpOf(w, f, e.who), limpOf(w, last, e.who)];
    if (given.get(i) === e.t || !now || !was) continue;
    given.set(i, e.t);
    limp(w, e.who, e, e.t, now, was, f.t - last.t);
  }
  // Everybody else who goes down, whatever did it: shot, bowled over, taken down, blown off his feet. Every part of him goes on as fast
  // as the rules sent it: with only the hips' speed a man who is thrown to the ground sat down politely.
  const first = frames[n - 2];
  if (!otherFalls || !first || f.t - first.t > 0.2) return;
  for (const [who, now] of down(w, f)) {
    const i = number(who);
    if (bodies_.has(i) || bodies_.size >= MANY || f.t - (given.get(i) ?? -1) < FRESH) continue;
    const was = limpOf(w, last, who);
    // A taser's shakes are the rules' own.
    if (!was || limpOf(w, first, who)) continue;
    const s = i < OTHERS ? suspect(w, i) : null;
    if ((s ? s.ragdoll : w.bodies?.[who]?.rd)?.tased) continue;
    // A leg shot is `fall`'s, and one in cuffs is in somebody's hands.
    if (s && (shown(f, i)?.cuffs || (s.legDrop && f.t - s.legDrop.at < 1))) continue;
    given.set(i, last.t);
    const [x, z] = [now[6]! - was[6]!, now[8]! - was[8]!];
    const l = Math.hypot(x, z) || 1;
    limp(
      w,
      who,
      { at: { x: now[6]!, z: now[8]! }, dir: { x: x / l, z: z / l } },
      last.t,
      now,
      was,
      f.t - last.t,
    );
  }
}
/** Tased, and past the moment his own locked muscles held him up: how it goes over is dealt in the rules (ragdoll/tase.ts). */
function shocked(w: World, frames: readonly Frame[], n: number): void {
  const f = frames[n]!;
  const last = frames[n - 1];
  if (!shocks || !last) return;
  const all: [string, Ragdoll | null | undefined][] = [w.driver, ...w.extras].map((d, i) => [
    `suspect:${i}`,
    d.ragdoll,
  ]);
  for (const [who, b] of Object.entries(w.bodies ?? {})) all.push([who, b.rd]);
  for (const [who, rd] of all) {
    const z = rd?.tased;
    // Lying down already, there is no way to go.
    if (!z?.speed) continue;
    // By the clock of the rules, not by how far this copy's world is: every copy starts at the same tick.
    const over = z.at + z.lock + z.low;
    const i = number(who);
    if (last.t < over - 1e-6 || f.t > over + FRESH || given.get(i) === over || bodies_.size >= MANY) continue;
    const [now, was] = [limpOf(w, f, who), limpOf(w, last, who)];
    if (!now || !was) continue;
    given.set(i, over);
    const way = { x: Math.sin(z.way), z: Math.cos(z.way) };
    limp(w, who, { at: { x: now[6]!, z: now[8]! }, dir: way }, over, now, was, f.t - last.t);
    if (bodies_.has(i)) host()!.Shock?.(i);
  }
}

/** A bomb in a crowd: no more than this many at once, the rest fall as the rules have it. */
const MANY = 8;

/** Unity has a body for them from here on. */
function limp(
  w: World,
  who: string,
  { at: p, dir }: { at: { x: number; z: number }; dir: { x: number; z: number } },
  t: number,
  now: LimpBody,
  was: LimpBody,
  dt: number,
): void {
  // Unity's ground is flat. On a hill he stays with the rules.
  const high = (d: number) => heightAt(w.level, p.x + dir.x * d, p.z + dir.z * d);
  if ([-4, 0, 6, 14].some((d) => Math.abs(high(d)) > 0.12)) return;
  const i = number(who);
  const out = new Float32Array(now);
  host()!.Throw(i, out, new Float32Array(was), dt);
  const close = (s: Solid) => Math.hypot(Math.max(0, Math.abs(s.p.x - p.x) - s.half.x), Math.max(0, Math.abs(s.p.z - p.z) - s.half.z)) < 25; // prettier-ignore
  bodies_.set(i, { at: t, out, was: out.slice(), end: out, ends: out, back: -1, lean: 0, thrown: { who, walls: walls.filter(close) } }); // prettier-ignore
  until = Math.max(until, at + STILL + 2);
  if (things.length) [until, rest] = [Math.max(until, at + SETTLE + 8), at + SETTLE];
}

/** Everybody who is limp in this tick. */
function* down(w: Pick<World, 'civilians'>, f: Frame): Generator<[string, LimpBody]> {
  const some = (
    kind: string,
    all: readonly ({ body?: LimpBody | null } | null | undefined)[] | undefined,
    from = 0,
  ) =>
    (all ?? []).flatMap((p, i): [string, LimpBody][] => (p?.body ? [[`${kind}:${i + from}`, p.body]] : []));
  yield* some(
    'suspect',
    [f.driver, ...(f.extras ?? [])].map((d) => ({ body: d?.ragdoll })),
  );
  yield* some('officer', [f.officer, ...(f.others ?? [])]);
  yield* some('medic', f.ems?.medics);
  yield* some('walker', f.walkers);
  for (const m of f.fireCrew?.men ?? []) if (m.body) yield [`fire:${m.i}`, m.body];
  for (const [i, c] of (f.civilians ?? []).entries())
    if (c?.body && w.civilians[i]) yield [w.civilians[i].id, c.body];
  if (f.k9?.handler.body) yield [HANDLER, f.k9.handler.body];
}

/** What Unity has every car down as, by its place in the picture. */
const shapes = new Map<number, string>();
/** The cars close to somebody who was thrown, as the rules have them at the end of this tick. */
function drive(w: World, f: Frame): void {
  const flying = [...bodies_.values()].filter((b) => b.thrown);
  if (!flying.length && !shapes.size) return;
  const all: number[] = [];
  f.cars?.forEach((c, i) => {
    if (!flying.some((b) => Math.hypot(b.out[6]! - c.pos.x, b.out[8]! - c.pos.z) < 14)) return;
    const half = w.cars[i]?.half;
    const s = carSolid({ ...c, ...(half ? { half } : {}) } as Parameters<typeof carSolid>[0]);
    const like = `${s.line.length} ${s.long} ${s.low} ${s.high}`;
    if (shapes.get(i) !== like) {
      shapes.set(i, like);
      host()!.Shape(i, new Float32Array(s.line.flat()), s.low, s.high);
    }
    all.push(i, c.pos.x, c.pos.y + carOnGround(w.level, c.pos, c.yaw).y, c.pos.z, c.yaw);
  });
  for (const i of [...shapes.keys()]) if (!all.some((v, k) => k % 5 === 0 && v === i)) shapes.delete(i);
  host()!.Cars(new Float32Array(all));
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
    stir();
    slide = { from, t: at };
  }
  told = null;
}

function body(i: number, f: Frame): ReturnType<typeof ragdollSkeleton> | null {
  const w = world();
  if (!live(w, f)) return null;
  room(w);
  on(w, f);
  const r = shown(f, i)!.ragdoll;
  const own = r && drawn(i, r, f);
  return own ? ragdollSkeleton(own) : null;
}
/** Number `i` in this picture, whose body the rules have at `r`; or null, if that is all there is. */
function drawn(i: number, r: LimpBody, f: Frame): number[] | null {
  const b = bodies_.get(i);
  if (!b) return null;
  const k = b.back < 0 ? 0 : Math.max(0, Math.min(1, (f.t - b.back) / BACK));
  const soft = (x: number) => x * x * (3 - 2 * x);
  const lean = 1 - (1 - soft(b.lean)) * (1 - soft(k));
  const u = at > before ? Math.max(0, Math.min(1, (f.t - before) / (at - before))) : 1;
  // Cuffs and hands go by the rules' body to the millimetre, so there it is that one.
  const exact = soft(k);
  const all = r.map((v, j) => {
    const own = b.was[j]! + (b.out[j]! - b.was[j]!) * u;
    const end = b.ends[j]! + (b.end[j]! - b.ends[j]!) * u;
    return own + (end + (v - end) * exact - own) * lean;
  });
  if (!i) seen.set(all);
  return all;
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
