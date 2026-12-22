import {
  ARMS,
  dist2d,
  GESTURES,
  type Act,
  type Arms,
  type Body,
  type Gesture,
  type PersonAct,
  type Vec3,
} from '@ci/shared';
import { findPath } from './nav';
import { pointAt } from './points';
import { pose, POSE_KEYS, POSES, seatHips, type PoseKey } from './skeleton';
import type { Civilian, Driver, World } from './types';
import { mainSuspect } from './suspects';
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
  /** Seat height (m). */
  h?: number;
  /** Who or what they are turned to. */
  to?: string;
  once?: { do: Gesture; until: number; to?: string };
  walk?: { to: string; stop: number; path: Vec3[]; pathAt: number; then?: string; wary?: boolean };
  look?: { to: string; until: number };
  shy?: boolean;
  hidesBack?: boolean;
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
};
export type PieceState = { set: string; t: number };
/** Something put down or dropped: which, where, and which way it lies. */
export type Litter = { item: string; pos: Vec3; ry: number };

type Person = Driver | Civilian;
type XZ = { x: number; z: number };

const TURNED: Partial<Record<Gesture, number>> = { shove: 0.55, tryHandle: 1.2, pat: 1.6 };
const GESTURE_S = 1.5;
/** How long a look lasts unless told otherwise (seconds). */
const LOOK_S = 3;
/** They turn to the officer inside this distance (metres), as bystanders always have. */
const NOTICE_M = 9;
/** Within this angle (radians) of the middle of the officer's view, they feel looked at. */
const STARE = 0.24;

const DRINKS = ['glass', 'bottle', 'can', 'cup'];
/** Held low beside the leg, pointing down. Anything else is held up in front, forearm level. */
const AT_SIDE = ['knife', 'flashlight'];
const TWO_HANDED = ['controller', 'box', 'tray'];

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
const isArms = (d: string): d is Arms => (ARMS as readonly string[]).includes(d);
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
  if (act.do || act.arms) move(world, s, act);
}

function move(world: World, s: StageBody, act: PersonAct): void {
  s.busy = true;
  const d = act.do;
  if (act.h !== undefined) s.h = act.h;
  if (!d) return;
  if (d === 'look') s.look = { to: act.to!, until: world.t + (act.secs ?? LOOK_S) };
  else if (d === 'walk') {
    s.body = 'stand';
    delete s.once;
    delete s.to;
    s.walk = {
      to: act.to!,
      stop: act.stop ?? 0.3,
      path: [],
      pathAt: 0,
      ...(act.then ? { then: act.then } : {}),
      ...(act.wary ? { wary: true } : {}),
    };
  } else if (isGesture(d))
    s.once = {
      do: d,
      until: world.t + (act.secs ?? TURNED[d] ?? GESTURE_S),
      ...(act.to ? { to: act.to } : {}),
    };
  else {
    doIt(s, d);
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
  for (const k of ['once', 'walk', 'look', 'to', 'shy', 'hidesBack', 'gaze'] as const) delete s[k];
  if (drop) putDown(world, p);
}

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
  delete s.gaze;
  if (s.once && world.t >= s.once.until) delete s.once;
  if (s.look && world.t >= s.look.until) delete s.look;
  const officer = world.officer.pos;
  const near = dist2d(officer, p.pos) < NOTICE_M && world.officer.alive;
  let yaw = p.yaw;
  const facing = placeOf(world, s.once?.to ?? s.to ?? '');
  const settled = s.body === 'sit' || s.body === 'sitFloor' || s.body === 'lie' || s.body === 'crouch';
  if (facing) yaw = angleTo(p.pos, facing);
  else if (!settled && near) yaw = angleTo(p.pos, officer);
  if (s.hidesBack && world.officer.alive && dist2d(officer, p.pos) < 16) yaw = angleTo(p.pos, officer);
  const frozen = !!s.walk?.wary && staredAt(world, p);
  if (s.walk && !frozen) yaw = walking(world, p, s, speed, radius) ?? yaw;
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

/** A step of a walk; the heading, or undefined once they are there. */
function walking(world: World, p: Person, s: StageBody, speed: number, radius: number): number | undefined {
  const w = s.walk!;
  const to = placeOf(world, w.to);
  if (!to || dist2d(p.pos, to) <= w.stop) {
    delete s.walk;
    if (w.then) doIt(s, w.then);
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
  handsBack: [0.55, -0.2, -0.7, 0.55, 0.2, -0.7],
  carry: [-0.6, -0.4, -1.0, -0.6, 0.4, -1.0],
  hover: [0.05, 0.15, -0.35, -0.12, 0.28, -0.95],
};
const LOWERED: ArmAngles = [0.05, 0.1, -0.15, -0.35, 0.05, -1.2];
const SIP: ArmAngles = [0.05, 0.1, -0.15, -1.25, 0.7, -1.4];
const GESTURE_ARMS: Record<Gesture, ArmAngles> = {
  point: [0.05, 0.1, -0.15, -1.45, 0, -0.08],
  shove: [-1.45, 0.05, -0.15, -1.45, -0.05, -0.15],
  pat: [0.05, 0.1, -0.15, -1.2, 0, -0.35],
  wave: [0.05, 0.1, -0.15, -1.9, -0.75, -1.2],
  keys: [0.05, 0.1, -0.15, -1.0, -0.1, -0.5],
  tryHandle: [0.05, 0.1, -0.15, -0.85, 0, -0.35],
};

const BODY_POSES: Record<Exclude<Body, 'stand' | 'sit'>, number[]> = {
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
};

const setArms = (out: number[], a: ArmAngles): void => ARM_KEYS.forEach((k, i) => (out[k] = a[i]!));

/** A person's own offset in time, so two people with a drink don't lift it together. */
const phase = (p: Person) => ('id' in p ? [...p.id].reduce((n, ch) => n + ch.charCodeAt(0), 0) % 7 : 0);

function bodyPose(world: World, p: Person, s: StageBody): number[] {
  const out =
    s.body === 'stand'
      ? POSES.idle.slice()
      : s.body === 'sit'
        ? pose({ hipsY: seatHips(s.h ?? 0.45), hipLx: -1.15, kneeL: 1.0, hipRx: -1.1, kneeR: 0.9 })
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
  if (arms === 'drink') {
    // A sip every seven seconds, the glass held low in between.
    const sip = !s.walk && (world.t + phase(p)) % 7 < 1.3;
    setArms(out, sip ? SIP : LOWERED);
    if (sip) out[ix('headX')]! -= 0.2;
  } else if (arms !== 'free') setArms(out, ARM_POSES[arms]);
  else if (s.hold && !AT_SIDE.includes(s.hold)) setArms(out, LOWERED);
  if (arms === 'holdNose') out[ix('headX')]! += 0.18;
  if (s.once) {
    setArms(out, GESTURE_ARMS[s.once.do]);
    const wag = Math.sin(world.t * 9);
    if (s.once.do === 'wave') out[ix('elR')]! += wag * 0.35;
    if (s.once.do === 'pat') out[ix('shRx')]! += wag * 0.14;
    if (s.once.do === 'tryHandle') out[ix('elR')]! += wag * 0.18;
    if (s.once.do === 'shove') out[ix('spineX')]! += 0.22;
  }
  return out;
}

/** Someone in the car seat: the arms (and only the arms) do what the stage says. */
export function seatedArms(world: World, p: Person, seat: readonly number[]): number[] {
  const out = seat.slice();
  const s = p.stage;
  if (!s) return out;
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
