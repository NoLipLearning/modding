/**
 * The chaos bot: plays a call (or a whole patrol shift) with random but plausible inputs, with no
 * screen, and reports anything that should never happen: a crash, a position or health that is
 * not a number, a review that makes no sense, two runs of the same seed and inputs that disagree,
 * someone outside the map, a car driving through a person, or a call that never ends. `tools/chaos.ts` runs it over every call type many times.
 */
import { offStreet } from './streetStop';
import type { Incident, Level, TimeOfDay, Vec3 } from '@ci/shared';
import { COMMANDS } from './commands';
import { toRecording } from './recorder';
import { computeReview, type Review } from './review';
import { createRng, type Rng } from './rng';
import { createShift, shiftWorld, stepShift, type Shift } from './shift';
import { findPath } from './nav';
import { mainSuspect } from './suspects';
import { CAR_HALF } from './vehicle';
import { DT, type DriverMode, type PlayerInput, type World } from './types';
import { createWorld, emptyInput, isFinished, stateHash, step } from './world';

export type ChaosProblemKind =
  | 'crash'
  | 'notANumber'
  | 'badReview'
  | 'desync'
  | 'neverEnds'
  /** Someone or a car is well outside the map's edge (through a wall of the world). */
  | 'outOfMap'
  /** A moving car is driving through someone who is standing up. */
  | 'carThroughPerson';

/** Problems that are listed but don't fail a run: random play can't finish every call.
 * A car through a person fails the run: walkers now dodge and wait for cars (Dec 8). */
export const CHAOS_WARNINGS: readonly ChaosProblemKind[] = ['neverEnds'];

export type ChaosProblem = {
  kind: ChaosProblemKind;
  /** The call (incident id), or `shift:<level>` for a patrol shift. */
  call: string;
  seed: number;
  /** Seconds into the run. */
  at: number;
  detail: string;
};

export type ChaosResult = {
  call: string;
  seed: number;
  ended: boolean;
  endReason: string | null;
  seconds: number;
  grade: string | null;
  /** The review's outcome line ("Suspect fled"), for counting a call's different endings (plan W11). */
  outcome?: string | null;
  /** Seconds into the call when someone other than the officer first spoke: the first thing to react to. */
  firstTalk?: number | null;
  /** The longest stretch of the call (seconds) with nobody speaking and no radio. */
  quietest?: number;
  problems: ChaosProblem[];
};

export type ChaosOpts = {
  seed: number;
  /** Give up (and report `neverEnds`) after this much game time. Default 8 minutes. */
  maxSeconds?: number;
  /** Run the same seed and inputs a second time and compare. Default false. */
  checkDeterminism?: boolean;
  driverMode?: DriverMode;
  /** The time of day to run at (default night; a shift without it rolls its own from the seed). */
  time?: TimeOfDay;
};

const GRADES = ['S', 'A', 'B', 'C', 'D', 'F'];
// Without the K9 and fleet calls, so the bot's old seeds still play the same (qa/k9Find and qa/fleet cover them).
const COMMAND_IDS = (Object.keys(COMMANDS) as (keyof typeof COMMANDS)[]).filter(
  (id) => id !== 'k9' && id !== 'ammo' && id !== 'repair',
);

/**
 * A restless rookie: walks toward the suspect (around walls, kicking in a door that won't open) or
 * off somewhere, looks around, shouts random commands, now and then draws, fires, tases, gives aid
 * and tries to clear the call. Its own random stream (from the seed) makes a run repeatable.
 */
export function chaosBot(seed: number): (world: World, i: number) => PlayerInput {
  const rng = createRng((seed ^ 0x5eed_c4a0) >>> 0);
  let mode: 'approach' | 'wander' | 'stand' = 'approach';
  let modeLeft = 0;
  let wander = { x: 0, z: -1 };
  let weapon: 1 | 2 | 3 = 1;
  let aiming = false;
  /** The way to the suspect, around walls (looked up again every second), and how long it's been stuck. */
  let path: { x: number; z: number }[] = [];
  let pathLeft = 0;
  let last = { x: 0, z: 0 };
  let stuck = 0;
  return (world, i) => {
    const o = world.officers[i] ?? world.officer;
    const base = emptyInput(world, i);
    modeLeft -= DT;
    if (modeLeft <= 0) {
      mode = rng.next() < 0.6 ? 'approach' : rng.next() < 0.7 ? 'wander' : 'stand';
      modeLeft = rng.range(0.5, 4);
      const a = rng.range(0, Math.PI * 2);
      wander = { x: Math.sin(a), z: Math.cos(a) };
      if (rng.next() < 0.3) weapon = rng.pick([1, 2, 3] as const);
      aiming = rng.next() < 0.35;
    }
    const s = mainSuspect(world);
    const dx = s.pos.x - o.pos.x;
    const dz = s.pos.z - o.pos.z;
    const dist = Math.hypot(dx, dz);
    pathLeft -= DT;
    if (pathLeft <= 0) {
      pathLeft = 1;
      path = dist > 3 ? (findPath(world.level, o.pos, s.pos) ?? []) : [];
    }
    while (path.length > 1 && Math.hypot(path[0]!.x - o.pos.x, path[0]!.z - o.pos.z) < 0.6) path.shift();
    const moved = Math.hypot(o.pos.x - last.x, o.pos.z - last.z);
    last = { x: o.pos.x, z: o.pos.z };
    stuck = mode === 'approach' && dist > 2 && moved < 0.01 ? stuck + DT : 0;
    // Facing: the next turn on the way to the suspect (or the suspect, when in sight) most of the
    // time, with a wobble; the bot "walks forward" in its facing.
    const next = path[0] ?? s.pos;
    const ax = next.x - o.pos.x;
    const az = next.z - o.pos.z;
    const faceSuspect = mode !== 'wander' || rng.next() < 0.2;
    const yaw = faceSuspect
      ? Math.atan2(-ax, -az) + rng.range(-0.25, 0.25)
      : Math.atan2(-wander.x, -wander.z);
    const forward = mode === 'stand' || (mode === 'approach' && dist < 1.6) ? 0 : 1;
    const input: PlayerInput = {
      ...base,
      // +z is forward (see player.ts).
      move: { x: rng.next() < 0.1 ? rng.range(-1, 1) : 0, z: forward },
      yaw,
      pitch: Math.atan2(1.25 - 1.38, Math.max(dist, 0.5)) + rng.range(-0.1, 0.1),
      sprint: mode === 'approach' && dist > 12 && rng.next() < 0.5,
      crouchToggle: rng.next() < 0.004,
      aim: aiming,
      fire: aiming && rng.next() < 0.01,
      weapon,
      reload: rng.next() < 0.003,
      flashlightToggle: rng.next() < 0.003,
      interact: rng.next() < 0.05 || (stuck > 0.8 && rng.next() < 0.2),
      aid: dist < 2 && rng.next() < 0.03,
      clear: world.t > 45 && rng.next() < 0.01,
      peek: rng.next() < 0.004,
      kick: rng.next() < 0.002 || (stuck > 2 && rng.next() < 0.1),
      lean: rng.next() < 0.02 ? rng.pick([-1, 1]) : 0,
      answer: rng.next() < 0.02,
      // Plan 13: hop now and then, and when stuck (no extra dice, so old chaos seeds replay the same).
      jump: Math.floor(world.t * 30) % 53 < 2 || (stuck > 1 && Math.floor(world.t * 30) % 4 < 2),
    };
    if (rng.next() < DT / 2) input.command = rng.pick(COMMAND_IDS);
    if (rng.next() < DT / 20) input.ask = 'accuse';
    return input;
  };
}

/** Plays one call start to finish (or to `maxSeconds`) and reports what went wrong. */
export function chaosCall(level: Level, incident: Incident, opts: ChaosOpts): ChaosResult {
  const call = incident.id;
  const make = () =>
    createWorld(level, incident, {
      seed: opts.seed,
      ...(opts.time ? { time: opts.time } : {}),
      driverMode: opts.driverMode ?? 'random',
      twists: 'random',
    });
  return runChaos(
    call,
    opts,
    make,
    (w, bot) => step(w, bot(w, 0)),
    (w) => w,
    isFinished,
  );
}

/** Plays a whole patrol shift (patrol, calls dispatch offers, the next call...) the same way. */
export function chaosShift(level: Level, incidents: readonly Incident[], opts: ChaosOpts): ChaosResult {
  const make = () =>
    createShift(level, {
      seed: opts.seed,
      ...(opts.time ? { time: opts.time } : {}),
      incidents: incidents.filter((i) => !i.tutorial && !i.case),
      names: ['Chaos'],
      length: 10 * 60,
      driverMode: opts.driverMode ?? 'random',
      twists: 'random',
    });
  return runChaos(
    `shift:${level.id}`,
    { maxSeconds: 25 * 60, ...opts },
    make,
    (sh, bot) => stepShift(sh, [bot(shiftWorld(sh), 0)]),
    shiftWorld,
    (sh) => sh.ended,
  );
}

function runChaos<T extends World | Shift>(
  call: string,
  opts: ChaosOpts,
  make: () => T,
  advance: (x: T, bot: ReturnType<typeof chaosBot>) => void,
  worldOf: (x: T) => World,
  done: (x: T) => boolean,
): ChaosResult {
  const maxTicks = Math.round((opts.maxSeconds ?? 8 * 60) / DT);
  const problems: ChaosProblem[] = [];
  const problem = (kind: ChaosProblemKind, at: number, detail: string) =>
    problems.push({ kind, call, seed: opts.seed, at: Math.round(at * 10) / 10, detail });

  const play = (): { x: T | null; ticks: number; hashes: string[] } => {
    const hashes: string[] = [];
    let x: T;
    try {
      x = make();
    } catch (e) {
      problem('crash', 0, `couldn't start: ${errText(e)}`);
      return { x: null, ticks: 0, hashes };
    }
    const bot = chaosBot(opts.seed);
    const seen = new Set<ChaosProblemKind>();
    let ticks = 0;
    while (ticks < maxTicks && !done(x)) {
      try {
        advance(x, bot);
      } catch (e) {
        problem('crash', ticks * DT, errText(e));
        return { x: null, ticks, hashes };
      }
      ticks++;
      if (ticks % 30 === 0) {
        const w = worldOf(x);
        const bad = notANumber(w);
        if (bad) {
          problem('notANumber', ticks * DT, bad);
          return { x: null, ticks, hashes };
        }
        hashes.push(stateHash(w));
      }
      // The sanity rules: each kind is reported once per run, at the first moment it happens.
      if (ticks % 6 === 0) {
        const w = worldOf(x);
        for (const [kind, detail] of sanity(w))
          if (!seen.has(kind)) {
            seen.add(kind);
            problem(kind, ticks * DT, detail);
          }
      }
    }
    return { x, ticks, hashes };
  };

  const first = play();
  const seconds = Math.round(first.ticks * DT);
  const result: ChaosResult = {
    call,
    seed: opts.seed,
    ended: false,
    endReason: null,
    seconds,
    grade: null,
    problems,
  };
  if (!first.x) return result;
  result.ended = done(first.x);
  if (!result.ended) problem('neverEnds', seconds, `still going after ${Math.round(seconds / 60)} minutes`);
  const w = worldOf(first.x);
  result.endReason = w.mission.ended ? w.mission.endReason : null;
  // A single call is reviewed like the game does at the end; a shift reviews each of its calls as it goes.
  if (!('patrol' in first.x)) {
    try {
      const r = computeReview(toRecording(w));
      result.grade = r.grade;
      result.outcome = r.outcome;
      const talk = w.events.filter(
        (e) => e.type === 'speak' || e.type === 'cmd' || e.type === 'radio' || e.type === 'ask',
      );
      result.firstTalk = talk.find((e) => e.type === 'speak')?.t ?? null;
      let last = 0;
      let quiet = 0;
      for (const e of [...talk, { t: w.t }]) {
        quiet = Math.max(quiet, e.t - last);
        last = e.t;
      }
      result.quietest = Math.round(quiet);
      const bad = badReview(r);
      if (bad) problem('badReview', seconds, bad);
    } catch (e) {
      problem('badReview', seconds, `the review crashed: ${errText(e)}`);
    }
  }
  if (opts.checkDeterminism) {
    const again = play();
    const n = Math.min(first.hashes.length, again.hashes.length);
    const at = first.hashes.findIndex((h, k) => k < n && h !== again.hashes[k]);
    if (at >= 0) problem('desync', at + 1, `the same seed and inputs went different ways after ${at + 1} s`);
    else if (first.hashes.length !== again.hashes.length)
      problem('desync', n, `one run lasted ${first.hashes.length} s, the other ${again.hashes.length} s`);
  }
  return result;
}

/** The first position or health in the world that is not a finite number, described; else null. */
export function notANumber(w: World): string | null {
  const bad = (v: number) => !Number.isFinite(v);
  for (const [k, o] of w.officers.entries())
    if (bad(o.pos.x) || bad(o.pos.z) || bad(o.yaw) || bad(o.hp))
      return `officer ${k}: ${fmt(o.pos)} hp ${o.hp}`;
  const d = w.driver;
  if (bad(d.pos.x) || bad(d.pos.z)) return `suspect at ${fmt(d.pos)}`;
  for (const [k, x] of w.extras.entries())
    if (bad(x.pos.x) || bad(x.pos.z)) return `extra ${k} at ${fmt(x.pos)}`;
  for (const c of w.civilians) if (bad(c.pos.x) || bad(c.pos.z)) return `bystander ${c.id} at ${fmt(c.pos)}`;
  return null;
}

/** How far past the map's edge counts as out of the map, metres. */
const OUT_MARGIN = 3;
/** A car slower than this is parked or creeping; people may stand against it. */
const MOVING = 2;
/** Parked below the world while off stage (the ambulance crew's patient, see ems.ts). */
const isHidden = (p: Vec3) => p.y < -5;

/**
 * What in the world should never be: someone or a car outside the map, or a moving car driving
 * through a person on their feet. Each entry is the problem and a description of where.
 */
export function sanity(w: World): [ChaosProblemKind, string][] {
  const out: [ChaosProblemKind, string][] = [];
  const b = w.level.bounds;
  const outside = (p: Vec3) =>
    !isHidden(p) &&
    (p.x < b.minX - OUT_MARGIN ||
      p.x > b.maxX + OUT_MARGIN ||
      p.z < b.minZ - OUT_MARGIN ||
      p.z > b.maxZ + OUT_MARGIN);
  const people: { what: string; pos: Vec3; up: boolean }[] = [
    ...w.officers.map((o, k) => ({ what: `officer ${k}`, pos: o.pos, up: !o.seated && o.hp > 0 && !o.down })),
    ...[w.driver, ...w.extras].map((d, k) => ({
      what: k ? `suspect ${k}` : 'suspect',
      pos: d.pos,
      up: UPRIGHT.has(d.state),
    })),
    ...w.civilians.map((c) => ({
      what: `bystander ${c.id}`,
      pos: c.pos,
      up: c.state !== 'gone' && c.state !== 'down',
    })),
    ...w.walkers.map((x, k) => ({ what: `walker ${k}`, pos: x.pos, up: !x.down && !offStreet(x) })),
  ];
  const lost = people.find((p) => outside(p.pos)) ?? null;
  if (lost) out.push(['outOfMap', `${lost.what} at ${fmt(lost.pos)}`]);
  else {
    // Pursuit cars come in from past the map's edge on purpose (their path starts off stage).
    const car = w.cars.find((c) => c.rail === undefined && outside(c.pos));
    if (car) out.push(['outOfMap', `car ${car.id} at ${fmt(car.pos)}`]);
  }
  for (const car of w.cars) {
    if (Math.abs(car.speed) < MOVING) continue;
    const s = Math.sin(car.yaw);
    const c = Math.cos(car.yaw);
    for (const p of people) {
      if (!p.up || isHidden(p.pos)) continue;
      const dx = p.pos.x - car.pos.x;
      const dz = p.pos.z - car.pos.z;
      // The person in the car's own frame; well inside the body, not brushing the bumper.
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) < CAR_HALF.x - 0.25 && Math.abs(lz) < CAR_HALF.z - 0.25) {
        out.push([
          'carThroughPerson',
          `car ${car.id} at ${Math.round(Math.abs(car.speed))} m/s through ${p.what} at ${fmt(p.pos)}`,
        ]);
        return out;
      }
    }
  }
  return out;
}

/** The suspect states that are on their feet out in the open. */
const UPRIGHT: ReadonlySet<string> = new Set([
  'standing',
  'reaching',
  'holding',
  'armed',
  'hands_up',
  'flee',
]);

/** What is impossible about a review, or null when it adds up. */
export function badReview(r: Review): string | null {
  if (!Number.isFinite(r.score) || r.score < 0 || r.score > 100) return `score ${r.score}`;
  if (!GRADES.includes(r.grade)) return `grade ${r.grade}`;
  if (!r.outcome) return 'no outcome';
  if (r.grade === 'S' && r.objectives.some((o) => o.status === 'failed'))
    return 'S grade with a failed objective';
  if (r.officerDown && r.grade !== 'F') return `officer down but graded ${r.grade}`;
  if (r.hits > r.shots) return `${r.hits} hits from ${r.shots} shots`;
  for (const [text, pts] of r.items) if (!Number.isFinite(pts)) return `finding "${text}" is worth ${pts}`;
  return null;
}

const fmt = (p: { x: number; z: number }) => `(${Math.round(p.x * 10) / 10}, ${Math.round(p.z * 10) / 10})`;
const errText = (e: unknown) =>
  e instanceof Error ? (e.stack ?? e.message).split('\n').slice(0, 4).join(' | ') : String(e);

/** Shared by the test and the tool: a cheap rng for picking seeds. */
export function seedsFrom(start: number, n: number): number[] {
  const rng: Rng = createRng(start);
  return Array.from({ length: n }, () => Math.floor(rng.next() * 2 ** 31));
}
