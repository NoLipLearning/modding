import {
  ARMS,
  BIG_GUNS,
  dist2d,
  GESTURES,
  MOVES,
  type Act,
  type Arms,
  type BeatName,
  type FaceName,
  type Body,
  type Gesture,
  type Move,
  type PersonAct,
  type Vec3,
} from '@ci/shared';
import { moveInfo, movePose } from './acting';
import { beatSecs, layGestures, type Doing, type FreeArms } from './beats';
import type { ExpressionCue } from './dialogue/expressions';
import { findPath } from './nav';
import { otherBody } from './others';
import { pointAt } from './points';
import { pose, POSE_KEYS, POSES, seatHips, type PoseKey } from './skeleton';
import type { Civilian, Driver, World } from './types';
import { mainSuspect } from './suspects';
import { windingUp } from './tells';
import { seedOf, surge, weave } from './unsteady';
import { walkStep } from './walk';

/**
 * What the call's stage has people doing (content: `stage` in an incident, and `act` in triggers and
 * conversations; names in docs/staging.md). It only fills the time when nothing stronger is going on:
 * a suspect who is standing or sitting in the car, a bystander who is idle. Orders that work, frights
 * and force take over at once and end it. It never touches the shared dice, so a call without a
 * stage plays exactly as before.
 */
export type StageBody = {
  body: Body;
  arms: Arms;
  /** Still at it. Cleared when something stronger ends it (what they wear stays on). */
  busy: boolean;
  /** What their body did until when, while it is on its way to what it does now. */
  was?: { body: Body; at: number };
  /** Seat height (m). */
  h?: number;
  /** Who or what they are turned to. */
  to?: string;
  once?: { do: Gesture; until: number; to?: string };
  walk?: {
    to: string;
    stop: number;
    path: Vec3[];
    pathAt: number;
    then?: string;
    wary?: boolean;
    pace?: number;
    limp?: boolean;
    stagger?: number;
    /** When they set off. */
    from?: number;
  };
  look?: { to: string; until: number };
  /** A whole-body move (acting.ts), since when, and the heading they had then. */
  move?: { name: Move; from: number; yaw: number; at?: Vec3 };
  /** The face the script asked for. */
  face?: ExpressionCue;
  /** That face came with a line and fades after it; `base` is the one the script had set before it. */
  passing?: { base?: ExpressionCue['name'] };
  /** Watching whoever is talking (dialogue/attention.ts), not something the stage has them look at. */
  attends?: true;
  /** And it is a noise they look for (`jolts.ts`). */
  bang?: true;
  /** Where that is, for the shoulders (`turnToTalk`); `says`: they are the one talking, and to whom. */
  hears?: { x: number; z: number; says?: true };
  /** Small gestures on the words being said, and since when (beats.ts). */
  beats?: Doing[];
  /** The gesture each hand is making right now (left, right), for the fingers. */
  fingers?: readonly [string | null, string | null];
  shy?: boolean;
  hidesBack?: boolean;
  /** How much they twitch (unsteady.ts), until told otherwise. */
  twitch?: number;
  hold?: string;
  wear?: readonly string[];
  /** Where the eyes go this tick instead of the officer (null: straight ahead). */
  gaze?: { x: number; z: number } | null;
};
/** The part of it a recorded frame carries. */
export type StageFrame = {
  hold?: string;
  wear?: readonly string[];
  gaze?: { x: number; z: number } | null;
  /** The gaze is only somebody listening, not one the scene asked for: they may glance away. */
  attends?: boolean;
  expression?: ExpressionCue;
  fingers?: readonly [string | null, string | null];
  /** Arms crossed, wrapped round themselves, signing something or a phone at the ear: drawn with a turn of the shoulder that a pose can't hold. */
  folded?: 'foldArms' | 'hugSelf' | 'signing' | 'call' | 'hugBag';
};
export type PieceState = { set: string; t: number };
/** Something put down or dropped: which, where, and which way it lies. */
export type Litter = { item: string; pos: Vec3; ry: number };

type Person = Driver | Civilian;
type XZ = { x: number; z: number };

const TURNED: Partial<Record<Gesture, number>> = { shove: 0.55, tryHandle: 1.2, pat: 1.6 };
const GESTURE_S = 1.5;
/**
 * How far out through the window a body is in `climbOut` and `tumbleOut`: [seconds into it, share of the way]
 * (moreMoves.ts has the pose that goes with each). The wall is a bit under halfway.
 */
const CLIMB = {
  climbOut: [[0.5, 0], [1.2, 0.5], [1.9, 1]],
  tumbleOut: [[0, 0], [0.3, 0.17], [0.65, 0.33], [0.95, 0.5], [1.2, 0.66], [1.42, 0.8], [1.65, 0.9], [2.35, 1]],
} as const; // prettier-ignore
/** Down in a heap until here (seconds into `tumbleOut`); then he looks for whoever is out there. */
const FALLEN = 1.95;
/** The share of the way out at `t`. */
function climbed(name: keyof typeof CLIMB, t: number): number {
  const keys = CLIMB[name];
  const i = keys.findIndex((k) => t < k[0]);
  if (i < 0) return 1;
  if (!i) return 0;
  const [a, b] = [keys[i - 1]!, keys[i]!];
  return a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]);
}
/** How long a look lasts unless told otherwise (seconds). */
const LOOK_S = 3;
/** They turn to the officer inside this distance (metres), as bystanders always have. */
const NOTICE_M = 9;
/** Within this angle (radians) of the middle of the officer's view, they feel looked at. */
const STARE = 0.24;

const DRINKS = ['glass', 'bottle', 'can', 'cup'];
/** Held low beside the leg, pointing down, or hanging from the hand. Anything else is held up in front, forearm level. */
const AT_SIDE = ['knife', 'flashlight', 'foodBag', 'laundryBag', 'jumpBag'];
const TWO_HANDED = ['controller', 'box', 'tray'];
/** A long gun across the body, one hand on the grip and one under the barrel. */
const LONG_GUNS: readonly string[] = BIG_GUNS;

/** Worn by someone locked to a thing that doesn't move. */
const TIE = 'bikeLock';
/** They can't walk, run or kneel until an act takes the lock off (`unwear`). */
export const tied = (p: Person): boolean => !!p.stage?.wear?.includes(TIE);

/** Everyone on the call, whoever's turn it is (extras swap places with the main suspect in theirs). */
export function personOf(world: World, who: string): Person | undefined {
  if (who === 'driver') return world.si ? world.extras[world.si - 1] : world.driver;
  const n = /^extra(\d+)$/.exec(who);
  if (n) return world.si === Number(n[1]) ? world.driver : world.extras[Number(n[1]) - 1];
  return world.civilians.find((c) => c.id === who);
}

/** Where a person, piece, prop or named point is now. */
export function placeOf(world: World, name: string): Vec3 | undefined {
  if (name === 'officer') return world.officer.pos;
  return (
    personOf(world, name)?.pos ??
    world.site?.adds?.props?.find((p) => p.id === name)?.pos ??
    pointAt(world, name)
  );
}

const bodyOf = (p: Person): StageBody => (p.stage ??= { body: 'stand', arms: 'free', busy: false });
/** What anybody at all acts with: a suspect, a bystander, a medic, somebody walking by. Undefined for the dead. */
const actorOf = (world: World, who: string): StageBody | undefined => {
  const p = personOf(world, who);
  return p ? (p.hp > 0 ? bodyOf(p) : undefined) : otherBody(world, who);
};
/** The same, only looking. */
const faceOf = (world: World, who: string): StageBody | undefined =>
  personOf(world, who)?.stage ?? world.acting?.[who];
const isArms = (d: string): d is Arms => (ARMS as readonly string[]).includes(d);
const isMove = (d: string): d is Move => (MOVES as readonly string[]).includes(d);
const isGesture = (d: string): d is Gesture => (GESTURES as readonly string[]).includes(d);

/** Sets everyone up as the call's stage has them when the officer arrives. */
export function startStage(world: World): void {
  const version = mainSuspect(world).story?.cast;
  (world.incident.stage?.pieces ?? []).forEach((p, i) => {
    if (p.version && p.version !== version) runAct(world, { piece: p.id ?? `piece${i}`, set: 'gone' });
  });
  for (const [who, base] of Object.entries(world.incident.stage?.people ?? {})) {
    const def = { ...base, ...(version ? base.versions?.[version] : undefined) };
    const p = personOf(world, who);
    // A bystander who isn't there this time, or a place this one doesn't apply to.
    if (!p || (def.sites && !def.sites.includes(world.site?.id ?? ''))) continue;
    const s = bodyOf(p);
    s.busy = !!(def.do || def.arms || def.to || def.shy || def.hidesBack);
    if (def.do) doIt(s, def.do);
    if (def.arms) s.arms = def.arms;
    if (def.h !== undefined) s.h = def.h;
    if (def.to) s.to = def.to;
    if (def.hold) s.hold = def.hold;
    if (def.wear) s.wear = [...def.wear];
    if (def.shy) s.shy = true;
    if (def.hidesBack) s.hidesBack = true;
    if (def.limp) p.sore = def.limp;
    const to = def.to ? placeOf(world, def.to) : undefined;
    if (to) p.yaw = Math.atan2(to.x - p.pos.x, to.z - p.pos.z);
    if (s.busy && !('knifeOut' in p && p.state !== 'standing')) {
      const at = bodyPose(world, p, s);
      p.pose = at.slice();
      p.blend = at.slice();
    }
  }
}

function doIt(s: StageBody, d: string): void {
  if (isArms(d)) s.arms = d;
  else {
    s.body = d as Body;
    s.arms = 'free';
  }
}

/** Changes what the body does, and remembers what it did, so they get there by way of something (`between`). */
function byWay(world: World, s: StageBody, change: () => void): void {
  const was = s.body;
  change();
  if (s.body !== was) s.was = { body: was, at: world.t };
}

/** Does one act. Someone who isn't on this run (a bystander who didn't turn up) just doesn't. */
export function runAct(world: World, act: Act): void {
  if ('piece' in act) {
    world.pieces = { ...world.pieces, [act.piece]: { set: act.set, t: world.t } };
    return;
  }
  const p = personOf(world, act.who);
  if (!p) return;
  const s = bodyOf(p);
  if (act.put) putDown(world, p, act.to);
  if (act.hold !== undefined) {
    if (act.hold) s.hold = act.hold;
    else delete s.hold;
  }
  if (act.wear && !s.wear?.includes(act.wear)) s.wear = [...(s.wear ?? []), act.wear];
  if (act.unwear) s.wear = (s.wear ?? []).filter((w) => w !== act.unwear);
  if (act.arms) s.arms = act.arms;
  if (act.twitch) s.twitch = act.twitch;
  else if (act.twitch === 0) delete s.twitch;
  if (act.face !== undefined) pullFace(world, s, act.face);
  if (act.do || act.arms) move(world, p, s, act);
}

/** How long a held face takes to play out before it settles, and how long it then stays (seconds). */
const FACE_S = 3;
const FACE_STAYS = 100_000;

/** Eases from the face they have into the next one. The old cue stays as it was: recorded frames share it. */
function pullFace(world: World, s: StageBody, name: ExpressionCue['name'] | null): void {
  const t = world.t;
  const old = s.face;
  delete s.passing;
  if (!name) {
    if (old) s.face = { ...old, release: t + 0.6 };
    return;
  }
  if (old?.name === name && (old.release ?? 0) > t + 1) return;
  const { previous: _, ...last } = old ?? { previous: undefined };
  s.face = {
    name,
    from: t,
    until: t + FACE_S,
    release: t + FACE_STAYS,
    held: true,
    ...(old && (old.release ?? 0) > t ? { previous: last as ExpressionCue } : {}),
  };
}

/**
 * A face that goes with a line: it stays until `until` and then melts back into the mood underneath, or
 * into the face the script had set. The same face again only stays longer.
 */
export function faceUntil(world: World, who: string, name: ExpressionCue['name'], until: number): void {
  const s = actorOf(world, who);
  if (!s) return;
  // A second thought in the same instant: the first was never seen, so don't ease out of it.
  if (s.passing && s.face?.from === world.t && s.face.name !== name) {
    if (s.face.previous) s.face = { ...s.face.previous };
    // The one before may have been passing too: only the script's own face is left behind (Dec 25).
    else {
      delete s.face;
      delete s.passing;
    }
  }
  const old = s.face;
  const base = s.passing ? s.passing.base : old && (old.release ?? 0) > world.t ? old.name : undefined;
  if (old?.name === name && (old.release ?? 0) > world.t + FADE) {
    if (s.passing) s.face = { ...old, release: Math.max(old.release ?? 0, until + FADE) };
    return;
  }
  pullFace(world, s, name);
  s.face = { ...s.face!, until: Math.max(until, world.t + 0.6), release: until + FADE };
  s.passing = base ? { base } : {};
}
/** How long a face takes to leave (the client's fade, expression.ts). */
const FADE = 0.85;

/** They only just pulled a face: another on top would be a flicker. */
export const faceFresh = (world: World, who: string): boolean => {
  const from = faceOf(world, who)?.face?.from ?? -1;
  return from < world.t && world.t - from < 0.35;
};

/** The line's own face is still on them. */
export const facePassing = (world: World, who: string): ExpressionCue | undefined => {
  const s = faceOf(world, who);
  return s?.passing && s.face && (s.face.release ?? 0) > world.t ? s.face : undefined;
};

/** Once a tick: back to the face the script had set, when a line's own has had its time. */
export function settleFaces(world: World): void {
  const people = [world.driver, ...world.extras, ...world.civilians].map((p) => p.stage);
  for (const s of [...people, ...Object.values(world.acting ?? {})]) {
    if (!s?.passing || !s.face || world.t < (s.face.release ?? 0) - FADE) continue;
    if (s.passing.base) pullFace(world, s, s.passing.base);
    else if (world.t >= (s.face.release ?? 0)) {
      delete s.face;
      delete s.passing;
    }
  }
}

/** Someone does a small thing, or changes face, on a word. */
export function actBeat(
  world: World,
  who: string,
  b: { do?: BeatName; face?: FaceName | null; hand?: 'left' | 'right'; hold?: number },
): void {
  const p = personOf(world, who);
  const s = p ? bodyOf(p) : otherBody(world, who);
  if (!s) return;
  if (b.face !== undefined) pullFace(world, s, b.face);
  if (b.do)
    s.beats = [
      ...(s.beats ?? []),
      { do: b.do, from: world.t, ...(b.hand ? { hand: b.hand } : {}), ...(b.hold ? { hold: b.hold } : {}) },
    ];
}

/** Moves where somebody has hold of them, or both arms are busy. */
const GRIPPED: readonly Move[] = [
  'pulledOut',
  'wristHeld',
  'pullFree',
  'zapped',
  'rollOver',
  'lifted',
  'lift',
  'sitDown',
  'getUp',
  'fallBack',
  'cuffedKneel',
  'cuffedSulk',
];
/** Moves held up on the right arm. */
const PROPPED: readonly Move[] = ['elbow', 'kick'];

function freeArms(s: StageBody, pose: readonly number[]): FreeArms {
  // Both upper arms behind the body: cuffed, or hands behind the back.
  if (pose[ix('shLx')]! > 0.42 && pose[ix('shRx')]! > 0.42) return 'none';
  // Hands up, or behind the head: they stay there, whatever is being said.
  if (pose[ix('elL')]! < -1.45 && pose[ix('elR')]! < -1.45 && pose[ix('shLz')]! > 0.8) return 'none';
  if (s.move && GRIPPED.includes(s.move.name)) return 'none';
  if (s.move && PROPPED.includes(s.move.name)) return 'left';
  return s.hold ? 'left' : 'both';
}

/** The gestures going on now, laid over the pose about to be drawn. */
export function layBeats(world: World, p: Person, out: number[]): void {
  const s = p.stage;
  if (s) delete s.fingers;
  if (!s?.beats) return;
  const suspect = 'temper' in p ? (p as Driver) : null;
  // Someone about to draw, swing or bolt has to be seen doing it: the talking hands stop at once.
  if (suspect && windingUp(suspect)) {
    delete s.beats;
    return;
  }
  s.beats = s.beats.filter((b) => world.t < b.from + beatSecs(b.do, b.hold));
  if (!s.beats.length) {
    delete s.beats;
    return;
  }
  // Hands told to go up keep going up, whatever is being said.
  const told = suspect && ['hands_up', 'kneeling'].includes(suspect.state);
  const arms = told || ('phoneOut' in p && p.phoneOut) ? 'none' : freeArms(s, out);
  const fingers = layGestures(out, s.beats, world.t, {
    arms,
    seed: phase(p),
    temper: suspect?.temper.kind,
  });
  if (fingers) s.fingers = fingers;
}

function move(world: World, p: Person, s: StageBody, act: PersonAct): void {
  const d = act.do;
  // Nobody walks off while still sitting in the car, or lying hurt on the floor.
  if (d === 'walk' && 'state' in p && (p.state === 'in_car' || p.state === 'down')) return;
  // Hands told to go up are up: nobody points at anybody with them, and it would never have ended.
  if (d && isGesture(d) && 'temper' in p && ['hands_up', 'kneeling'].includes(p.state)) return;
  s.busy = true;
  if (act.h !== undefined) s.h = act.h;
  if (!d) return;
  // Anything but a glance ends the move they were in the middle of.
  if (d !== 'look') delete s.move;
  if (isMove(d)) {
    s.move = {
      name: d,
      from: world.t,
      yaw: p.yaw,
      ...(d === 'climbOut' || d === 'tumbleOut' ? { at: { ...p.pos } } : {}),
    };
    s.body = 'stand';
    s.arms = 'free';
    for (const k of ['walk', 'once'] as const) delete s[k];
    if (act.to) s.to = act.to;
    else delete s.to;
  } else if (d === 'look') s.look = { to: act.to!, until: world.t + (act.secs ?? LOOK_S) };
  else if (d === 'walk') {
    byWay(world, s, () => (s.body = 'stand'));
    delete s.once;
    delete s.to;
    s.walk = {
      to: act.to!,
      stop: act.stop ?? 0.3,
      path: [],
      pathAt: 0,
      ...(act.then ? { then: act.then } : {}),
      ...(act.wary ? { wary: true } : {}),
      ...(act.pace ? { pace: act.pace } : {}),
      ...(act.limp ? { limp: true } : {}),
      ...(act.stagger ? { stagger: act.stagger, from: s.walk?.from ?? world.t } : {}),
    };
  } else if (isGesture(d))
    s.once = {
      do: d,
      until: world.t + (act.secs ?? TURNED[d] ?? GESTURE_S),
      ...(act.to ? { to: act.to } : {}),
    };
  else {
    byWay(world, s, () => doIt(s, d));
    delete s.walk;
    if (act.arms) s.arms = act.arms;
    if (act.to) s.to = act.to;
  }
}

/** Puts what they hold on the ground in front of them, or on the spot named. */
function putDown(world: World, p: Person, to?: string): void {
  const item = p.stage?.hold;
  if (!item) return;
  delete p.stage!.hold;
  const at = to ? placeOf(world, to) : undefined;
  const pos = at
    ? { ...at }
    : { x: p.pos.x + Math.sin(p.yaw) * 0.45, y: 0.01, z: p.pos.z + Math.cos(p.yaw) * 0.45 };
  world.litter = [...(world.litter ?? []), { item, pos, ry: p.yaw + 0.6 }];
}

/** Something stronger took over: they stop what they were doing and, with `drop`, let go of what they held. */
export function endDoing(world: World, p: Person, drop: boolean): void {
  const s = p.stage;
  if (!s) return;
  s.busy = false;
  s.body = 'stand';
  s.arms = 'free';
  for (const k of ['once', 'walk', 'look', 'move', 'to', 'shy', 'hidesBack', 'gaze', 'beats', 'was'] as const)
    delete s[k];
  if (drop) putDown(world, p);
}

/** Bodies that don't turn on the spot to face whoever walks up. */
export const SETTLED: readonly Body[] = [
  'sit',
  'sitFloor',
  'lie',
  'crouch',
  'squat',
  'kneelOne',
  'sitCross',
  'slouch',
  'sitForward',
  'leanOver',
];
const angleTo = (from: XZ, to: XZ) => Math.atan2(to.x - from.x, to.z - from.z);
const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Is the officer looking straight at them? */
function staredAt(world: World, p: Person): boolean {
  const o = world.officer;
  if (!o.alive || dist2d(o.pos, p.pos) > 14) return false;
  // The officer's yaw 0 looks along -z.
  return Math.abs(turn(angleTo(o.pos, p.pos) - (o.yaw + Math.PI))) < STARE;
}

/**
 * One tick of what they are doing: the pose and heading to ease into, or null when the stage has
 * nothing for them and they should behave as anyone would.
 */
export function stageTick(
  world: World,
  p: Person,
  speed: number,
  radius: number,
): { pose: number[]; yaw: number } | null {
  const s = p.stage;
  if (!s?.busy) return null;
  if (s.move) return actedPose(world, p);
  delete s.gaze;
  if (s.once && world.t >= s.once.until) delete s.once;
  if (s.look && world.t >= s.look.until) delete s.look;
  const officer = world.officer.pos;
  const near = dist2d(officer, p.pos) < NOTICE_M && world.officer.alive;
  let yaw = p.yaw;
  const facing = placeOf(world, s.once?.to ?? s.to ?? '');
  const settled = SETTLED.includes(s.body);
  if (facing) yaw = angleTo(p.pos, facing);
  else if (!settled && near) yaw = angleTo(p.pos, officer);
  if (s.hidesBack && world.officer.alive && dist2d(officer, p.pos) < 16) yaw = angleTo(p.pos, officer);
  const frozen = !!s.walk?.wary && staredAt(world, p);
  if (s.walk && !frozen) yaw = walking(world, p, s, s.walk.pace ?? speed, radius) ?? yaw;
  if (s.shy && near && staredAt(world, p)) {
    // Suddenly very interested in something over there.
    const a = angleTo(p.pos, officer) + 1.5;
    s.gaze = { x: p.pos.x + Math.sin(a) * 3, z: p.pos.z + Math.cos(a) * 3 };
    if (!settled && !s.to && !s.walk) yaw = p.yaw + turn(a - p.yaw) * 0.6;
  }
  if (s.look) {
    const at = placeOf(world, s.look.to);
    if (at) {
      s.gaze = { x: at.x, z: at.z };
      // Farther round than a neck goes: the shoulders come too.
      const off = turn(angleTo(p.pos, at) - yaw);
      if (!settled && !s.walk && Math.abs(off) > 1) yaw += off - Math.sign(off) * 0.8;
    }
  }
  return { pose: bodyPose(world, p, s), yaw };
}

/** Farther round than a neck goes (radians): from here the shoulders come too. */
const HEAD_ROUND = 1;
/** The heading of somebody on their feet with nothing else to face: round far enough to see who is talking. */
export function turnToTalk(p: Person, yaw: number): number {
  const s = p.stage;
  // What the scene has them turned to can wait while they say something to somebody.
  const fixed = s?.once?.to ?? (s?.hears?.says ? undefined : s?.to);
  if (
    !s?.hears ||
    (fixed && fixed !== 'officer') ||
    s.walk ||
    s.move ||
    s.hidesBack ||
    SETTLED.includes(s.body)
  )
    return yaw;
  const off = turn(angleTo(p.pos, s.hears) - yaw);
  return Math.abs(off) > HEAD_ROUND ? yaw + off - Math.sign(off) * (HEAD_ROUND - 0.2) : yaw;
}

/** How far the head turns, and how high it tips to look someone standing in the eye, from the ground. */
const NECK = 1.05;
/** Heading out of the driver's door (a car's left side; its nose is +z). */
const DOOR_YAW = Math.PI / 2;

/**
 * Someone in the middle of a whole-body move (acting.ts): the pose, heading and how fast to ease into
 * it, or null. Works seated, standing, on the ground and in cuffs.
 */
export function actedPose(
  world: World,
  p: Person,
  /** Which way the car they sit in points. */
  car = 0,
): { pose: number[]; yaw: number; rate: number } | null {
  const s = p.stage;
  if (!s?.busy || !s.move) return null;
  const { name, from, yaw: was } = s.move;
  const { turn: way, eyes, rate } = moveInfo(name);
  const t = world.t - from;
  const pose = movePose(name, t);
  if (s.look && world.t >= s.look.until) delete s.look;
  const looked = s.look ? placeOf(world, s.look.to) : undefined;
  const officer = world.officer.pos;
  const facing = s.to ? placeOf(world, s.to) : undefined;
  if (s.move.at && facing) {
    // Out through the opening to the spot outside, whatever the wall says.
    const e = climbed(name === 'tumbleOut' ? name : 'climbOut', t);
    p.pos = {
      x: s.move.at.x + (facing.x - s.move.at.x) * e,
      y: p.pos.y,
      z: s.move.at.z + (facing.z - s.move.at.z) * e,
    };
  }
  const seated = pose[ix('hipsY')]! > 0.6 && pose[ix('hipLx')]! < -1.2 && pose[ix('hipRx')]! < -1.2;
  const toOfficer = angleTo(p.pos, officer);
  let yaw = p.yaw;
  if (s.move.at && facing) {
    // Straight out, whatever is out there; on the ground outside he comes round to face it.
    const out = angleTo(s.move.at, facing);
    const k = name === 'tumbleOut' ? Math.min(1, Math.max(0, (t - FALLEN) / 1.1)) : 0;
    yaw = out + (eyes === 'officer' ? turn(toOfficer - out) * k * k * (3 - 2 * k) : 0);
  } else if (facing) yaw = angleTo(p.pos, facing);
  // In a seat the hips stay put: only as far round as a person can twist.
  else if (seated)
    yaw = eyes === 'officer' ? car + Math.max(-0.7, Math.min(0.7, turn(toOfficer - car))) : car;
  else if (way === 'out') yaw = car + DOOR_YAW;
  else if (way === 'officer') yaw = toOfficer;
  else if (way === 'away') yaw = was + Math.PI * 0.85 * Math.min(1, Math.max(0, (t - 0.3) / 1.2));
  // Half a turn by way of hands and knees, however far round it really is.
  else if (way === 'round') yaw = was + turn(toOfficer - was) * Math.min(1, Math.max(0, (t - 0.5) / 0.9));
  const at = looked ?? (eyes === 'officer' && world.officer.alive ? officer : undefined);
  if (pose[ix('hipsY')]! > 0.45) {
    // Upright: the client turns the head to `gaze` (nothing: the officer; null: straight ahead).
    if (looked) s.gaze = { x: looked.x, z: looked.z };
    else if (at) delete s.gaze;
    else s.gaze = null;
  } else if (at) {
    // Low on the ground the neck does it here, and looks up at whoever is standing over them.
    const off = Math.max(-NECK, Math.min(NECK, turn(angleTo(p.pos, at) - yaw)));
    pose[ix('headY')]! += off * 0.8;
    pose[ix('headX')]! -= 0.22 / Math.max(1, dist2d(p.pos, at) * 0.7);
  }
  return { pose, yaw, rate };
}

/** How long they have been on this walk (seconds). */
export const walkedFor = (world: World, p: Person): number =>
  p.stage?.walk?.from === undefined ? 9 : world.t - p.stage.walk.from;

/** A step of a walk; the heading, or undefined once they are there. */
function walking(world: World, p: Person, s: StageBody, speed: number, radius: number): number | undefined {
  const w = s.walk!;
  const to = placeOf(world, w.to);
  if (!to || dist2d(p.pos, to) <= w.stop) {
    delete s.walk;
    if (w.then) byWay(world, s, () => doIt(s, w.then!));
    if (to && w.stop > 0.35) s.to = w.to;
    return undefined;
  }
  if (world.t >= w.pathAt || !w.path.length) {
    const path = findPath(world.level, p.pos, to);
    if (!path?.length) {
      // No way there: they stay where they are.
      delete s.walk;
      return undefined;
    }
    w.path = path;
    w.pathAt = world.t + 0.5;
  }
  p.pos = { ...p.pos };
  const next = w.path[0]!;
  const far = dist2d(p.pos, next);
  if (w.stagger && far > 0.8) {
    // Not in a straight line, and not at one speed.
    const seed = seedOf('id' in p ? p.id : 'driver');
    const off = weave(seed, world.t, w.stagger);
    const [dx, dz] = [next.x - p.pos.x, next.z - p.pos.z];
    const [c, sn] = [Math.cos(off), Math.sin(off)];
    const aside = [{ x: p.pos.x + dx * c + dz * sn, y: 0, z: p.pos.z - dx * sn + dz * c }];
    // Their arms are out: a little further from the walls.
    walkStep(world, p.pos, aside, speed * surge(seed, world.t, w.stagger), radius + 0.15 * w.stagger);
    return Math.atan2(dx, dz) + off * 0.5;
  }
  return walkStep(world, p.pos, w.path, speed, radius).yaw;
}

const ix = (k: PoseKey) => POSE_KEYS.indexOf(k);
const ARM_KEYS = (['shLx', 'shLz', 'elL', 'shRx', 'shRz', 'elR'] as const).map(ix);
type ArmAngles = readonly [number, number, number, number, number, number];
const HANG: ArmAngles = [0.05, 0.1, -0.15, 0.05, -0.1, -0.15];

/** Arms, as [shLx, shLz, elL, shRx, shRz, elR]. */
const ARM_POSES: Record<Exclude<Arms, 'free' | 'drink'>, ArmAngles> = {
  foldArms: [-0.85, -0.95, -0.55, -1.0, 0.95, -0.55],
  hipHands: [0.3, 0.85, -1.75, 0.3, -0.85, -1.75],
  call: [0.05, 0.1, -0.2, -1.15, -0.62, -2.35],
  holdNose: [0.05, 0.1, -0.3, -1.2, 0.75, -1.35],
  holdArm: [-0.3, -0.1, -0.7, -0.7, 1.05, -0.3],
  handsBack: [0.85, -0.46, -0.3, 0.85, 0.46, -0.3],
  carry: [-0.76, -0.33, -1.04, -0.76, 0.33, -1.04],
  hover: [0.05, 0.15, -0.35, -0.12, 0.28, -0.95],
  photo: [-1.15, -0.42, -0.55, -1.15, 0.42, -0.55],
  clasped: [-0.78, -0.64, -0.82, -0.78, 0.64, -0.82],
  oneHip: [0.3, 0.85, -1.75, 0.02, -0.12, -0.25],
  hugSelf: [-0.7, -0.9, -1.25, -0.85, 0.9, -1.25],
  thinking: [-0.6, -0.95, -0.8, -1.1, 0.35, -2.05],
  onHead: [-1.7, 0.95, -2.3, -1.7, -0.95, -2.3],
  coverFace: [-1.8, -0.4, -0.2, -1.8, 0.4, -0.2],
  coverEars: [-1.25, 0.6, -2.35, -1.25, -0.6, -2.35],
  holdBelly: [-0.3, -0.6, -1.05, -0.3, 0.6, -1.05],
  rubNeck: [0.05, 0.1, -0.2, -1.5, -0.85, -2.45],
  shadeEyes: [0.05, 0.1, -0.2, -1.75, 0.05, -1.65],
  thumbsBelt: [0.1, 0.5, -1.05, 0.1, -0.5, -1.05],
  wring: [-0.5, -0.5, -1.0, -0.5, 0.5, -1.0],
  signing: [-0.6, -0.55, -0.95, -0.3, 0.42, -1.05],
  oneUp: [-1, 1.2, -1.6, -0.12, 0.28, -0.95],
  bothUp: [-0.85, 0.28, -1.55, -0.85, -0.28, -1.55],
};
const LOW_READY: ArmAngles = [-0.95, 0.05, -0.8, -0.42, 0.95, -0.75];
const LOWERED: ArmAngles = [0.05, 0.1, -0.15, -0.35, 0.05, -1.2];
const SIP: ArmAngles = [0.05, 0.1, -0.15, -1.1, 0.95, -0.7];
const GESTURE_ARMS: Record<Gesture, ArmAngles> = {
  point: [0.05, 0.1, -0.15, -1.45, 0, -0.08],
  shove: [-1.45, 0.05, -0.15, -1.45, -0.05, -0.15],
  pat: [0.05, 0.1, -0.15, -1.2, 0, -0.35],
  wave: [0.05, 0.1, -0.15, -1.9, -0.75, -1.2],
  keys: [0.05, 0.1, -0.15, -1.0, -0.1, -0.5],
  tryHandle: [0.05, 0.1, -0.15, -0.85, 0, -0.35],
  knock: [0.05, 0.1, -0.15, -1.25, -0.05, -1.0],
  salute: [0.05, 0.05, -0.1, -1.5, -0.75, -2.15],
  offer: [0.05, 0.1, -0.15, -1.05, 0.05, -0.4],
  fanFace: [0.05, 0.1, -0.15, -1.2, -0.1, -1.85],
  dustOff: [-0.45, -0.3, -0.75, -0.45, 0.3, -0.75],
  throwHands: [-1.9, 0.75, -0.7, -1.9, -0.75, -0.7],
};

export const BODY_POSES: Record<Exclude<Body, 'stand' | 'sit' | 'slouch' | 'sitForward'>, number[]> = {
  sitFloor: pose({
    hipsY: 0.14,
    hipsRX: -0.12,
    spineX: 0.1,
    hipLx: -1.15,
    kneeL: 0.25,
    hipRx: -1.19,
    kneeR: 0.12,
    shLx: 0.35,
    shLz: 0.35,
    shRx: -0.45,
    elR: -0.5,
  }),
  crouch: pose({
    hipsY: 0.5,
    hipsRX: 0.35,
    spineX: 0.45,
    headX: 0.1,
    hipLx: -1.75,
    kneeL: 1.95,
    hipRx: -1.0,
    kneeR: 1.9,
    shLx: -0.7,
    elL: -1.1,
    shRx: -0.75,
    elR: -0.15,
  }),
  lie: POSES.down,
  lean: pose({
    hipsRX: -0.1,
    spineX: -0.04,
    hipLx: -0.1,
    hipRx: -0.25,
    kneeR: 0.3,
    shLx: -0.85,
    shLz: -0.95,
    elL: -0.55,
    shRx: -1.0,
    shRz: 0.95,
    elR: -0.55,
  }),
  squat: pose({
    hipsY: 0.4,
    hipsRX: 0.3,
    spineX: 0.35,
    headX: -0.35,
    hipLx: -2.0,
    kneeL: 2.15,
    hipRx: -1.95,
    kneeR: 2.1,
    shLx: -1.0,
    shLz: 0.05,
    elL: -0.4,
    shRx: -1.0,
    shRz: -0.05,
    elR: -0.4,
  }),
  kneelOne: pose({
    hipsY: 0.6,
    spineX: 0.12,
    hipLx: -1.5,
    kneeL: 1.45,
    kneeR: 1.6,
    shLx: -0.9,
    shLz: 0.05,
    elL: -0.55,
    shRz: -0.12,
    elR: -0.2,
  }),
  sitCross: pose({
    hipsY: 0.18,
    hipsRX: -0.08,
    spineX: 0.16,
    hipLx: -1.6,
    kneeL: 2.6,
    hipRx: -1.45,
    kneeR: 2.75,
    shLx: -0.6,
    shLz: 0.1,
    elL: -0.6,
    shRx: -0.6,
    shRz: -0.1,
    elR: -0.6,
  }),
  leanOver: pose({
    hipsRX: 0.3,
    spineX: 0.35,
    headX: -0.45,
    hipLx: -0.35,
    kneeL: 0.05,
    hipRx: -0.55,
    kneeR: 0.45,
    shLx: -1.0,
    shLz: -0.3,
    elL: -1.0,
    shRx: -1.0,
    shRz: 0.3,
    elR: -1.0,
  }),
};
/** On a seat `h` high: how each way of sitting differs from sitting up. */
const SEATED: Record<'sit' | 'slouch' | 'sitForward', Partial<Record<PoseKey, number>>> = {
  sit: { hipLx: -1.15, kneeL: 1.0, hipRx: -1.1, kneeR: 0.9 },
  slouch: {
    hipsRX: -0.35,
    spineX: 0.22,
    headX: 0.05,
    hipLx: -0.85,
    kneeL: 0.55,
    hipRx: -0.75,
    kneeR: 0.35,
    shLz: 0.25,
    shRz: -0.25,
    elL: -0.4,
    elR: -0.4,
  },
  sitForward: {
    hipsRX: 0.2,
    spineX: 0.4,
    headX: -0.3,
    hipLx: -1.4,
    kneeL: 1.2,
    hipRx: -1.35,
    kneeR: 1.1,
    shLx: -0.95,
    shLz: -0.2,
    elL: -0.7,
    shRx: -0.95,
    shRz: 0.2,
    elR: -0.7,
  },
};

const setArms = (out: number[], a: ArmAngles): void => ARM_KEYS.forEach((k, i) => (out[k] = a[i]!));

/** A person's own offset in time, so two people with a drink don't lift it together. */
const phase = (p: Person) => ('id' in p ? [...p.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 7 : 0);

/** The grocery bag, held to the chest in one arm: how they carry it standing or sitting. On a walk it hangs by its handles. */
export const hugsBag = (s: StageBody): boolean =>
  s.hold === 'foodBag' && s.arms === 'free' && s.busy && !s.walk && !s.once && !s.move;
const HUG_BAG: ArmAngles = [0.05, 0.15, -0.35, -0.55, 0.35, -1.35];

function bodyPose(world: World, p: Person, s: StageBody): number[] {
  if (s.move) return movePose(s.move.name, world.t - s.move.from);
  const out =
    s.body === 'stand'
      ? POSES.idle.slice()
      : s.body === 'sit' || s.body === 'slouch' || s.body === 'sitForward'
        ? pose({ hipsY: seatHips(s.h ?? 0.45), ...SEATED[s.body] })
        : BODY_POSES[s.body].slice();
  if (s.walk && !s.hold) setArms(out, HANG);
  const arms =
    s.arms !== 'free' || !s.hold
      ? s.arms
      : DRINKS.includes(s.hold)
        ? 'drink'
        : TWO_HANDED.includes(s.hold)
          ? 'carry'
          : 'free';
  if (arms === 'free' && s.hold && LONG_GUNS.includes(s.hold)) setArms(out, LOW_READY);
  else if (arms === 'drink') {
    // A sip every seven seconds, the glass held low in between.
    const sip = !s.walk && (world.t + phase(p)) % 7 < 1.3;
    setArms(out, sip ? SIP : LOWERED);
    if (sip) out[ix('headX')]! -= 0.2;
  } else if (arms !== 'free') setArms(out, ARM_POSES[arms]);
  else if (hugsBag(s)) setArms(out, HUG_BAG);
  else if (s.hold && !AT_SIDE.includes(s.hold)) setArms(out, LOWERED);
  if (arms === 'holdNose') out[ix('headX')]! += 0.18;
  heldAlive(out, arms, world.t + phase(p));
  if (s.once) {
    setArms(out, GESTURE_ARMS[s.once.do]);
    const wag = Math.sin(world.t * 9);
    if (s.once.do === 'wave') out[ix('elR')]! += wag * 0.35;
    if (s.once.do === 'pat') out[ix('shRx')]! += wag * 0.14;
    if (s.once.do === 'tryHandle') out[ix('elR')]! += wag * 0.18;
    if (s.once.do === 'shove') out[ix('spineX')]! += 0.22;
    if (s.once.do === 'knock') out[ix('elR')]! += Math.abs(Math.sin(world.t * 11)) * 0.4;
    if (s.once.do === 'fanFace') out[ix('elR')]! += Math.sin(world.t * 16) * 0.2;
    if (s.once.do === 'dustOff') {
      out[ix('shLx')]! += wag * 0.25;
      out[ix('shRx')]! -= wag * 0.25;
      out[ix('headX')]! += 0.35;
    }
    if (s.once.do === 'throwHands') out[ix('headX')]! -= 0.25;
    if (s.once.do === 'salute') out[ix('spineX')]! -= 0.06;
    if (s.once.do === 'offer') out[ix('spineX')]! += 0.12;
  }
  between(world, s, out);
  return out;
}

const LOW: readonly Body[] = ['sit', 'sitFloor', 'crouch', 'squat', 'kneelOne', 'sitCross', 'slouch', 'sitForward', 'lie']; // prettier-ignore
/** How long somebody is on the way from one way of standing or sitting to another (s). */
const BETWEEN_S = 0.75;
/** What the body does on the way, added to where it is going, and where free arms go meanwhile. */
type Between = { add: Partial<Record<PoseKey, number>>; arms: ArmAngles };
const BETWEEN: Record<'up' | 'down' | 'on' | 'off', Between> = {
  // Over their own feet and a push off the knees.
  up: { add: { hipsRX: 0.22, spineX: 0.5, headX: -0.35 }, arms: [-0.75, 0.12, -0.35, -0.75, -0.12, -0.35] },
  // Bent forward, a hand out behind for what they are about to land on.
  down: { add: { hipsRX: 0.18, spineX: 0.42, headX: 0.2 }, arms: [0.75, 0.3, -0.2, -0.6, -0.1, -0.45] },
  // A look round and a hand back for the wall, and then their weight on it.
  on: { add: { spineX: 0.1, headX: 0.12, headY: -0.6, spineY: -0.3, kneeL: 0.2, hipLx: -0.1 }, arms: [0.1, 0.2, -0.3, 0.85, -0.3, -0.25] }, // prettier-ignore
  // A shove off it with the shoulders and both hands.
  off: { add: { hipsRX: 0.12, spineX: 0.3, headX: -0.1, kneeL: 0.15, kneeR: 0.15 }, arms: [0.6, 0.25, -0.6, 0.6, -0.25, -0.6] }, // prettier-ignore
};
/** On the way: nobody goes from standing to sitting like a lift. `since` is how long they have been at it (s). */
export function onTheWay(was: Body, now: Body, since: number, out: number[], arms: boolean): void {
  const u = since / BETWEEN_S;
  const [from, to] = [LOW.includes(was), LOW.includes(now)];
  if (u >= 1 || u < 0 || was === now || (from && to) || was === 'lie' || now === 'lie') return;
  const b = BETWEEN[from ? 'up' : to ? 'down' : now === 'lean' ? 'on' : 'off'];
  const k = Math.max(0, Math.sin(Math.PI * Math.min(1, u * 1.15))) ** 0.8;
  for (const [key, v] of Object.entries(b.add)) out[ix(key as PoseKey)]! += v * k;
  if (arms) ARM_KEYS.forEach((i, c) => (out[i]! += (b.arms[c]! - out[i]!) * k));
}
function between(world: World, s: StageBody, out: number[]): void {
  if (!s.was) return;
  onTheWay(s.was.body, s.body, world.t - s.was.at, out, s.arms === 'free' && !s.hold && !s.once);
  if (world.t - s.was.at >= BETWEEN_S) delete s.was;
}

/** Arms that hold a pose for minutes are never dead still: the small motion of each. */
function heldAlive(out: number[], arms: Arms, t: number): void {
  const more = (k: PoseKey, v: number) => (out[ix(k)]! += v);
  /** Comes and goes: about a third of the time. */
  const now = Math.max(0, Math.sin(t * 0.9)) ** 2;
  if (arms === 'rubNeck') {
    more('elR', 0.12 * now * Math.sin(t * 7));
    more('headX', 0.16);
  } else if (arms === 'signing') {
    // The left hand works along the line; the head is down over it.
    more('shLz', 0.05 * Math.sin(t * 2.4));
    more('elL', 0.07 * Math.sin(t * 13));
    more('headX', 0.26);
  } else if (arms === 'wring') {
    more('elL', 0.14 * Math.sin(t * 5.3));
    more('elR', 0.14 * Math.sin(t * 5.3 + 2));
  } else if (arms === 'thinking') {
    more('elR', 0.07 * now * Math.sin(t * 6));
    more('headX', 0.1);
  } else if (arms === 'foldArms' || arms === 'hugSelf') {
    // A breath lifts them, and a hand shifts its grip.
    more('elR', 0.04 * Math.sin(t * 1.7) + 0.05 * now * Math.sin(t * 5));
    more('spineX', arms === 'hugSelf' ? 0.1 : -0.03);
  } else if (arms === 'hipHands' || arms === 'oneHip') more('spineY', 0.07 * Math.sin(t * 0.7));
  else if (arms === 'holdBelly') more('spineX', 0.16 + 0.03 * Math.sin(t * 2.2));
  else if (arms === 'coverFace') more('headX', 0.25);
  else if (arms === 'coverEars') more('spineX', 0.14);
  else if (arms === 'call') more('headY', 0.12 * Math.sin(t * 0.8));
}

/** Someone in the car seat: the arms (and only the arms) do what the stage says. */
export function seatedArms(world: World, p: Person, seat: readonly number[]): number[] {
  const out = seat.slice();
  const s = p.stage;
  if (!s || s.move) return out;
  if (s.once && world.t >= s.once.until) delete s.once;
  if (s.look && world.t >= s.look.until) delete s.look;
  delete s.gaze;
  const at = s.look && placeOf(world, s.look.to);
  if (at) s.gaze = { x: at.x, z: at.z };
  if (!s.once && s.arms === 'free' && !s.hold) return out;
  const full = bodyPose(world, p, s);
  for (const k of ARM_KEYS) out[k] = full[k]!;
  return out;
}

/** The same pose with the hands cuffed behind the back. */
export function cuffedArms(from: readonly number[]): number[] {
  const out = from.slice();
  setArms(out, ARM_POSES.handsBack);
  return out;
}

/** The pose of a body doing something, without a world (the picture sheet in `stage.html`). */
export const posed = (s: Partial<StageBody>, t = 0): number[] =>
  bodyPose({ t } as World, {} as Driver, { body: 'stand', arms: 'free', busy: true, ...s });
