/**
 * Cars on real springs, bumpers that tear off, hubcaps that pop off and doors that swing (Assets/Scripts/Cars/Cars.cs, `globalThis.hosts.cars`). For the eye
 * only: where a car is and whom it hits stays with the rules. In a call it is fed the rules' own ticks, one after the
 * other, so what it makes of them does not depend on how many pictures a computer manages, and both players of a co-op
 * call see the same. Without `hosts.cars` (or with --old-cars) cars are as in the browser.
 */
import * as THREE from 'three';
import { levelGeometry } from '@ci/shared';
import { AMBULANCE_HALF, CAR_HALF, ENGINE_HALF, type Frame, type World } from '@ci/sim';
import { elsewhere, type Sits } from '../../client/src/render/elsewhere';
import { RAIL_TOP } from '../../client/src/render/railKit';
import { crumpled, crumples, crumpling } from './crumple';
import { pieces, sizes, takeOff, type Pieces } from './carPieces';
import { deflate, flatten, type Flat } from './carWheels';
import { lit, type Lit } from './carLamps';
import { tyresSlide } from '../../client/src/audio/carAudio';
import { carSits, groundY, kerbs } from '../../client/src/render/terrain';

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
    loose: number,
  ): void;
  Shape(id: number, sizes: Float32Array): void;
  Go(id: number): void;
  Hurt(id: number, x: number, z: number, deep: number, old: boolean): void;
  /** True: something lies loose and still moves. */
  Next(ids: Float32Array, at: Float32Array): boolean;
  /** Whether rubber was laid, then `SIZE` numbers for every car of the last `Next`: one call a picture for all of them. */
  Picture(k: number, to: Float32Array): void;
  Seat(id: number, end: number): number;
  /** Where loose things still move, and how the ground is there. */
  Loose(to: Float32Array): number;
  Under(ground: Float32Array): void;
  /** What came off a car and where it is: read out here, put back on a friend's computer. */
  Keep(id: number, to: Float32Array): void;
  Put(id: number, from: Float32Array): void;
  /** Four numbers each: least and most x, least and most z. */
  Kerbs(boxes: Float32Array): void;
  /** Which tyres are flat (bits, as the rules have them); 1 the rear ones slide, 2 in a lawn. */
  Tyres(id: number, flats: number, slides: number): void;
  /** Rubber left on the road since the last time (`MARK` numbers a strip): how many strips. */
  Marks(to: Float32Array): number;
};
const host = () => (globalThis as unknown as { hosts?: { cars?: Host } }).hosts?.cars;

const TICK = 1 / 30;
/** A body tips about the middles of its wheels, this high up (`Car.Hub`). */
const HUB = 0.34;
/** Further than this between two ticks (m) it is another car, or one put somewhere else. */
const JUMP = 4;
/** What `Cars.Sits` writes. */
const PARTS = 8;
const WHEELS = 3 + PARTS * 8;
/** Numbers a wheel (`Cars.Wheel`): how high over its road, how much of that is a flat tyre, how far on that, how hard it slides. */
const WHEEL = 4;
/** Then its broken lamps (bits), how far its windscreen is cracked and where from, and 1 when it brakes (`Cars.Lamp`). */
const LAMPS = WHEELS + 4 * WHEEL;
/** Then what lies loose on its dash: four numbers each of four things (`Cars.Thing`). */
const DASH = LAMPS + 4;
const SIZE = DASH + 16;
const MARK = 6;
/** Numbers a part in what is told to a friend (`Cars.Kept`). */
const KEPT = 12;
/** Then how far each wheel went on its flat tyre (`Cars.All`). */
const RAN = PARTS * KEPT;
const ALL = RAN + 4;
/** How far in front of a car and behind it the ground is measured, for what drags there (`Cars.Ahead`). */
const AHEAD = 3.2;

/** How far out the wheels are, how high up the weight is, how far the springs give under it (m). */
const build = (c: Car) =>
  c.engine
    ? { track: 1, axle: 2.3, weight: 1.15, sag: 0.09, half: ENGINE_HALF }
    : c.ambulance
      ? { track: 0.9, axle: 1.9, weight: 0.95, sag: 0.1, half: AMBULANCE_HALF }
      : { track: 0.86, axle: 1.45, weight: c.suv || c.hirail ? 0.68 : 0.55, sag: 0.11, half: CAR_HALF };
/** What comes off it: 1 the bumpers, 2 the hubcaps, 4 the front doors. The truck on the rails keeps everything. */
const loose = (c: Car) => (c.hirail ? 0 : c.engine ? 3 : 7);
const kind = (c: Car) =>
  `${c.engine ? 'e' : c.ambulance ? 'a' : c.hirail ? 'r' : c.suv ? 's' : c.police ? 'p' : ''}${c.color ?? ''}`;

type Known = {
  pieces: Pieces;
  id: number;
  kind: string;
  x: number;
  z: number;
  dents: number;
  sag: number;
  tyres: number;
};
/** The cars as they were in the last tick, in the rules' order. */
let known: Known[] = [];
let ids = 0;
/** The last tick that was handed over, and where the cars were then and one before. */
let fed = -1;
/** The call those were of. */
let fedOf = '';
let now: readonly Car[] = [];
let was: readonly Car[] = [];
/** The last picture, for a film: its ticks are worked out from the pictures. */
let shown: { t: number; cars: readonly Car[] } | null = null;
let world: () => World | null = () => null;
let level: unknown = null;
let all = new Float32Array(1);
let pose: Float32Array[] = [];
/** Something may lie loose: worth asking before the next tick. */
let loosened = true;
/** The kerbs that were handed over, and how many numbers those were. */
let laid: readonly number[] | null = null;
let long = 0;
/** Room for what `Loose` says. */
const spots = new Float32Array(64);
let late: { x: number; y: number; z: number }[] = [];

const settled = (c: Car) => {
  const s = carSits(c.pos, c.yaw);
  return { ...s, y: s.y + (c.hirail ? RAIL_TOP : 0) };
};
const standing = (f: Frame) => f.cars?.filter((c) => !c.stopped) ?? [];

function forget(): void {
  for (const k of known) host()!.Go(k.id);
  known = [];
  fed = -1;
  now = was = [];
  shown = null;
  trail = [];
  lain.clear();
  said.clear();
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
    const k = best ?? {
      pieces: pieces(c),
      id: ids++,
      kind: kind(c),
      x: 0,
      z: 0,
      dents: 0,
      sag: b.sag,
      tyres: 0,
    };
    if (!best) {
      h.Come(k.id, b.track, b.axle, -b.axle, b.weight, b.sag, b.half.x, b.half.z, loose(c));
      h.Shape(k.id, sizes(k.pieces));
    }
    for (const d of c.dents?.slice(k.dents) ?? []) {
      h.Hurt(k.id, d.x, d.z, d.deep, !best);
      loosened = true;
    }
    const tyres = (c.flats ?? 0) * 4 + (tyresSlide(c) ? 1 : 0) + (c.mud ? 2 : 0);
    if (tyres !== k.tyres) h.Tyres(k.id, c.flats ?? 0, tyres & 3);
    k.tyres = tyres;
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
  const n = loosened ? host()!.Loose(spots) : 0;
  if (n) {
    const under = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const [x, z] = [spots[i * 2]!, spots[i * 2 + 1]!];
      const slope = (dx: number, dz: number) =>
        Math.max(-1, Math.min(1, (groundY(x + dx, z + dz) - groundY(x - dx, z - dz)) / 0.3));
      under.set([groundY(x, z), slope(0.15, 0), slope(0, 0.15)], i * 3);
    }
    host()!.Under(under);
  }
  loosened = host()!.Next(new Float32Array(known.map((k) => k.id)), at);
  // (A car that was not there a tick ago was where it is now.)
  const before = now;
  was = cars.map((c, i) => {
    const b = before[i];
    return b && Math.hypot(b.pos.x - c.pos.x, b.pos.z - c.pos.z) < JUMP ? b : c;
  });
  now = cars;
  fed = t;
  trail.push({ t, at: known.map((k) => ({ id: k.id, x: k.x, z: k.z })) });
  if (trail.length > 90) trail.shift();
}

// ---- co-op: the lowest seat says where things came to rest, and whoever joins later is told all of it ----

/** `cars`: which call it is about; `at`: a car's place at `t`, then what `Cars.Keep` says of it. */
type Told = { cars: string; seat: number; t: number; at: number[][] };
const name = (w: World) => `${w.incident.id} ${w.seed}`;
/** Heard and not yet done: this copy is not as far, or the call is not on the screen. */
let told: Told[] = [];
/** Who was in the room the last time, and when somebody new is to be told. */
let there: Set<string> | null = null;
let due: { id: string; t: number }[] = [];
/** Where the cars were in the last three seconds, and what lay where when it was last looked at and last said. */
let trail: { t: number; at: { id: number; x: number; z: number }[] }[] = [];
const lain = new Map<string, string>();
const said = new Map<string, { is: string; t: number }>();
const LOOK = 30;
/** All of it is said again after this long (s): somebody's copy may have lost it in the meantime. */
const AGAIN = 5;
/** How a part is, to see whether it changed: what lies loose, by where; what hangs swings about, and is one thing. */
const how = (part: number[]) => (part[0] === 2 ? part.slice(5).join() : `${part[0]}`);

const kept = (id: number): number[] => {
  const o = new Float32Array(ALL);
  host()!.Keep(id, o);
  return Array.from(o, (v) => Math.round(v * 1e4) / 1e4);
};
function share(w: World): void {
  for (const d of told.filter((x) => x.cars === name(w) && x.t <= fed + 1e-4)) heed(d);
  told = told.filter((x) => x.cars === name(w) && x.t > fed + 1e-4);

  const room = elsewhere.room?.();
  if (!room) {
    there = null;
    due = [];
    return;
  }
  const old = there;
  const here = room.all.filter((p) => p.seat >= 0);
  there = new Set(here.map((p) => p.id));
  const fresh = old ? here.filter((p) => !old.has(p.id) && p.seat !== room.me) : [];
  // (Again a little later: the first may come before the call is on their screen.)
  for (const p of fresh) due.push({ id: p.id, t: fed }, { id: p.id, t: fed + 4 });
  const waits = new Set(due.map((d) => d.id));
  const first = here.every((p) => p.seat >= room.me || waits.has(p.id));
  const greet = due.filter((d) => d.t <= fed + 1e-4);
  due = due.filter((d) => d.t > fed + 1e-4);
  const say = (ids: readonly string[], at: number[][]) => {
    if (at.length)
      for (const id of ids) room.tell(id, { cars: name(w), seat: room.me, t: fed, at } satisfies Told);
  };
  if (first && greet.length) {
    const all = known
      .map((k) => [k.x, k.z, ...kept(k.id)])
      .filter((a) => a.slice(2).some((v, i) => (i >= RAN || !(i % KEPT)) && v));
    say([...new Set(greet.map((d) => d.id))], all);
  }
  if (Math.round(fed * LOOK) % LOOK) return;
  // What has not moved for a second has come to rest, and what hung a second ago and still does goes on hanging. What is
  // gone here is said too: a copy that lost it asks like that, and whoever still has it answers (`heed`).
  const rest = known.flatMap((k) => {
    if (!k.dents && k.tyres < 4) return [];
    const o = kept(k.id);
    let some = false;
    for (let e = 0; e < PARTS; e++) {
      const mine = o.slice(e * KEPT, (e + 1) * KEPT);
      const [key, is] = [`${k.id} ${e}`, how(mine)];
      const last = said.get(key);
      const stays = mine[0]! > 0 && lain.get(key) === is;
      if (first && stays && (last?.is !== is || fed - last.t > AGAIN - TICK)) {
        said.set(key, { is, t: fed });
        some = true;
      } else o.fill(0, e * KEPT, (e + 1) * KEPT);
      lain.set(key, is);
    }
    // How far a flat tyre has come changes all the time: that goes out every now and then.
    const last = said.get(`${k.id} tyres`);
    if (first && o.slice(RAN).some((v) => v) && (!last || fed - last.t > AGAIN - TICK)) {
      said.set(`${k.id} tyres`, { is: '', t: fed });
      some = true;
    } else o.fill(0, RAN);
    return some ? [[k.x, k.z, ...o]] : [];
  });
  say(
    here.filter((p) => p.seat !== room.me).map((p) => p.id),
    rest,
  );
}
/** From a friend's computer, so anything may be in it. */
function heard(data: unknown): boolean {
  const d = data as Told | null;
  if (!d || typeof d !== 'object' || typeof d.cars !== 'string') return false;
  if (!Number.isFinite(d.seat) || !Number.isFinite(d.t) || !Array.isArray(d.at) || d.at.length > 60)
    return true;
  const at = d.at.filter((a) => Array.isArray(a) && a.length === 2 + ALL && a.every((v) => Number.isFinite(v) && Math.abs(v) < 1e5)); // prettier-ignore
  told = [...told, { cars: d.cars, seat: d.seat, t: d.t, at }].slice(-12);
  return true;
}
function heed(d: Told): void {
  const room = elsewhere.room?.();
  const me = room?.me ?? Infinity;
  if (!trail.length) return;
  // (A copy that waited has no picture of just that moment.)
  const then = trail.reduce((a, b) => (Math.abs(b.t - d.t) < Math.abs(a.t - d.t) ? b : a));
  const back: number[][] = [];
  for (const [x, z, ...o] of d.at) {
    const far = (k: { x: number; z: number }) => Math.hypot(k.x - x!, k.z - z!);
    const car = then.at.reduce((a, b) => (far(b) < far(a) ? b : a), then.at[0]!);
    const is = car && far(car) < 1.5 && known.find((k) => k.id === car.id);
    if (!is) continue;
    const mine = kept(is.id);
    const has = [...mine];
    let [some, more] = [false, false];
    for (let n = 0; n < RAN; n += KEPT) {
      const [theirs, was] = [o[n]!, mine[n]!];
      const moved = [5, 6, 7].some((i) => Math.abs(o[n + i]! - mine[n + i]!) > 0.02);
      // It has been lying here since the last look, so it did not just fall off after that was sent.
      const lies = was === 2 && lain.get(`${is.id} ${n / KEPT}`) === how(mine.slice(n, n + KEPT));
      // Gone, for all this copy knows: anybody who was there knows better. Else the lower seat has it right.
      const take =
        was === 3
          ? theirs === 1 || theirs === 2
          : d.seat < me && was > 0 && ((theirs === 2 && moved) || (theirs === 1 && lies));
      if (take) some = true;
      else o.fill(0, n, n + KEPT);
      // The other way round: they lost what is still here.
      if (theirs === 3 && (was === 1 || was === 2)) more = true;
      else has.fill(0, n, n + KEPT);
    }
    for (let n = RAN; n < ALL; n++) {
      if (o[n]! > mine[n]!) some = true;
      // Theirs is less worn: they stood still, or came later. (A metre or two is only the way since.)
      if (mine[n]! > o[n]! + 2 && o.slice(RAN).some((v) => v)) more = true;
    }
    if (some) {
      host()!.Put(is.id, new Float32Array(o));
      loosened = true;
    }
    if (more) back.push([is.x, is.z, ...has]);
  }
  const from = room?.all.find((p) => p.seat === d.seat)?.id;
  const w = world();
  if (back.length && from && w && d.seat !== me)
    room!.tell(from, { cars: name(w), seat: me, t: fed, at: back } satisfies Told);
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

/** More than this between two pictures of a call (s), and it did not just draw slowly: it stood still. */
const STOOD = 0.5;
/** That long at most (s) is played over; the rest of a longer wait is left out. */
const OVER = 3;
/**
 * The game stood still for a while, or was put right by the server, and the call went on without it. The cars are still the
 * same ones, with what hangs on them: they are taken from where they were to where they are now, instead of coming as new
 * (what an old dent took off is gone for those).
 */
function over(cars: readonly Car[], t: number): void {
  const reach = JUMP + (t - fed) * 35;
  const left = new Set(now.keys());
  const near = (i: number | undefined, c: Car) => {
    const o = i === undefined || !left.has(i) ? undefined : now[i];
    return o && kind(o) === kind(c) ? Math.hypot(o.pos.x - c.pos.x, o.pos.z - c.pos.z) : Infinity;
  };
  const from = cars.map((c, n) => {
    let best: number | undefined = near(n, c) < reach ? n : undefined;
    if (best === undefined) for (const i of left) if (near(i, c) < Math.min(reach, near(best, c))) best = i;
    if (best === undefined) return c;
    left.delete(best);
    return now[best]!;
  });
  fed = Math.max(fed, t - OVER);
  const [start, steps] = [fed, Math.round((t - fed) / TICK)];
  for (let n = 1; n <= steps; n++) {
    const at = cars.map((c, i): Car => {
      const o = from[i]!;
      if (n === steps || o === c) return c;
      const k = n / steps;
      const mix = (x: number, y: number) => x + (y - x) * k;
      // (When it was hit in the meantime nobody knows. Where: most likely there, where it stopped.)
      return { ...c, dents: o.dents, flats: o.flats, pos: { x: mix(o.pos.x, c.pos.x), y: mix(o.pos.y, c.pos.y), z: mix(o.pos.z, c.pos.z) }, yaw: turn(o.yaw, c.yaw, k) }; // prettier-ignore
    });
    tick(at, n === steps ? t : start + n * TICK);
  }
}

function picture(cars: readonly Car[], t: number): void {
  crumpled();
  const w = world();
  if (w && w.level.id !== level) {
    level = w.level.id;
    forget();
    laid = null;
    host()!.Room(new Float32Array(levelGeometry(w.level).colliders.flatMap((c) => [c.center.x, c.center.y, c.center.z, c.half.x, c.half.y, c.half.z]))); // prettier-ignore
  }
  if (kerbs() !== laid || laid.length !== long) {
    [laid, long] = [kerbs(), kerbs().length];
    host()!.Kerbs(new Float32Array(laid));
  }
  const frames = w?.frames;
  // Films of a call show frames older than the call itself.
  const live = !!w && !!frames && frames.length > 1 && t > w.t - 0.2 && t <= w.t + 0.05;
  const same = live && fedOf === name(w);
  if (fed >= 0 && (t < fed - 0.2 || (t > fed + STOOD && !same))) forget();
  if (live) {
    fedOf = name(w);
    // (A call keeps all it had, so nothing of a wait is missing there; patrol keeps the last eight ticks.)
    const least = Math.max(0, frames.length - (fed < 0 ? 8 : OVER / TICK));
    for (const f of frames.slice(least)) {
      if (f.t <= fed + 1e-4) continue;
      if (fed >= 0 && f.t - fed > STOOD) over(standing(f), f.t);
      else if (fed >= 0 && f.t - fed > TICK * 1.5) fill(now, fed, standing(f), f.t);
      else tick(standing(f), f.t);
      share(w);
    }
  } else {
    fedOf = '';
    if (fed < 0) tick(cars, t);
    else if (shown) fill(shown.cars, shown.t, cars, t);
  }
  shown = { t, cars };
  // A call shows what lies between its last two ticks; a film is a tick behind, and catches up below.
  const k = Math.max(0, Math.min(1, live ? (t - fed) / TICK + 1 : (t - fed) / TICK));
  const h = host()!;
  if (all.length < 1 + known.length * SIZE) {
    all = new Float32Array(1 + known.length * SIZE);
    pose = known.map((_, i) => all.subarray(1 + i * SIZE, 1 + (i + 1) * SIZE));
  }
  if (known.length) h.Picture(k, all);
  late = cars.map((c, i) => {
    const [a, b] = [was[i], now[i]];
    if (!known[i]) return { x: 0, y: 0, z: 0 };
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
  /** By wheel (front left, front right, rear left, rear right): how its flat tyre looks, null if it cannot. */
  flat: (Flat | null | undefined)[];
  lit?: Lit;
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
  r = { roads: [], shades: [], off: Array(PARTS).fill(null) as null[], flat: [] };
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

const _r = new THREE.Matrix4();
const _g = new THREE.Matrix4();
const _g2 = new THREE.Matrix4();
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
  for (const { g, z, r } of rig.roads) {
    // A wheel follows its corner up only once its spring is all the way out.
    // (A kerb lifts it, and a flat tyre lets it down.)
    const first = z > 0 ? 0 : 2;
    const track = k.pieces.out[first / 2]!;
    const wheel = (side: number) => WHEELS + (first + (side > 0 ? 0 : 1)) * WHEEL;
    // (How far it hangs in the air goes by the springs themselves: the body may be drawn rocking less.)
    const up = (side: number) => {
      const road = p[wheel(side)]!;
      return road + by * Math.max(0, p[0]! - p[1]! * z + p[2]! * side * track - k.sag - road);
    };
    const [l, o] = [up(1), up(-1)];
    _a.makeRotationZ(Math.atan2(l - o, 2 * track)).setPosition(0, (l + o) / 2 + r, z);
    lay(g, _a.premultiply(_r).multiply(_g2.makeTranslation(0, -r, -z)));
    for (const side of [1, -1]) {
      const [n, i4] = [wheel(side), first + (side > 0 ? 0 : 1)];
      const ran = p[n + 2]!;
      if (!ran) continue;
      const f = (rig.flat[i4] ??= rig.flat[i4] === null ? null : deflate(group, z, side, k.pieces));
      if (!f) continue;
      const pivot = g.children[0]!;
      const own = g.children.find((s) => s.name === `steer:${side}`);
      g.updateWorldMatrix(true, false);
      const fast = Math.abs(now[i]?.speed ?? 0);
      flatten(f, g, {
        down: (side > 0 ? l : o) - p[n]! + p[n + 1]!,
        lean: ((l - o) * side) / (2 * track),
        ran,
        spin: pivot.rotation.x,
        steer: own?.rotation.y ?? 0,
        fast,
      });
    }
  }
  if (!crumpling(group)) {
    const c = now[i];
    const says = { broken: p[LAMPS]!, crack: p[LAMPS + 1]!, from: p[LAMPS + 2]!, brakes: p[LAMPS + 3]! > 0 };
    rig.lit = lit(group, rig.lit, says, `${c?.dents?.length ?? 0} ${c?.glass ?? 0}`);
  }
  for (const { g, rest } of rig.shades) lay(g, _a.multiplyMatrices(_r, rest));
  for (let e = 0; e < PARTS; e++) {
    const n = 3 + e * 8;
    const state = p[n]!;
    if (!state) continue;
    // (It comes off as crumpled as the car is, and that is ready a few pictures after the hit.)
    if (!rig.off[e] && crumpling(group)) continue;
    const g = (rig.off[e] ??= takeOff(group, e, k.pieces, (end) => host()!.Seat(k.id, end)));
    g.visible = state < 3;
    if (state === 1 && e >= 6) {
      // A door hangs on the car as it is drawn.
      const side = e % 2 ? -1 : 1;
      _e.set(0, -side * p[n + 1]!, 0);
      const { hinge, middle } = k.pieces;
      g.position.set(side * middle[0], middle[1], middle[2]).applyEuler(_e);
      g.position.add(_v.set(side * hinge[0], hinge[1], hinge[2])).applyEuler(turned);
      g.position.add(group.position);
      g.quaternion.setFromEuler(turned).multiply(_q.setFromEuler(_e));
      continue;
    }
    g.position.set(p[n + 1]!, p[n + 2]!, p[n + 3]!);
    if (state === 1) g.position.add(late[i]!);
    g.quaternion.set(p[n + 4]!, p[n + 5]!, p[n + 6]!, p[n + 7]!);
  }
}

const strips = new Float32Array(MARK * 100);

export function springs(w: () => World | null): void {
  crumples();
  if (!host()) return;
  world = w;
  // (The bodies listen too: bridge/limp.ts.)
  const others = elsewhere.heard;
  elsewhere.heard = (d) => heard(d) || !!others?.(d);
  elsewhere.cars = {
    picture,
    sits,
    placed,
    dash: (i) => (known[i] && pose[i] ? pose[i]!.subarray(DASH, SIZE) : null),
    marks(lay) {
      if (!known.length || !all[0]) return;
      for (let n = host()!.Marks(strips); n; n = host()!.Marks(strips))
        for (let i = 0; i < n * MARK; i += MARK)
          lay(strips[i]!, strips[i + 1]!, strips[i + 2]!, strips[i + 3]!, strips[i + 4]!, strips[i + 5]!);
    },
    clear() {
      forget();
      for (const r of rigs.values()) r.off.forEach(bin);
      rigs.clear();
    },
  };
}

/** What a check wants to know: every car's springs in this picture, and what came off it. */
export const cars = () =>
  known.map((k, i) => ({
    id: k.id,
    ...sits(i),
    off: Array.from({ length: PARTS }, (_, e) => pose[i]?.[3 + e * 8]),
  }));
