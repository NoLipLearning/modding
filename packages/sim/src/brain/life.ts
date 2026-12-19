import { levelGeometry, wrapAngle, type Aabb2, type Level } from '@ci/shared';
import { createRng, type Rng } from '../rng';
import { collide } from '../player';
import { DT, type Walker, type World } from '../types';
import { hashId, trait } from './traits';

/**
 * NPC life, part 1: a day in the life of the people on the sidewalks (patrol map walkers).
 *
 * - NEEDS (errand, rest, social, hunger, home) creep up over time. When one gets high enough, the
 *   walker picks a real place for it from the level: a shop door, a bench, a bus stop, a vending
 *   machine, a house stoop. They keep walking their loop until they pass the spot, step off to it,
 *   idle there for a while (sit, phone, smoke, window-shop), step back and carry on.
 * - CHATS: two walkers who pass close by sometimes stop, face each other for a few seconds, then
 *   part. Pose and facing only: nothing is said.
 * - MEMORY OF THE PLAYER: a walker whose brain remembers an officer shooting, tasing, spraying or
 *   punching nearby keeps their distance (nervous) or stares (bold) for a while. Anyone who
 *   remembers nothing like that is not affected.
 *
 * Where a level has no usable places (other maps, a walk with nothing near it) nothing here
 * happens and the old loop is all you get.
 *
 * Randomness: each walker's own stream (`life.rng`, a plain number), never `world.rng`. All state
 * is plain JSON on the walker, so snapshots and co-op twins carry it. Thinking is staggered: each
 * walker decides about once a second, and the rest of the time only does a distance check or a step.
 */

export const NEEDS = ['errand', 'rest', 'social', 'hunger', 'home'] as const;
export type Need = (typeof NEEDS)[number];

/** What they are doing while stopped. The client only draws two of these (sit, phone). */
export type Act = 'sit' | 'phone' | 'smoke' | 'browse' | 'wait' | 'chat' | 'stare';

export type LifePhase = 'walk' | 'spur' | 'idle' | 'back' | 'chat' | 'wary';

export type LifeState = {
  /** This walker's own dice (a `createRng` state). */
  rng: number;
  /** 0..1 each: how badly they want to do this next. */
  needs: Record<Need, number>;
  phase: LifePhase;
  /** Seconds to this walker's next think (about one). */
  think: number;
  /** Where they are heading (an index into the level's places) and for what, with a give-up timer (s). */
  goal?: { dest: number; need: Need; left: number };
  /** The act they do while stopped, and seconds left in it (idle, chat or a wary hold). */
  act?: Act;
  t: number;
  /** Where to return to after stepping off (the point on the walk). */
  home?: { x: number; z: number };
  /** The walker they are chatting with. */
  chatWith?: number;
  /** Seconds before they will chat again / pick another goal / be wary again. */
  chatCool: number;
  goalCool: number;
  waryCool: number;
  /** Chatty or nervous in this hold: nervous ones back away when you come close. */
  nervous?: boolean;
  /** The last place they went (so they do not go straight back), and how many they have visited. */
  last?: number;
  visits: number;
};

// --- tuning ---------------------------------------------------------------------------------

/** A need this high makes them go and do something. */
export const NEED_GO = 0.65;
/** Per-second rise of each need (before a trait nudge): about 3-6 minutes from empty to the line. */
const RISE: Record<Need, number> = {
  errand: 1 / 260,
  rest: 1 / 300,
  social: 1 / 240,
  hunger: 1 / 420,
  home: 1 / 700,
};
/** A place must be this near (m) the walk to be used (a short step off the sidewalk). */
const SEEK = 13;
/** Give up on a place after this long without passing it (s). */
const GIVE_UP = 420;
/** Within this of the point on the walk, they step off to the place (m). */
const ARRIVE = 0.8;
/** Two walkers this close (m) may stop to chat. */
export const CHAT_RANGE = 2.6;
/** An officer who did something loud is kept this far away (m) by nervous witnesses, stared at from this far by bold ones. */
export const KEEP_AWAY = 7;
export const STARE_FROM = 10;
/** How long a witness remembers (s). */
export const WARY_FOR = 120;
const WARY_KINDS: ReadonlySet<string> = new Set(['shot', 'taser', 'spray', 'punch']);

// --- places ---------------------------------------------------------------------------------

type XZ = { x: number; z: number };

export type Place = {
  /** Index in the level's list (what a goal stores). */
  id: number;
  kind: 'shop' | 'food' | 'atm' | 'vending' | 'payphone' | 'news' | 'bench' | 'table' | 'bus' | 'stoop';
  spot: XZ;
  /** What they face while there. */
  look: XZ;
  needs: readonly Need[];
  acts: readonly Act[];
  dwell: readonly [number, number];
  /** A bench or a stop: they sit or stand ON it, so its own collision does not stop them on the way in. */
  through?: boolean;
};

type Cand = { place: number; anchor: XZ; spur: number };
type Places = { all: Place[]; byWalk: Map<string, Cand[]> };

const FOOD = /DONUT|BURGER|PIZZA|DINER|CAFE|COFFEE|TACO|DELI|FOOD|GRILL|BAKERY|WINGS|NOODLE/i;

/** Where to stand to use something at `at`: a step toward the walk, clear of its own box. */
function standOff(at: XZ, toward: XZ): XZ {
  const dx = toward.x - at.x;
  const dz = toward.z - at.z;
  const d = Math.hypot(dx, dz);
  return d < 0.01 ? at : { x: at.x + (dx / d) * 1.1, z: at.z + (dz / d) * 1.1 };
}

const cache = new WeakMap<Level, Places>();

function nearestOn(pts: readonly XZ[], p: XZ): { at: XZ; d: number } {
  let best = { at: pts[0]!, d: Infinity };
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const a = pts[i]!;
    const b = pts[(i + 1) % n]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const k = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    const at = { x: a.x + dx * k, z: a.z + dz * k };
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (d < best.d) best = { at, d };
  }
  return best;
}

/** Is a walker's body at (x, z) inside a wall or fixture? */
function blocked(x: number, z: number, solids: readonly Aabb2[]): boolean {
  const m = 0.25;
  for (const s of solids)
    if (x > s.minX - m && x < s.maxX + m && z > s.minZ - m && z < s.maxZ + m) return true;
  return false;
}

/** Can they walk from `a` to `b` in a straight line? (`stop` metres short of `b` are not checked.) */
function clearLine(a: XZ, b: XZ, solids: readonly Aabb2[], stop = 0): boolean {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const steps = Math.ceil(Math.max(0, len - stop) / 0.4);
  for (let i = 0; i <= steps; i++) {
    const k = len ? Math.min(len - stop, i * 0.4) / len : 0;
    if (blocked(a.x + (b.x - a.x) * k, a.z + (b.z - a.z) * k, solids)) return false;
  }
  return true;
}

/** Every place on the level a walker might go, and which walks pass close enough to use each. */
export function placesOf(level: Level): Places {
  const hit = cache.get(level);
  if (hit) return hit;
  const all: Place[] = [];
  const add = (p: Omit<Place, 'id'>): void => void all.push({ ...p, id: all.length });

  for (const b of level.buildings ?? []) {
    if (b.door === undefined) continue;
    const a = b.area;
    const off = 1.0;
    const d = b.door;
    const spot: XZ =
      b.facing === 'n'
        ? { x: d, z: a.maxZ + off }
        : b.facing === 's'
          ? { x: d, z: a.minZ - off }
          : b.facing === 'e'
            ? { x: a.maxX + off, z: d }
            : { x: a.minX - off, z: d };
    const look: XZ =
      b.facing === 'n'
        ? { x: d, z: a.maxZ }
        : b.facing === 's'
          ? { x: d, z: a.minZ }
          : b.facing === 'e'
            ? { x: a.maxX, z: d }
            : { x: a.minX, z: d };
    const food = FOOD.test(b.sign ?? '');
    add({
      kind: food ? 'food' : 'shop',
      spot,
      look,
      needs: food ? ['hunger', 'errand'] : ['errand'],
      acts: food ? ['browse', 'wait'] : ['browse', 'browse', 'smoke'],
      dwell: food ? [8, 16] : [6, 14],
    });
  }

  const walkPts = (level.walks ?? []).flatMap((w) => w.points);
  for (const p of level.props) {
    const at = { x: p.pos.x, z: p.pos.z };
    if (p.kind === 'house') {
      // Their stoop: a point just outside the house, on the side facing the nearest walk.
      const w = p.params as { w?: number; d?: number };
      const reach = Math.max(w.w ?? 8, w.d ?? 8) / 2 + 1.3;
      const near = walkPts.length ? nearestOn(walkPts, at).at : null;
      if (!near) continue;
      const dx = near.x - at.x;
      const dz = near.z - at.z;
      const len = Math.hypot(dx, dz) || 1;
      add({
        kind: 'stoop',
        spot: { x: at.x + (dx / len) * reach, z: at.z + (dz / len) * reach },
        look: at,
        needs: ['home'],
        acts: ['wait', 'phone', 'smoke'],
        dwell: [5, 10],
      });
      continue;
    }
    if (p.kind !== 'prop') continue;
    const model = String((p.params as { model?: unknown }).model ?? '');
    const near = walkPts.length ? nearestOn(walkPts, at).at : at;
    switch (model) {
      case 'bench':
        add({
          kind: 'bench',
          spot: at,
          look: near,
          needs: ['rest', 'social'],
          acts: ['sit'],
          dwell: [14, 35],
          through: true,
        });
        break;
      case 'picnic_table':
        add({
          kind: 'table',
          spot: at,
          look: near,
          needs: ['rest', 'social'],
          acts: ['sit'],
          dwell: [15, 35],
          through: true,
        });
        break;
      case 'bus_stop':
        add({
          kind: 'bus',
          spot: at,
          look: near,
          needs: ['rest', 'social'],
          acts: ['phone', 'phone', 'smoke', 'wait'],
          dwell: [10, 25],
          through: true,
        });
        break;
      case 'atm':
        add({
          kind: 'atm',
          spot: standOff(at, near),
          look: at,
          needs: ['errand'],
          acts: ['browse'],
          dwell: [5, 9],
        });
        break;
      case 'vending':
        add({
          kind: 'vending',
          spot: standOff(at, near),
          look: at,
          needs: ['hunger', 'errand'],
          acts: ['browse'],
          dwell: [5, 9],
        });
        break;
      case 'payphone':
        add({
          kind: 'payphone',
          spot: standOff(at, near),
          look: at,
          needs: ['errand', 'social'],
          acts: ['phone'],
          dwell: [8, 18],
        });
        break;
      case 'news_box':
        add({
          kind: 'news',
          spot: standOff(at, near),
          look: at,
          needs: ['errand'],
          acts: ['browse'],
          dwell: [5, 10],
        });
        break;
      default:
        break;
    }
  }

  // Which walks pass near each place, with the point they would step off from. A place that needs a
  // fixture to stand on (a prop) is stepped up to; a bench or a stop is reached up to its edge.
  const { solids } = levelGeometry(level);
  const byWalk = new Map<string, Cand[]>();
  for (const w of level.walks ?? []) {
    const list: Cand[] = [];
    for (const p of all) {
      const { at: anchor, d } = nearestOn(w.points, p.spot);
      if (d > SEEK) continue;
      // A bench or a stop is sat on: only check the way up to a metre short of it.
      if (!p.through && blocked(p.spot.x, p.spot.z, solids)) continue;
      if (!clearLine(anchor, p.spot, solids, p.through ? 1.0 : 0)) continue;
      list.push({ place: p.id, anchor, spur: d });
    }
    byWalk.set(w.id, list);
  }
  const out = { all, byWalk };
  cache.set(level, out);
  return out;
}

// --- state ----------------------------------------------------------------------------------

const SALT = 0x4c1fe5;

/** A fresh life for walker number `wi`, drawn from its own stream. */
export function makeLife(seed: number, wi: number): LifeState {
  const rng = createRng((seed ^ hashId(`life${wi}`) ^ SALT) >>> 0);
  const needs = {} as Record<Need, number>;
  for (const n of NEEDS) needs[n] = Math.round(rng.next() * 0.8 * 1000) / 1000;
  const think = Math.round(rng.next() * 1000) / 1000;
  return {
    rng: rng.state(),
    needs,
    phase: 'walk',
    think,
    t: 0,
    chatCool: Math.round(rng.next() * 20 * 1000) / 1000,
    goalCool: Math.round(rng.next() * 10 * 1000) / 1000,
    waryCool: 0,
    visits: 0,
  };
}

const lifeOf = (world: World, w: Walker, wi: number): LifeState => (w.life ??= makeLife(world.seed, wi));

const nearestOfficer = (world: World, p: XZ): { pos: XZ; d: number } | null => {
  let best: { pos: XZ; d: number } | null = null;
  for (const o of world.officers) {
    if (!o.alive || o.away) continue;
    const d = Math.hypot(o.pos.x - p.x, o.pos.z - p.z);
    if (!best || d < best.d) best = { pos: o.pos, d };
  }
  return best;
};

/** Does this walker remember an officer doing something loud lately? */
export function isWitness(world: World, w: Walker): boolean {
  const b = w.brain;
  if (!b) return false;
  return b.memory.events.some(
    (e) => WARY_KINDS.has(e.kind) && e.who === 'officer' && world.t - e.t <= WARY_FOR,
  );
}

/** The pose name the picture uses for a walker who is stopped for their own reasons (undefined: none). */
export function lifePose(w: Walker): 'sit' | 'holdPhone' | undefined {
  const l = w.life;
  if (!l || l.phase !== 'idle' || w.down) return undefined;
  return l.act === 'sit' ? 'sit' : l.act === 'phone' ? 'holdPhone' : undefined;
}

/** A crowd reaction (shot, taser, fight) breaks up a chat. Called by the walker loop while they react. */
export function lifeDisturbed(w: Walker): void {
  const l = w.life;
  if (!l) return;
  if (l.phase === 'chat') endChat(l);
  else if (l.phase === 'wary') {
    l.phase = 'walk';
    l.t = 0;
    delete l.act;
  }
}

function endChat(l: LifeState): void {
  l.phase = 'walk';
  l.t = 0;
  delete l.act;
  delete l.chatWith;
  const rng = createRng(l.rng);
  l.chatCool = 40 + rng.next() * 30;
  l.rng = rng.state();
}

const faceToward = (w: Walker, x: number, z: number, rate: number): void => {
  const to = Math.atan2(x - w.pos.x, z - w.pos.z);
  w.yaw = wrapAngle(w.yaw + wrapAngle(to - w.yaw) * Math.min(1, rate * DT));
};

/** Walks `w` toward (x, z) at `speed`, round walls. Returns the distance left. */
function stepTo(world: World, w: Walker, x: number, z: number, speed: number, through = false): number {
  const dx = x - w.pos.x;
  const dz = z - w.pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-6) return 0;
  const k = Math.min(1, (speed * DT) / d);
  w.pos.x += dx * k;
  w.pos.z += dz * k;
  if (!through) {
    const { solids } = levelGeometry(world.level);
    collide(w.pos, 0.3, solids, world.level.bounds);
  }
  faceToward(w, x, z, 8);
  w.phase += DT * 6;
  return Math.hypot(x - w.pos.x, z - w.pos.z);
}

// --- thinking (about once a second per walker) ------------------------------------------------

function think(world: World, w: Walker, wi: number, l: LifeState): void {
  const rng = createRng(l.rng);
  const dt = 0.8 + rng.next() * 0.4;
  l.think = dt;
  l.chatCool = Math.max(0, l.chatCool - dt);
  l.goalCool = Math.max(0, l.goalCool - dt);
  l.waryCool = Math.max(0, l.waryCool - dt);

  // Needs creep up. Chatty people want company sooner; nervous ones want to be home sooner.
  const chatty = w.brain ? trait(w.brain, 'chatty') : 0.5;
  const nervous = w.brain ? trait(w.brain, 'nervous') : 0.5;
  for (const n of NEEDS) {
    const mul = n === 'social' ? 0.6 + 0.8 * chatty : n === 'home' ? 0.7 + 0.6 * nervous : 1;
    l.needs[n] = Math.min(1, l.needs[n] + RISE[n] * mul * dt);
  }

  if (l.phase === 'walk') {
    if (l.goal) {
      l.goal.left -= dt;
      if (l.goal.left <= 0) {
        // Never got there (a reaction, a detour): forget it and carry on.
        l.needs[l.goal.need] *= 0.6;
        delete l.goal;
        l.goalCool = 10;
      }
    }
    if (!w.react && !w.waitT && witnessCheck(world, w, l, rng)) {
      l.rng = rng.state();
      return;
    }
    if (!l.goal && l.goalCool <= 0) pickGoal(world, w, wi, l, rng);
    if (l.chatCool <= 0 && !w.waitT && !w.react) maybeChat(world, w, wi, l, rng);
  }
  l.rng = rng.state();
}

/** Picks the strongest need and a place for it on this walker's own walk, if any. */
function pickGoal(world: World, w: Walker, wi: number, l: LifeState, rng: Rng): void {
  let need: Need | null = null;
  let top = NEED_GO;
  for (const n of NEEDS) {
    const v = l.needs[n] + rng.next() * 0.05;
    if (v >= top) {
      top = v;
      need = n;
    }
  }
  if (!need) return;
  const places = placesOf(world.level);
  const cands = (places.byWalk.get(w.walk) ?? []).filter((c) => places.all[c.place]!.needs.includes(need!));
  const taken = new Set<number>();
  for (const [i, o] of world.walkers.entries()) {
    if (i !== wi && o.life?.goal && o.life.phase !== 'walk') taken.add(o.life.goal.dest);
  }
  const options = cands.filter((c) => !taken.has(c.place) && c.place !== l.last);
  if (!options.length) {
    // Nowhere to do that here: the want eases off a little so the next one gets its turn.
    l.needs[need] *= 0.7;
    l.goalCool = 5;
    return;
  }
  // Nearer places are likelier; the dice break ties.
  let sum = 0;
  const weights = options.map((c) => {
    const p = places.all[c.place]!;
    const wgt = 1 / (12 + Math.hypot(p.spot.x - w.pos.x, p.spot.z - w.pos.z));
    sum += wgt;
    return wgt;
  });
  let r = rng.next() * sum;
  let pick = options[options.length - 1]!;
  for (const [i, c] of options.entries()) {
    r -= weights[i]!;
    if (r <= 0) {
      pick = c;
      break;
    }
  }
  l.goal = { dest: pick.place, need, left: GIVE_UP };
}

/** Two walkers close together, both free, may stop to talk. */
function maybeChat(world: World, w: Walker, wi: number, l: LifeState, rng: Rng): void {
  for (const [oi, o] of world.walkers.entries()) {
    if (oi === wi || o.down || o.react || o.waitT) continue;
    const ol = o.life;
    if (!ol || ol.phase !== 'walk' || ol.chatCool > 0) continue;
    if (Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > CHAT_RANGE) continue;
    const ca = w.brain ? trait(w.brain, 'chatty') : 0.5;
    const cb = o.brain ? trait(o.brain, 'chatty') : 0.5;
    const p = Math.min(0.8, 0.25 + 0.35 * ((ca + cb) / 2) + 0.3 * Math.max(l.needs.social, ol.needs.social));
    if (rng.next() >= p) {
      // Not this time: neither of them tries again for a few seconds (they may be past each other by then).
      l.chatCool = ol.chatCool = 5;
      continue;
    }
    const dur = 4 + rng.next() * 5;
    for (const [xl, other] of [
      [l, oi],
      [ol, wi],
    ] as const) {
      xl.phase = 'chat';
      xl.act = 'chat';
      xl.t = dur;
      xl.chatWith = other;
      xl.needs.social *= 0.2;
    }
    return;
  }
}

/** Remembers an officer's violence: keep your distance, or stare. Returns true if they stop to do so. */
function witnessCheck(world: World, w: Walker, l: LifeState, rng: Rng): boolean {
  if (l.waryCool > 0 || !isWitness(world, w)) return false;
  const o = nearestOfficer(world, w.pos);
  if (!o) return false;
  const bold = w.brain ? trait(w.brain, 'bold') : 0.5;
  const nervous = bold < 0.5;
  const from = nervous ? KEEP_AWAY : STARE_FROM;
  if (o.d > from) return false;
  l.phase = 'wary';
  l.act = 'stare';
  l.nervous = nervous;
  l.t = nervous ? 8 + rng.next() * 5 : 4 + rng.next() * 4;
  l.waryCool = l.t + 25;
  return true;
}

// --- one tick -------------------------------------------------------------------------------

/**
 * One tick of a walker's own life. Returns true when they have taken over this tick (the normal walk
 * must not move them); false when they are just walking their loop.
 */
export function lifeStep(world: World, w: Walker, wi: number): boolean {
  const l = lifeOf(world, w, wi);
  l.think -= DT;
  if (l.think <= 0) think(world, w, wi, l);

  switch (l.phase) {
    case 'chat': {
      const other = l.chatWith === undefined ? undefined : world.walkers[l.chatWith];
      if (!other || other.down || other.react || other.life?.chatWith !== wi || other.life.phase !== 'chat') {
        endChat(l);
        return false;
      }
      l.t -= DT;
      faceToward(w, other.pos.x, other.pos.z, 8);
      if (l.t <= 0) {
        endChat(l);
        return false;
      }
      return true;
    }
    case 'wary': {
      const o = nearestOfficer(world, w.pos);
      l.t -= DT;
      if (!o || l.t <= 0 || o.d > STARE_FROM * 1.6) {
        l.phase = 'walk';
        l.t = 0;
        delete l.act;
        return false;
      }
      faceToward(w, o.pos.x, o.pos.z, 7);
      // A nervous witness who has you close gives ground, a few steps and no more.
      if (l.nervous && o.d < KEEP_AWAY * 0.7) {
        const dx = w.pos.x - o.pos.x;
        const dz = w.pos.z - o.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        w.pos.x += (dx / d) * 1.4 * DT;
        w.pos.z += (dz / d) * 1.4 * DT;
        const { solids } = levelGeometry(world.level);
        collide(w.pos, 0.3, solids, world.level.bounds);
        w.phase += DT * 5;
      }
      return true;
    }
    case 'spur': {
      const p = placesOf(world.level).all[l.goal?.dest ?? -1];
      if (!p) return abandon(l);
      if (stepTo(world, w, p.spot.x, p.spot.z, w.speed * 0.8, p.through) < 0.25) {
        l.phase = 'idle';
        const rng = createRng(l.rng);
        l.act = p.acts[Math.floor(rng.next() * p.acts.length)]!;
        l.t = p.dwell[0] + rng.next() * (p.dwell[1] - p.dwell[0]);
        l.rng = rng.state();
      }
      return true;
    }
    case 'idle': {
      const p = placesOf(world.level).all[l.goal?.dest ?? -1];
      if (!p) return abandon(l);
      // Pushed off the spot (a car, a scare): step back to it before carrying on with the wait.
      if (Math.hypot(p.spot.x - w.pos.x, p.spot.z - w.pos.z) > 1.2) {
        l.phase = 'spur';
        return true;
      }
      l.t -= DT;
      faceToward(w, p.look.x, p.look.z, 5);
      if (l.t <= 0) {
        // Done: that need is met. Head back to the walk.
        const g = l.goal!;
        l.needs[g.need] = 0.05;
        l.visits++;
        l.last = g.dest;
        delete l.goal;
        delete l.act;
        l.phase = 'back';
        l.goalCool = 10 + (l.visits % 3) * 6;
      }
      return true;
    }
    case 'back': {
      const h = l.home;
      if (!h || stepTo(world, w, h.x, h.z, w.speed * 0.8, true) < 0.3) {
        l.phase = 'walk';
        delete l.home;
        return false;
      }
      return true;
    }
    default: {
      const g = l.goal;
      if (!g || w.waitT) return false;
      const places = placesOf(world.level);
      const c = (places.byWalk.get(w.walk) ?? []).find((x) => x.place === g.dest);
      if (!c) {
        delete l.goal;
        return false;
      }
      if (Math.hypot(c.anchor.x - w.pos.x, c.anchor.z - w.pos.z) <= ARRIVE) {
        l.home = { x: c.anchor.x, z: c.anchor.z };
        l.phase = 'spur';
        return true;
      }
      return false;
    }
  }
}

function abandon(l: LifeState): boolean {
  delete l.goal;
  delete l.act;
  l.phase = 'walk';
  return false;
}
