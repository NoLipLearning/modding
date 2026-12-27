import { offStreet } from '../streetStop';
import { levelGeometry, wrapAngle, type Aabb2, type Level } from '@ci/shared';
import { createRng, type Rng } from '../rng';
import { findPath } from '../nav';
import { collide } from '../player';
import { DT, type Walker, type World } from '../types';
import { collideCars } from '../vehicle';
import { noticed } from './memory';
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
 * Part 2 (this file too):
 * - GOSSIP: a first-hand witness passes a weaker memory (a "rumor") to walkers they chat with or pass
 *   within 3 m. Rumor holders glance (bold) or keep a shorter distance (nervous). Only first-hand
 *   witnesses pass it on, one hop, so it cannot snowball.
 * - FRIENDS: some walkers on the same walk pair up for a while: one leads, the other follows at an
 *   offset, stops when the leader stops (a shop door, a chat, a bench) and chats while waiting.
 * - REPORTING: a nervous witness of a shooting sometimes pulls out a phone (the holdPhone pose) as if
 *   calling it in. The only trace is a `witnessCall` sim event: no words, no voice, no new call.
 * - GOOD MEMORIES: after the officer helps someone (first aid, Narcan, a medic's treatment) people
 *   nearby remember it ("aid"). They face you for a moment as you pass, and rumors never make them
 *   keep away from you.
 * - MANNERS: walkers step aside for each other and for the officer instead of clipping, and walkers
 *   close to a fistfight between others turn to look (or back off, if timid).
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
export type Act =
  'sit' | 'phone' | 'smoke' | 'browse' | 'wait' | 'chat' | 'stare' | 'greet' | 'gawk' | 'report';

export type LifePhase = 'walk' | 'spur' | 'idle' | 'back' | 'chat' | 'wary' | 'tag' | 'report';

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
  /** Smoking against the wall beside the door (`Place.wall`), and up against it by now. */
  wall?: true;
  leans?: true;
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
  /** Wary of something weaker than a first-hand scare (a rumor, a greeting, a fight): shorter distances. */
  weak?: boolean;
  /** What a wary walker is looking at instead of the officer (where a fight is). */
  look?: { x: number; z: number };
  /** A fistfight they just noticed, not yet looked at. */
  gawk?: { x: number; z: number };
  /** Seconds before they will pass on news again / before they will pair up again / phone again. */
  gossipCool?: number;
  pairCool?: number;
  reportCool?: number;
  /** The time of the shot memory they last decided about phoning over (one decision per shot). */
  reported?: number;
  /** Walking with a friend: `mate` is the follower the leader walks with, `follow` the leader a follower tags after. */
  mate?: number;
  /** Look back briefly when a companion falls behind, then give them room to catch up. */
  waitUntil?: number;
  waitAgain?: number;
  follow?: number;
  /** Seconds this pairing has left (on the follower). */
  pairLeft?: number;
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
/** Part 2: how long a rumor lasts (s), and how much shorter the distances it makes people keep. */
export const RUMOR_FOR = 75;
const RUMOR_SCALE = 0.6;
/** News passes between walkers this close (m). */
export const GOSSIP_RANGE = 3;
/** How long people remember being helped (s), and how near you must be for them to face you (m). */
export const AID_FOR = 240;
export const GREET_FROM = 7;
/** A nervous witness may phone for help up to this long after a shot (s), with this chance. */
const REPORT_WINDOW = 60;
const REPORT_P = 0.45;
/** Walkers this close (m) to a fistfight between others turn to watch it. */
export const FIGHT_LOOK = 14;
/** Friends: how far apart before they split, and the pair's length (s). */
const PAIR_SPLIT = 14;
const PAIR_FOR: readonly [number, number] = [60, 150];
/** Closer than this (m) and walkers give way to each other. */
const ELBOW = 1.0;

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
  /** A bare bit of wall beside it to lean on with a cigarette, on their way in or out. */
  wall?: { at: XZ; look: XZ };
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

/** Where they lean: this far along from the middle of the door, and their feet this far off the wall (m). */
const BESIDE = 1.7;
const OFF_WALL = 0.34;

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

type Walk = NonNullable<Level['walks']>[number];
const clearWalks = new WeakMap<Level, readonly Walk[]>();
/**
 * The level's walks, with any stretch that goes through a building or a fence led round it instead (the park
 * loop ran straight through the restroom's walls: Eric, Dec 24). Worked out once per level.
 */
export function walksOf(level: Level): readonly Walk[] {
  const known = clearWalks.get(level);
  if (known) return known;
  const { solids } = levelGeometry(level);
  const clear = (a: XZ, b: XZ): boolean => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.1);
    // Only what lies beside this stretch can be in its way: a big map has thousands of others.
    const [x0, x1] = [Math.min(a.x, b.x) - 0.01, Math.max(a.x, b.x) + 0.01];
    const [z0, z1] = [Math.min(a.z, b.z) - 0.01, Math.max(a.z, b.z) + 0.01];
    const near = solids.filter((s) => x1 > s.minX && x0 < s.maxX && z1 > s.minZ && z0 < s.maxZ);
    if (!near.length) return true;
    for (let k = 0; k <= n; k++) {
      const x = a.x + ((b.x - a.x) * k) / (n || 1);
      const z = a.z + ((b.z - a.z) * k) / (n || 1);
      if (near.some((s) => x > s.minX && x < s.maxX && z > s.minZ && z < s.maxZ)) return false;
    }
    return true;
  };
  const out = (level.walks ?? []).map((w) => {
    const points = w.points.flatMap((a, i) => {
      const b = w.points[(i + 1) % w.points.length]!;
      if (clear(a, b)) return [a];
      const way = findPath(level, { ...a, y: 0 }, { ...b, y: 0 });
      return way ? [a, ...way.slice(0, -1).map((p) => ({ x: p.x, z: p.z }))] : [a];
    });
    return points.length === w.points.length ? w : { ...w, points };
  });
  clearWalks.set(level, out);
  return out;
}

/** A seat `back` behind the middle of a prop that faces +z before it is turned, and what somebody on it looks at. */
function seatOf(at: XZ, turn: number, back: number): { spot: XZ; look: XZ } {
  const on = (d: number) => ({ x: at.x + Math.sin(turn) * d, z: at.z + Math.cos(turn) * d });
  return { spot: on(back), look: on(6) };
}
/** A picnic table's plank on the side they come from: they face the table, legs under it. */
function plankOf(at: XZ, turn: number, from: XZ): { spot: XZ; look: XZ } {
  const side = (from.x - at.x) * Math.sin(turn) + (from.z - at.z) * Math.cos(turn) < 0 ? -1 : 1;
  const d = side * PLANK;
  return { spot: { x: at.x + Math.sin(turn) * d, z: at.z + Math.cos(turn) * d }, look: at };
}
/** How far a picnic table's seats are from its middle (m). */
const PLANK = 0.76;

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
    // Beside the door, back to the front of the shop, whichever side has room.
    const out = { x: Math.sign(spot.x - look.x), z: Math.sign(spot.z - look.z) };
    const [lo, hi] = out.x ? [a.minZ, a.maxZ] : [a.minX, a.maxX];
    const wall = [BESIDE, -BESIDE]
      .filter((s) => d + s > lo + 0.5 && d + s < hi - 0.5)
      .map((s) => {
        const at = {
          x: look.x + out.x * OFF_WALL + (out.x ? 0 : s),
          z: look.z + out.z * OFF_WALL + (out.x ? s : 0),
        };
        return { at, look: { x: at.x + out.x * 6, z: at.z + out.z * 6 } };
      })
      .find((s) => clearLine(spot, s.at, levelGeometry(level).solids));
    add({
      ...(wall ? { wall } : {}),
      kind: food ? 'food' : 'shop',
      spot,
      look,
      needs: food ? ['hunger', 'errand'] : ['errand'],
      acts: food ? ['browse', 'wait'] : ['browse', 'browse', 'smoke'],
      dwell: food ? [8, 16] : [6, 14],
    });
  }

  const walkPts = walksOf(level).flatMap((w) => w.points);
  for (const p of level.props) {
    const at = { x: p.pos.x, z: p.pos.z };
    if (p.kind === 'house') {
      // On the path up to their front door, clear of the porch and its rails (houseKit.ts), looking at the door.
      if (!walkPts.length) continue;
      const w = p.params as { w?: number };
      const [sin, cos] = [Math.sin(p.rotY ?? 0), Math.cos(p.rotY ?? 0)];
      const by = (x: number): XZ => ({ x: at.x + x * cos - sin, z: at.z - x * sin - cos });
      const front = (w.w ?? 8) / 2;
      add({
        kind: 'stoop',
        spot: by(front + 1.95),
        look: by(front),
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
          ...seatOf(at, p.rotY ?? 0, 0),
          needs: ['rest', 'social'],
          acts: ['sit'],
          dwell: [14, 35],
          through: true,
        });
        break;
      case 'picnic_table':
        add({
          kind: 'table',
          ...plankOf(at, p.rotY ?? 0, near),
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
        // Under its back glass there is a seat.
        add({
          kind: 'bus',
          ...seatOf(at, p.rotY ?? 0, -0.33),
          needs: ['rest'],
          acts: ['sit'],
          dwell: [14, 30],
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
  for (const w of walksOf(level)) {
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

/** Did they only hear about it (from a witness)? */
export function hearsay(world: World, w: Walker): boolean {
  const b = w.brain;
  return (
    !!b &&
    b.memory.events.some((e) => e.kind === 'rumor' && e.who === 'officer' && world.t - e.t <= RUMOR_FOR)
  );
}

/** Does this walker remember the officer helping someone lately? */
export function wasHelped(world: World, w: Walker): boolean {
  const b = w.brain;
  return (
    !!b && b.memory.events.some((e) => e.kind === 'aid' && e.who === 'officer' && world.t - e.t <= AID_FOR)
  );
}

/** The pose name the picture uses for a walker who is stopped for their own reasons (undefined: none). */
export function lifePose(
  w: Walker,
):
  | 'leanSmoke'
  | 'leanDrag'
  | 'seated'
  | 'holdPhone'
  | 'browse'
  | 'converse'
  | 'greet'
  | 'checkTime'
  | 'smoke'
  | 'drag'
  | undefined {
  const l = w.life;
  // (Held by an officer they stand up straight.)
  if (!l || w.down || w.react || w.stop) return undefined;
  if (l.phase === 'wary' && l.act === 'greet' && l.t > 0.7) return 'greet';
  if (l.phase === 'chat' && (l.t + (w.yaw < 0 ? 1.3 : 0)) % 2.6 < 1.1) return 'converse';
  if (l.phase === 'report') return 'holdPhone';
  if (l.phase !== 'idle') return undefined;
  if (l.act === 'browse') return 'browse';
  if (l.act === 'smoke' && l.leans) return l.t % 5.5 < 1.5 ? 'leanDrag' : 'leanSmoke';
  // (On the way to the wall: walking.)
  if (l.act === 'smoke' && l.wall) return undefined;
  if (l.act === 'smoke') return l.t % 5.5 < 1.5 ? 'drag' : 'smoke';
  if (l.act === 'wait' && l.t % 6 < 1.4) return 'checkTime';
  return l.act === 'sit' ? 'seated' : l.act === 'phone' ? 'holdPhone' : undefined;
}

/** A fistfight between others broke out at `at`: walkers close by will turn to look (see `think`). */
export function noticeFight(world: World, at: XZ): void {
  for (const [wi, w] of world.walkers.entries()) {
    if (w.down || w.react || w.post || w.job !== undefined) continue;
    if (Math.hypot(w.pos.x - at.x, w.pos.z - at.z) > FIGHT_LOOK) continue;
    lifeOf(world, w, wi).gawk = { x: at.x, z: at.z };
  }
}

/** A crowd reaction (shot, taser, fight) breaks up a chat. Called by the walker loop while they react. */
export function lifeDisturbed(w: Walker): void {
  const l = w.life;
  if (!l) return;
  // Off the wall, whatever it was; they settle against it again when it is over.
  delete l.leans;
  if (l.phase === 'chat') endChat(l);
  else if (l.phase === 'wary') endWary(l);
  else if (l.phase === 'report') {
    l.phase = 'walk';
    l.t = 0;
    delete l.act;
  } else if (l.phase === 'tag') {
    // A scare splits up the pair; the leader notices on their own next tick.
    leaveGroup(l);
    l.phase = 'walk';
    l.t = 0;
    delete l.act;
  }
  delete l.gawk;
}

function endWary(l: LifeState): void {
  l.phase = 'walk';
  l.t = 0;
  delete l.act;
  delete l.look;
  delete l.weak;
}

/** A follower stops following (the leader finds out by itself). */
function leaveGroup(l: LifeState): void {
  if (l.follow === undefined) return;
  delete l.follow;
  delete l.pairLeft;
  l.pairCool = 60;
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

/** Is there a car right in their way? (They are put back outside it.) */
function carInWay(world: World, w: Walker): boolean {
  const { x, z } = w.pos;
  collideCars(world, w.pos, 0.25);
  return w.pos.x !== x || w.pos.z !== z;
}

// --- thinking (about once a second per walker) ------------------------------------------------

function think(world: World, w: Walker, wi: number, l: LifeState): void {
  const rng = createRng(l.rng);
  const dt = 0.8 + rng.next() * 0.4;
  l.think = dt;
  l.chatCool = Math.max(0, l.chatCool - dt);
  l.goalCool = Math.max(0, l.goalCool - dt);
  l.waryCool = Math.max(0, l.waryCool - dt);
  for (const k of ['gossipCool', 'pairCool', 'reportCool'] as const) if (l[k]) l[k] = Math.max(0, l[k]! - dt);
  if (l.gawk && w.react) delete l.gawk;
  if (l.phase === 'tag' && l.pairLeft !== undefined && (l.pairLeft -= dt) <= 0) {
    leaveGroup(l);
    l.phase = 'walk';
    l.t = 0;
    delete l.act;
  }
  // Anyone who saw it first-hand tells whoever is close.
  if (l.phase !== 'chat' && isWitness(world, w)) spreadNews(world, w, wi, l, rng);

  // Needs creep up. Chatty people want company sooner; nervous ones want to be home sooner.
  const chatty = w.brain ? trait(w.brain, 'chatty') : 0.5;
  const nervous = w.brain ? trait(w.brain, 'nervous') : 0.5;
  for (const n of NEEDS) {
    const mul = n === 'social' ? 0.6 + 0.8 * chatty : n === 'home' ? 0.7 + 0.6 * nervous : 1;
    l.needs[n] = Math.min(1, l.needs[n] + RISE[n] * mul * dt);
  }

  if (l.phase === 'walk' || l.phase === 'tag') {
    if (l.goal) {
      l.goal.left -= dt;
      if (l.goal.left <= 0) {
        // Never got there (a reaction, a detour): forget it and carry on.
        l.needs[l.goal.need] *= 0.6;
        delete l.goal;
        l.goalCool = 10;
      }
    }
    if (
      !w.react &&
      !w.waitT &&
      (reportCheck(world, w, wi, l, rng) || gawkCheck(w, l, rng) || witnessCheck(world, w, l, rng))
    ) {
      leaveGroup(l);
      l.rng = rng.state();
      return;
    }
    if (l.phase === 'walk') {
      if (!l.goal && l.goalCool <= 0) pickGoal(world, w, wi, l, rng);
      if (l.chatCool <= 0 && !w.waitT && !w.react) maybeChat(world, w, wi, l, rng);
    }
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
    if (oi === wi || o.down || o.react || o.waitT || o.stop) continue;
    const ol = o.life;
    if (!ol || ol.phase !== 'walk' || ol.chatCool > 0) continue;
    // Friends who are out together chat with each other, not with strangers.
    if (l.mate !== undefined || ol.mate !== undefined) continue;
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
    // A long chat is the surest way for news to travel.
    if (isWitness(world, w)) tellRumor(world, o);
    if (isWitness(world, o)) tellRumor(world, w);
    return;
  }
}

/** Gives `to` a rumor of what the officer did (unless they saw it, or already heard). */
function tellRumor(world: World, to: Walker): void {
  if (!to.brain || to.down || isWitness(world, to) || hearsay(world, to)) return;
  noticed(to.brain, 'rumor', world.t, 'officer');
}

/** A first-hand witness tells walkers within a few metres, now and then. */
function spreadNews(world: World, w: Walker, wi: number, l: LifeState, rng: Rng): void {
  if (l.gossipCool) return;
  let told = false;
  for (const [oi, o] of world.walkers.entries()) {
    if (oi === wi || o.down || !o.brain) continue;
    if (Math.abs(o.pos.x - w.pos.x) > GOSSIP_RANGE || Math.abs(o.pos.z - w.pos.z) > GOSSIP_RANGE) continue;
    if (Math.hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) > GOSSIP_RANGE) continue;
    if (isWitness(world, o) || hearsay(world, o)) continue;
    if (rng.next() < 0.65) {
      tellRumor(world, o);
      told = true;
    }
  }
  l.gossipCool = told ? 8 : 1;
}

/** A nervous witness of a shooting sometimes pulls out a phone and "calls it in". Returns true if they start. */
function reportCheck(world: World, w: Walker, wi: number, l: LifeState, rng: Rng): boolean {
  const b = w.brain;
  if (!b || l.reportCool || trait(b, 'bold') >= 0.5) return false;
  let shot: number | undefined;
  for (const e of b.memory.events)
    if (e.kind === 'shot' && world.t - e.t <= REPORT_WINDOW && e.t !== l.reported) shot = e.t;
  if (shot === undefined) return false;
  l.reported = shot; // one decision per shot, yes or no
  if (rng.next() >= REPORT_P) return false;
  l.phase = 'report';
  l.act = 'report';
  l.t = 6 + rng.next() * 5;
  l.reportCool = 120;
  world.events.push({ t: world.t, type: 'witnessCall', walker: wi, at: { ...w.pos } });
  return true;
}

/** A walker who noticed a fistfight nearby turns to watch (timid ones back away from it). */
function gawkCheck(w: Walker, l: LifeState, rng: Rng): boolean {
  const g = l.gawk;
  if (!g) return false;
  delete l.gawk;
  l.phase = 'wary';
  l.act = 'gawk';
  l.look = g;
  l.weak = true;
  l.nervous = (w.brain ? trait(w.brain, 'bold') : 0.5) < 0.35;
  l.t = 3 + rng.next() * 3;
  l.waryCool = Math.max(l.waryCool, l.t + 3);
  return true;
}

/**
 * Remembers an officer's violence: keep your distance, or stare. A rumor does the same, weaker; unless
 * they remember the officer helping someone, then it does nothing. Someone who was helped faces you
 * for a moment as you pass. Returns true if they stop to do so.
 */
function witnessCheck(world: World, w: Walker, l: LifeState, rng: Rng): boolean {
  if (l.waryCool > 0) return false;
  const o = nearestOfficer(world, w.pos);
  if (!o) return false;
  const first = isWitness(world, w);
  const helped = wasHelped(world, w);
  const rumor = !first && !helped && hearsay(world, w);
  if (first || rumor) {
    const bold = w.brain ? trait(w.brain, 'bold') : 0.5;
    const nervous = bold < 0.5;
    const from = (nervous ? KEEP_AWAY : STARE_FROM) * (first ? 1 : RUMOR_SCALE);
    if (o.d > from) return false;
    l.phase = 'wary';
    l.act = 'stare';
    l.nervous = nervous;
    if (!first) l.weak = true;
    // A rumor earns a glance or a few steps back, not a long look.
    l.t = first ? (nervous ? 8 + rng.next() * 5 : 4 + rng.next() * 4) : 2 + rng.next() * (nervous ? 3 : 2);
    l.waryCool = l.t + 25;
    return true;
  }
  if (helped && o.d <= GREET_FROM) {
    l.phase = 'wary';
    l.act = 'greet';
    l.nervous = false;
    l.weak = true;
    l.t = 1.5 + rng.next() * 1.5;
    l.waryCool = l.t + 45;
    return true;
  }
  return false;
}

/**
 * When a chat ends, two who got on well may set off together (if they are on the same walk and free):
 * the lower number leads, the other follows. `oi` is who they were talking to.
 */
function maybeFriends(world: World, w: Walker, wi: number, l: LifeState, oi: number): void {
  const o = world.walkers[oi];
  const ol = o?.life;
  if (!o || !ol || o.walk !== w.walk || o.down || o.react || o.waitT || w.waitT) return;
  if (l.pairCool || ol.pairCool || l.goal || ol.goal || l.mate !== undefined || ol.mate !== undefined) return;
  if (l.follow !== undefined || ol.follow !== undefined) return;
  const rng = createRng(l.rng);
  const ca = w.brain ? trait(w.brain, 'chatty') : 0.5;
  const cb = o.brain ? trait(o.brain, 'chatty') : 0.5;
  const yes = rng.next() < 0.25 + 0.4 * ((ca + cb) / 2);
  const left = PAIR_FOR[0] + rng.next() * (PAIR_FOR[1] - PAIR_FOR[0]);
  l.rng = rng.state();
  if (!yes) return;
  const leadIdx = Math.min(wi, oi);
  const lead = leadIdx === wi ? l : ol;
  const tag = leadIdx === wi ? ol : l;
  lead.mate = Math.max(wi, oi);
  lead.phase = 'walk';
  tag.phase = 'tag';
  tag.follow = leadIdx;
  tag.pairLeft = left;
  tag.t = 0;
  ol.chatCool = Math.max(ol.chatCool, 40);
  delete lead.act;
  delete tag.act;
  delete lead.chatWith;
  delete tag.chatWith;
}

/** Walkers give way: a step to their own side when someone is right in front of them. Staggered, every third tick. */
function sidestep(world: World, w: Walker, wi: number, skip?: number): void {
  if ((world.tick + wi) % 3 !== 0 || world.walkers.length > 80) return;
  const fx = Math.sin(w.yaw);
  const fz = Math.cos(w.yaw);
  // The side each walker steps toward is its own (right-hand) side, so two walkers meeting head on part.
  const rx = fz;
  const rz = -fx;
  let push = 0;
  const consider = (x: number, z: number, away: number): void => {
    const dx = x - w.pos.x;
    const dz = z - w.pos.z;
    if (Math.abs(dx) > ELBOW + 0.4 || Math.abs(dz) > ELBOW + 0.4) return;
    const d = Math.hypot(dx, dz);
    if (d >= ELBOW + 0.2) return;
    if (dx * fx + dz * fz < -0.2) return; // behind them
    const side = dx * rx + dz * rz;
    push += (side > 0.02 ? -1 : 1) * away * (1 - (d / (ELBOW + 0.2)) * 0.5);
  };
  for (const [oi, o] of world.walkers.entries()) {
    if (oi !== wi && oi !== skip && !o.down && !offStreet(o)) consider(o.pos.x, o.pos.z, 0.1);
  }
  for (const o of world.officers) if (o.alive && !o.away) consider(o.pos.x, o.pos.z, 0.14);
  if (!push) return;
  const k = Math.max(-0.16, Math.min(0.16, push));
  w.pos.x += rx * k;
  w.pos.z += rz * k;
  collide(w.pos, 0.3, levelGeometry(world.level).solids, world.level.bounds);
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
        const oi = l.chatWith!;
        endChat(l);
        maybeFriends(world, w, wi, l, oi);
        return (l.phase as LifePhase) === 'tag';
      }
      return true;
    }
    case 'wary': {
      const o = nearestOfficer(world, w.pos);
      const tgt: XZ | undefined = l.look ?? o?.pos;
      l.t -= DT;
      // Staring at the officer ends when they are far off; looking at a fight ends with the timer.
      if (!tgt || l.t <= 0 || (!l.look && o && o.d > STARE_FROM * 1.6)) {
        endWary(l);
        return false;
      }
      faceToward(w, tgt.x, tgt.z, 7);
      // A nervous witness who has you close gives ground, a few steps and no more.
      const d = Math.hypot(tgt.x - w.pos.x, tgt.z - w.pos.z);
      if (l.nervous && d < KEEP_AWAY * 0.7 * (l.weak ? RUMOR_SCALE : 1)) {
        const dx = w.pos.x - tgt.x;
        const dz = w.pos.z - tgt.z;
        const len = Math.hypot(dx, dz) || 1;
        w.pos.x += (dx / len) * 1.4 * DT;
        w.pos.z += (dz / len) * 1.4 * DT;
        const { solids } = levelGeometry(world.level);
        collide(w.pos, 0.3, solids, world.level.bounds);
        w.phase += DT * 5;
      }
      return true;
    }
    case 'report': {
      l.t -= DT;
      if (l.t <= 0) {
        l.phase = 'walk';
        l.t = 0;
        delete l.act;
        return false;
      }
      // Phone to the ear, an eye on the officer if they are near.
      const o = nearestOfficer(world, w.pos);
      if (o && o.d < 25) faceToward(w, o.pos.x, o.pos.z, 3);
      return true;
    }
    case 'tag':
      return tagStep(world, w, wi, l);
    case 'spur': {
      const p = placesOf(world.level).all[l.goal?.dest ?? -1];
      if (!p) return abandon(l);
      const left = stepTo(world, w, p.spot.x, p.spot.z, w.speed * 0.8, p.through);
      // Somebody parked in front of it: some other time.
      if (carInWay(world, w)) return abandon(l);
      if (left < 0.25) {
        l.phase = 'idle';
        const rng = createRng(l.rng);
        l.act = p.acts[Math.floor(rng.next() * p.acts.length)]!;
        l.t = p.dwell[0] + rng.next() * (p.dwell[1] - p.dwell[0]);
        l.rng = rng.state();
        delete l.leans;
        const { solids } = levelGeometry(world.level);
        if (l.act === 'smoke' && p.wall && l.home && clearLine(p.wall.at, l.home, solids)) l.wall = true;
        else delete l.wall;
      }
      return true;
    }
    case 'idle': {
      const p = placesOf(world.level).all[l.goal?.dest ?? -1];
      if (!p) return abandon(l);
      const lean = l.act === 'smoke' && l.wall ? p.wall : undefined;
      const spot = lean?.at ?? p.spot;
      const off = Math.hypot(spot.x - w.pos.x, spot.z - w.pos.z);
      // Pushed off the spot (a car, a scare): step back to it before carrying on with the wait.
      if (off > (lean ? 3 : 1.2)) {
        l.phase = 'spur';
        return true;
      }
      l.t -= DT;
      // Over to the wall first; a cigarette goes down better with something to lean on.
      if (lean && off > 0.06 && l.t > 0) {
        delete l.leans;
        stepTo(world, w, spot.x, spot.z, w.speed * 0.6);
        return true;
      }
      const look = lean?.look ?? p.look;
      faceToward(w, look.x, look.z, 5);
      if (lean && Math.abs(wrapAngle(Math.atan2(look.x - w.pos.x, look.z - w.pos.z) - w.yaw)) < 0.3)
        l.leans = true;
      if (l.t <= 0) {
        // Done: that need is met. Head back to the walk.
        const g = l.goal!;
        l.needs[g.need] = 0.05;
        l.visits++;
        l.last = g.dest;
        delete l.goal;
        delete l.act;
        delete l.wall;
        delete l.leans;
        l.phase = 'back';
        l.goalCool = 10 + (l.visits % 3) * 6;
      }
      return true;
    }
    case 'back': {
      const h = l.home;
      // (A car in the way: the walk goes round it.)
      if (!h || stepTo(world, w, h.x, h.z, w.speed * 0.8, true) < 0.3 || carInWay(world, w)) {
        l.phase = 'walk';
        delete l.home;
        return false;
      }
      return true;
    }
    default: {
      if (l.mate !== undefined) {
        const f = world.walkers[l.mate];
        if (!f || f.down || f.life?.follow !== wi || f.life.phase !== 'tag') {
          delete l.mate;
          delete l.waitUntil;
          delete l.waitAgain;
        } else if (!f.react && !w.react && !w.waitT && f.walk === w.walk) {
          const gap = Math.hypot(f.pos.x - w.pos.x, f.pos.z - w.pos.z);
          if (gap > 3 && gap < PAIR_SPLIT && world.t >= (l.waitAgain ?? 0)) {
            l.waitUntil = world.t + 1.15;
            l.waitAgain = world.t + 9;
          }
          if (gap > 1.7 && gap < PAIR_SPLIT && world.t < (l.waitUntil ?? 0)) {
            faceToward(w, f.pos.x, f.pos.z, 6);
            return true;
          }
          delete l.waitUntil;
        }
      }
      const g = l.goal;
      if (!g || w.waitT) {
        if (!w.waitT) sidestep(world, w, wi, l.mate);
        return false;
      }
      const places = placesOf(world.level);
      const c = (places.byWalk.get(w.walk) ?? []).find((x) => x.place === g.dest);
      if (!c) {
        delete l.goal;
        return false;
      }
      if (Math.hypot(c.anchor.x - w.pos.x, c.anchor.z - w.pos.z) <= ARRIVE) {
        // Somebody got there first: not into their lap.
        if (world.walkers.some((o) => o.life?.goal?.dest === g.dest && o.life.phase !== 'walk')) {
          delete l.goal;
          l.goalCool = 10;
          return false;
        }
        l.home = { x: c.anchor.x, z: c.anchor.z };
        l.phase = 'spur';
        return true;
      }
      sidestep(world, w, wi, l.mate);
      return false;
    }
  }
}

/** A follower: keep beside and a little behind the leader, wait when they stop, chat while waiting. */
function tagStep(world: World, w: Walker, wi: number, l: LifeState): boolean {
  const lead = l.follow === undefined ? undefined : world.walkers[l.follow];
  if (
    !lead ||
    lead.down ||
    lead.react ||
    lead.walk !== w.walk ||
    lead.life?.mate !== wi ||
    Math.hypot(lead.pos.x - w.pos.x, lead.pos.z - w.pos.z) > PAIR_SPLIT
  ) {
    leaveGroup(l);
    l.phase = 'walk';
    l.t = 0;
    delete l.act;
    return false;
  }
  const fx = Math.sin(lead.yaw);
  const fz = Math.cos(lead.yaw);
  const tx = lead.pos.x + fz * 0.9 - fx * 0.7;
  const tz = lead.pos.z - fx * 0.9 - fz * 0.7;
  const d = Math.hypot(tx - w.pos.x, tz - w.pos.z);
  const lp = lead.life?.phase;
  const leadMoving = lp === 'walk' && !lead.waitT;
  if (d > 0.3) {
    l.t = 0;
    delete l.act;
    stepTo(world, w, tx, tz, Math.min(lead.speed * 2.1, lead.speed * (0.9 + d * 0.5)) || 1.2);
    sidestep(world, w, wi, l.follow);
    return true;
  }
  if (leadMoving) {
    // Matching strides: same heading, same pace.
    w.yaw = wrapAngle(w.yaw + wrapAngle(lead.yaw - w.yaw) * Math.min(1, 6 * DT));
    w.pos.x += (tx - w.pos.x) * Math.min(1, 4 * DT);
    w.pos.z += (tz - w.pos.z) * Math.min(1, 4 * DT);
    w.phase += DT * 7;
    l.t = 0;
    delete l.act;
    return true;
  }
  // The leader has stopped: so do they, facing them, and after a moment they talk.
  l.t += DT;
  faceToward(w, lead.pos.x, lead.pos.z, 6);
  if (l.t > 1.5) l.act = 'chat';
  return true;
}

function abandon(l: LifeState): boolean {
  delete l.goal;
  delete l.act;
  l.phase = 'walk';
  return false;
}
