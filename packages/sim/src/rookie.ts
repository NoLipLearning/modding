import { wrapAngle, type Condition, type Vec3 } from '@ci/shared';
import { createRng } from './rng';
import { nearestDoor } from './doors';
import { findPath, walkable } from './nav';
import { mainSuspect } from './suspects';
import { tied } from './stage';
import { carPoint, DOORS, reachableSeat, seatOf } from './vehicle';
import { pendingCall, type Shift } from './shift';
import { DT, type PlayerInput, type Vehicle, type World } from './types';
import type { CommandId } from '@ci/shared';
import { pointAt } from './points';
import { emptyInput } from './world';
import { canAid, canClear, canCuff } from './interactions';
import { spikePoints } from './pursuit';
import { STRIP_LEN, TRUNK } from './spikes';

/**
 * The fresh-eyes rookie (first-hour plan, W1): plays the way a careful new player does, at a
 * human pace. It reads each new prompt before acting (about four words a second), answers the radio,
 * walks to the patrol car, drives to the call, gets out, works the suspect with the plain orders,
 * cuffs when it can and calls Code 4. It is not good at the game on purpose; it is a measuring tool.
 *
 * Its choices come only from what the sim shows and its own seeded random stream, so the same seed
 * always plays the same way. `stuck` lists the places it needed over a minute to find a next step.
 */
export type Rookie = {
  input(shift: Shift | null, world: World): PlayerInput;
  /** Where it had no next step for over a minute: when (its own clock), where and what it was doing. */
  readonly stuck: { t: number; x: number; z: number; what: string }[];
  /** Its own clock (seconds since it started), across calls and shifts. */
  readonly clock: number;
};

/**
 * How a kind of new player behaves (friends-beta plan, B6). `wps` is words a second a prompt is read
 * at, `react` the pause before acting on it, `listenWps` how fast a spoken line is waited out (a high
 * number means it does not wait for the sergeant to finish). `wander` is the chance a second of
 * stopping to look around for a few seconds, the way someone who has never played a shooter does.
 */
export type Persona = { name: string; wps: number; react: number; listenWps: number; wander: number };

/** The plain rookie (the first-hour run) and the three AI playtesters. */
export const PERSONAS = {
  rookie: { name: 'rookie', wps: 4, react: 0.8, listenWps: 2.7, wander: 0 },
  /** Has never played a shooter: reads slowly, hesitates, stops to look around. */
  green: { name: 'green', wps: 3, react: 2, listenWps: 2.4, wander: 0.05 },
  /** Skims everything and acts at once; does not wait for anyone to finish talking. */
  impatient: { name: 'impatient', wps: 10, react: 0.25, listenWps: 12, wander: 0 },
  /** Reads every word and waits for every line. */
  reader: { name: 'reader', wps: 2.2, react: 1.4, listenWps: 2.2, wander: 0 },
} satisfies Record<string, Persona>;
export type PersonaId = keyof typeof PERSONAS;
/** No progress for this long counts as a stuck point. */
const STUCK_S = 60;
/** On a call this long with nothing left to try, it calls Code 4 anyway. */
const GIVE_UP_S = 150;

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
const dist2d = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const yawTo = (from: { x: number; z: number }, to: { x: number; z: number }) =>
  Math.atan2(-(to.x - from.x), -(to.z - from.z));

export function rookieBot(seed: number, persona: Persona = PERSONAS.rookie): Rookie {
  const rng = createRng((seed ^ 0x2009_1e5f) >>> 0);
  const { wps: WPS, react: REACT, listenWps: LISTEN_WPS } = persona;
  // Looking around: until when (its own clock), and which way it turns meanwhile.
  let wanderUntil = -1;
  let wanderTurn = 0;
  const wanderRng = createRng((seed ^ 0x5a17_3c1d) >>> 0);
  let clock = 0;
  const stuck: Rookie['stuck'] = [];
  // Reading: the prompt being read, and when the rookie is done with it.
  let reading = '';
  let readUntil = 0;
  // Walking and driving: the path to the current goal.
  let path: Vec3[] = [];
  let pathGoal: Vec3 | null = null;
  let pathAt = -99;
  // On foot: where it was a tick ago, and how long it has not moved while trying to.
  let lastPos = { x: 0, z: 0 };
  let stall = 0;
  // Driving: stuck behind something (seconds), and backing out until.
  let wedged = 0;
  let reverseUntil = -1;
  let reverseSteer = 0;
  // Passing a stopped car: which side (m, + is to the right), until when.
  let passSide = 0;
  let passUntil = -1;
  // Talking: the last order given, and when; what it has already done on this call.
  let lastCmd = -99;
  let lastCmdId: CommandId | null = null;
  const done = new Set<string>();
  let callWorld: World | null = null;
  /** The call it gave up driving to and walks to instead. */
  let walkingIn = -1;
  let onSceneAt = 0;
  // Progress: a signature of what is going on, and when it last changed.
  let sig = '';
  let sigAt = 0;
  let sigPos = { x: 0, z: 0 };
  let stuckLogged = false;

  /** True once the rookie has read `text` (keyed by `key`): a new key starts the reading pause. */
  function read(key: string, text: string, wps = WPS): boolean {
    if (key !== reading) {
      reading = key;
      readUntil = clock + REACT + words(text) / wps + rng.range(0, 0.6);
    }
    return clock >= readUntil;
  }

  /** A use-key press: down on one tick, up on the next. */
  // (At most one a second: a press every other tick would open a door and shut it again.)
  let lastPress = -99;
  const press = (w: World, input: PlayerInput) => {
    if (clock - lastPress < 1 || w.officer.lastInteract) return;
    input.interact = true;
    lastPress = clock;
  };

  /** Gives an order (or asks a story question, `ask:`), at most one every `gap` seconds. */
  function say(input: PlayerInput, id: CommandId | `ask:${string}`, gap = 3): boolean {
    if (clock - lastCmd < gap) return false;
    if (id.startsWith('ask:')) input.ask = id.slice(4);
    else input.command = id as CommandId;
    lastCmd = clock;
    lastCmdId = id as CommandId;
    return true;
  }

  /** Walks the officer toward `goal` around walls, facing where it goes; true once within `stopAt`. */
  function walkTo(w: World, input: PlayerInput, goal: Vec3, stopAt: number, face = true): boolean {
    const o = w.officer;
    const far = dist2d(o.pos, goal);
    if (far <= stopAt) return true;
    if (!pathGoal || dist2d(pathGoal, goal) > 1 || clock - pathAt > 1.5 || !path.length) {
      pathGoal = { ...goal };
      pathAt = clock;
      path = walkable(w.level, o.pos, goal)
        ? [{ ...goal }]
        : (findPath(w.level, o.pos, goal) ?? [{ ...goal }]);
    }
    while (path.length > 1 && dist2d(o.pos, path[0]!) < 0.6) path.shift();
    const next = path[0]!;
    // Facing the way it walks (or, when stuck, the way it wants to go: a door there gets tried).
    if (face || stall > 1) input.yaw = yawTo(o.pos, next);
    const dx = next.x - o.pos.x;
    const dz = next.z - o.pos.z;
    const l = Math.hypot(dx, dz) || 1;
    const sy = Math.sin(input.yaw);
    const cy = Math.cos(input.yaw);
    input.move.z = (dx * -sy + dz * -cy) / l;
    input.move.x = (dx * cy + dz * -sy) / l;
    input.sprint = far > 12;
    // Not getting anywhere: probably a closed door. Try the handle, then (much later) kick it.
    const moved = dist2d(o.pos, lastPos);
    lastPos = { x: o.pos.x, z: o.pos.z };
    stall = moved < 0.01 ? stall + DT : Math.max(0, stall - DT * 0.5);
    // (Not beside the car: there the handle is the car door, and it would just get back in.)
    // Only a shut door: pressing beside one already open (snagged on its frame) would shut it again,
    // and the rookie then stood at the 3B back door for a minute opening and shutting it.
    const di = nearestDoor(w);
    if (stall > 1.2 && !reachableSeat(w) && di >= 0 && !w.doors[di]!.open) press(w, input);
    // Something not on the map (a car) in the way: step back and sideways round it.
    if (stall > 2.5) {
      const side = Math.floor(stall / 3) % 2 ? 1 : -1;
      input.move.z = -0.5;
      input.move.x = side;
    }
    if (stall > 8 && Math.floor(stall * 2) % 4 === 0) input.kick = true;
    if (stall > 12) {
      stall = 0;
      path = [];
    }
    return false;
  }

  /** Up to him with the cuffs. With a shut door or a wall between them it keeps walking, round and in. */
  function cuffHim(w: World, input: PlayerInput): void {
    if (walkTo(w, input, w.driver.pos, canCuff(w) ? 1.5 : 0.7, false)) input.interact = true;
    // The door between them is locked: the screen says to kick it, so it does.
    else if (stall > 1.2 && Math.floor(clock * 2) % 2 === 0 && w.doors[nearestDoor(w)]?.locked)
      input.kick = true;
  }

  /** Drives the car toward `goal` along a walking path (good enough for a rookie), backing out when wedged. */
  function driveTo(w: World, input: PlayerInput, car: Vehicle, goal: Vec3): boolean {
    if (!pathGoal || dist2d(pathGoal, goal) > 1 || clock - pathAt > 4 || !path.length) {
      pathGoal = { ...goal };
      pathAt = clock;
      path = keepRight(roadPath(w.level, car.pos, goal));
    }
    while (path.length > 1 && dist2d(car.pos, path[0]!) < 6) path.shift();
    const end = path.at(-1) ?? goal;
    let next = path[0] ?? goal;
    // A car stopped in the way: pull out and pass it on whichever side has road.
    const fx = Math.sin(car.yaw);
    const fz = Math.cos(car.yaw);
    const blocker = w.cars.find((x) => {
      if (x === car) return false;
      const ax = (x.pos.x - car.pos.x) * fx + (x.pos.z - car.pos.z) * fz;
      const lat = (x.pos.x - car.pos.x) * fz - (x.pos.z - car.pos.z) * fx;
      return ax > 1 && ax < 10 && Math.abs(lat) < 2.4 && Math.abs(x.speed) < 2;
    });
    if (blocker && clock > passUntil) {
      const g = roadGrid(w.level);
      const road = (x: number, z: number) => {
        const i = Math.floor((x - g.x0) / CELL);
        const j = Math.floor((z - g.z0) / CELL);
        return i >= 0 && j >= 0 && i < g.nx && j < g.nz && !!g.ok[i + j * g.nx];
      };
      const side = [3.5, -3.5].find((sd) => road(blocker.pos.x + fz * sd, blocker.pos.z - fx * sd)) ?? 3.5;
      passSide = side;
      passUntil = clock + 4;
    }
    if (clock < passUntil)
      next = { x: car.pos.x + fx * 8 + fz * passSide, y: 0, z: car.pos.z + fz * 8 - fx * passSide };
    const err = wrapAngle(Math.atan2(next.x - car.pos.x, next.z - car.pos.z) - car.yaw);
    input.yaw = car.yaw + Math.PI;
    if (clock < reverseUntil) {
      input.move.z = -1;
      input.move.x = reverseSteer;
      return false;
    }
    const left = dist2d(car.pos, end);
    const want = Math.min(11, left * 0.8) * (Math.abs(err) > 0.7 ? 0.45 : 1);
    input.move.z = Math.max(-1, Math.min(1, (want - car.speed) * 0.5));
    input.move.x = Math.max(-1, Math.min(1, -err * 1.6));
    wedged = input.move.z > 0.3 && Math.abs(car.speed) < 0.4 ? wedged + DT : 0;
    if (wedged > 2.5) {
      wedged = 0;
      reverseUntil = clock + 1.6;
      reverseSteer = -input.move.x;
      path = [];
    }
    return left < 3 && Math.abs(car.speed) < 0.5;
  }

  /** One step of the ride-along: do whatever the current step's condition asks. */
  let curShift: Shift | null = null;
  function tutorialStep(w: World, input: PlayerInput): void {
    const tut = w.mission.tut!;
    const step = w.incident.tutorial![tut.step];
    // The sergeant says each step out loud: a new player listens to him before acting.
    if (!step || !read(`tut:${tut.step}`, step.say ?? step.caption, LISTEN_WPS)) return;
    doCondition(w, input, step.done);
  }

  /** The first condition not yet met, done the plain way. */
  function doCondition(w: World, input: PlayerInput, c: Condition): void {
    if ('all' in c) {
      const next = c.all.find((x) => !met(w, x));
      if (next) doCondition(w, input, next);
      return;
    }
    if ('any' in c) return doCondition(w, input, c.any[0]!);
    const o = w.officer;
    if ('flag' in c) {
      // The ride-along's patrol steps (plan W3): walk to the car, get in, lights, answer, drive.
      const car = w.cars.find((x) => !x.ai && x.police);
      if ((c.flag === 'did:nearCar' || c.flag === 'did:seated') && car && !seatOf(w, 0)) {
        if (walkTo(w, input, carPoint(car, DOORS[0]!), 0.7) && c.flag === 'did:seated') press(w, input);
      } else if (c.flag === 'did:lights')
        input.flashlightToggle = !done.has('lights') && (done.add('lights'), true);
      else if (c.flag === 'shift:answered') input.answer = true;
      else if (c.flag === 'shift:onScene' && curShift) patrol(curShift, w, input);
      else if (c.flag === 'did:moved') input.move.z = 1;
      else if (c.flag === 'did:looked') input.yaw = o.yaw + 0.05;
      else if (c.flag === 'did:light')
        input.flashlightToggle = !done.has('light') && (done.add('light'), true);
      else if (c.flag === 'did:notes') input.notes = true;
      else if (c.flag === 'did:pistol') input.weapon = 1;
      else if (c.flag === 'did:taser') input.weapon = 2;
      else if (c.flag === 'did:holster') input.weapon = 0;
      return;
    }
    const d = mainSuspect(w);
    if ('near' in c) {
      const p = pointAt(w, c.near);
      if (p) walkTo(w, input, p, c.radius * 0.6);
      return;
    }
    if ('state' in c) {
      input.yaw = yawTo(o.pos, d.pos);
      if (c.state.includes('kneeling')) say(input, 'knees');
      return;
    }
    if ('event' in c) {
      input.yaw = yawTo(o.pos, d.pos);
      const id = (c.where as { id?: string } | undefined)?.id;
      if (c.event === 'cmd' || (c.event === 'ask' && !id)) say(input, 'engine');
      else if (c.event === 'ask') say(input, `ask:${id}`);
      else if (c.event === 'exit') say(input, 'out');
      else if (c.event === 'cuffed') {
        cuffHim(w, input);
      } else if (c.event === 'search') {
        if (walkTo(w, input, d.pos, 1.4, false)) say(input, 'search');
      } else if (c.event === 'end') input.clear = true;
    }
  }

  function met(w: World, c: Condition): boolean {
    if ('flag' in c) return w.mission.flags.includes(c.flag);
    if ('all' in c) return c.all.every((x) => met(w, x));
    if ('any' in c) return c.any.some((x) => met(w, x));
    return false;
  }

  /** Patrol: answer the radio, get in the car, drive to the call. */
  function patrol(shift: Shift, w: World, input: PlayerInput): void {
    const c = pendingCall(shift);
    const seat = seatOf(w, 0);
    if (c?.state === 'offered') {
      const line = shift.radio.at(-1)?.text ?? c.kind;
      if (read(`offer:${c.n}`, line)) input.answer = true;
      return;
    }
    if (c?.state !== 'enRoute') return;
    const car = w.cars.find((x) => x.id === 'unit') ?? w.cars[0];
    if (!seat && c.pursuit && car && spikeStep(w, input, car, c.siteId)) return;
    if (!seat) {
      if (!car || walkingIn === c.n) {
        walkTo(w, input, c.at, 2);
        return;
      }
      const door = carPoint(car, DOORS[0]!);
      if (walkTo(w, input, door, 0.7)) press(w, input);
      return;
    }
    // At the end of the road and still not there: park, get out and walk the rest.
    if (driveTo(w, input, seat.car, c.at) || walkingIn === c.n) {
      walkingIn = c.n;
      press(w, input);
    }
  }

  /**
   * The spike-strip pursuit, once out of the car (plan K7): the trunk, then the side of the road at
   * the marker, face across, throw, step back. False when there is nothing to do here (drive first).
   */
  function spikeStep(w: World, input: PlayerInput, car: Vehicle, pointId: string): boolean {
    const point = spikePoints(w.level).find((x) => x.id === pointId);
    if (!point || !w.pursuit || w.pursuit.phase === 'over') return false;
    const o = w.officer;
    // Across the road: square to the runner's path where it passes the point.
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i + 1 < point.path.length; i++) {
      const a = point.path[i]!;
      const b = point.path[i + 1]!;
      const d = dist2d(a, point.at) + dist2d(b, point.at) - dist2d(a, b);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    const a = point.path[best]!;
    const b = point.path[best + 1]!;
    const l = dist2d(a, b) || 1;
    let nx = -(b.z - a.z) / l;
    let nz = (b.x - a.x) / l;
    // Throw from whichever side of the road the officer is on.
    if ((o.pos.x - point.at.x) * nx + (o.pos.z - point.at.z) * nz > 0) {
      nx = -nx;
      nz = -nz;
    }
    const back = 0.7 + STRIP_LEN / 2;
    const stand = { x: point.at.x - nx * back, y: 0, z: point.at.z - nz * back };
    if (w.strips?.length) {
      // Laid: off the road and watch.
      walkTo(w, input, { x: stand.x - nx * 3, y: 0, z: stand.z - nz * 3 }, 0.8);
      input.yaw = yawTo(o.pos, point.at);
      return true;
    }
    if (o.strip) {
      if (!walkTo(w, input, stand, 0.5)) return true;
      input.yaw = Math.atan2(-nx, -nz);
      if (
        read(`throw:${pointId}`, 'Throw the spike strip across the road') &&
        Math.abs(wrapAngle(o.yaw - input.yaw)) < 0.05
      )
        press(w, input);
      return true;
    }
    if (walkTo(w, input, carPoint(car, TRUNK), 0.6)) press(w, input);
    return true;
  }

  /** On a call: out of the car, then the plain procedure for whatever state the suspect is in. */
  function onCall(w: World, input: PlayerInput): void {
    if (w !== callWorld) {
      callWorld = w;
      onSceneAt = clock;
      done.clear();
      lastCmd = -99;
      lastCmdId = null;
      path = [];
    }
    const o = w.officer;
    const seat = seatOf(w, 0);
    if (seat) {
      if (Math.abs(seat.car.speed) > 0.5) input.move.z = -1;
      else if (read(`arrive:${w.incident.id}`, w.incident.title)) press(w, input);
      return;
    }
    const d = mainSuspect(w);
    const dist = dist2d(o.pos, d.pos);
    input.yaw = yawTo(o.pos, d.pos);
    input.pitch = Math.atan2(1.2 - 1.38, Math.max(dist, 0.5));
    const left = clock - onSceneAt;
    if (
      (left > GIVE_UP_S && canClear(w)) ||
      d.escaped ||
      d.state === 'down' ||
      (d.state === 'cuffed' && done.has('search'))
    ) {
      if (d.state === 'down' && !done.has('ems')) {
        if (say(input, 'ems')) done.add('ems');
        return;
      }
      if (clock - lastCmd > 3) input.clear = true;
      return;
    }
    switch (d.state) {
      case 'armed':
        input.weapon = 2;
        input.aim = true;
        if (dist < 9) input.move.z = -0.6;
        say(input, 'drop');
        if (clock - onSceneAt > 25 && dist < 7 && rng.next() < 0.02) input.fire = true;
        return;
      case 'in_car':
        if (!walkTo(w, input, d.pos, 2.2, false)) return;
        input.yaw = yawTo(o.pos, d.pos);
        // Someone out cold at the wheel: the screen offers "Render aid".
        if (canAid(w)) {
          if (read(`aid:${w.incident.id}`, 'Render aid')) input.aid = true;
          return;
        }
        if (!done.has('license')) {
          if (say(input, 'ask:license')) done.add('license');
        } else if (!done.has('warn')) {
          if (say(input, 'warn', 8)) done.add('warn');
        } else if (clock - onSceneAt > 60 && !canClear(w)) {
          // A warning didn't settle it (he has a warrant, or won't play along): out of the car.
          say(input, 'out', 8);
        } else if (clock - lastCmd > 6) input.clear = true;
        return;
      case 'standing':
      case 'holding':
      case 'reaching':
      case 'exiting':
      case 'rising':
        input.weapon = 0;
        walkTo(w, input, d.pos, 4, false);
        say(input, lastCmdId === 'hands' ? 'knees' : 'hands', 3.5);
        return;
      case 'flee':
        walkTo(w, input, d.pos, 2, false);
        say(input, 'stop');
        return;
      case 'hands_up':
        // Told once that he can't kneel, a new player walks up and cuffs him as he is.
        if (d.handsBehind || (lastCmdId === 'knees' && tied(d))) {
          cuffHim(w, input);
        } else say(input, 'knees');
        return;
      case 'kneeling':
      case 'prone':
      case 'tased':
      case 'struggling':
        if (!d.handsBehind && d.state === 'kneeling' && !done.has('behind')) {
          if (say(input, 'behind')) done.add('behind');
          return;
        }
        cuffHim(w, input);
        return;
      case 'cuffed':
        if (walkTo(w, input, d.pos, 1.4, false) && say(input, 'search')) done.add('search');
        return;
    }
  }

  /**
   * A stuck point is where a new player would ask a friend "what do I do?". The friend takes the
   * mouse: on foot on a call, the officer is put beside the suspect; in the car, beside the call.
   * Each one is listed in `stuck`, so the report counts the help given.
   */
  function helpOut(shift: Shift | null, w: World): void {
    const o = w.officer;
    const c = shift ? pendingCall(shift) : null;
    const to = shift && !shift.call ? c?.at : w.opts.patrol ? null : mainSuspect(w).pos;
    if (!to) return;
    const seat = seatOf(w, 0);
    if (seat) {
      seat.car.pos = { x: to.x + 4, y: 0, z: to.z };
      seat.car.speed = 0;
    } else {
      o.pos = { x: to.x + 1.2, y: 0, z: to.z };
    }
    path = [];
    stall = 0;
  }

  function track(shift: Shift | null, w: World): void {
    const d = w.incident && !w.opts.patrol ? mainSuspect(w).state : '';
    const s = [
      shift?.calls.length ?? 0,
      shift ? (pendingCall(shift)?.state ?? '') : '',
      shift?.call ? 'call' : 'patrol',
      w.mission.tut?.step ?? '',
      d,
    ].join('|');
    // Progress is a new step, or getting 8 m from where the last progress was (pacing on the spot,
    // or in and out of the car, is not).
    const o = w.officer.pos;
    if (s !== sig || dist2d(o, sigPos) > 8) {
      sig = s;
      sigAt = clock;
      sigPos = { x: o.x, z: o.z };
      stuckLogged = false;
    } else if (!stuckLogged && clock - sigAt > STUCK_S && (shift ? pendingCall(shift) || shift.call : true)) {
      stuckLogged = true;
      stuck.push({ t: clock, x: o.x, z: o.z, what: reading || s });
      helpOut(shift, w);
      sigAt = clock;
      stuckLogged = false;
    }
  }

  return {
    get stuck() {
      return stuck;
    },
    get clock() {
      return clock;
    },
    input(shift, w) {
      clock += DT;
      const input = emptyInput(w);
      track(shift, w);
      if (!w.officer.alive) return input;
      curShift = shift;
      // The green player stops now and then to look around (its own stream, so the plain rookie's
      // choices stay exactly as they were).
      if (persona.wander > 0 && !seatOf(w, 0)) {
        if (clock < wanderUntil) {
          input.yaw = w.officer.yaw + wanderTurn * DT;
          return input;
        }
        if (wanderRng.next() < persona.wander * DT) {
          wanderUntil = clock + 2 + wanderRng.next() * 4;
          wanderTurn = (wanderRng.next() - 0.5) * 2;
        }
      }
      const tutOn = w.mission.tut && w.incident.tutorial && (!w.opts.patrol || w.opts.rideAlong);
      if (tutOn && w.incident.tutorial![w.mission.tut!.step]) tutorialStep(w, input);
      else if (shift && !shift.call) patrol(shift, w, input);
      else onCall(w, input);
      return input;
    },
  };
}

/**
 * Moves a driving path over to the right-hand side of the road (the way traffic runs), so the rookie
 * does not meet the town's cars head on. The last point, the place it is going, stays where it is.
 */
function keepRight(path: Vec3[], by = 1.6): Vec3[] {
  const unit = (a: Vec3, b: Vec3) => {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const l = Math.hypot(dx, dz) || 1;
    // The right-hand side of a car heading (dx, dz) is (-dz, dx).
    return { x: -dz / l, z: dx / l };
  };
  return path.map((p, i) => {
    const next = path[i + 1];
    if (!next) return p;
    const n2 = unit(p, next);
    const prev = path[i - 1];
    const n1 = prev ? unit(prev, p) : n2;
    const sx = n1.x + n2.x;
    const sz = n1.z + n2.z;
    const sl = Math.hypot(sx, sz) || 1;
    const n = { x: sx / sl, z: sz / sl };
    // At a corner the bisector needs to be longer to keep the same distance from both legs.
    const k = by / Math.max(0.6, n.x * n2.x + n.z * n2.z);
    return { ...p, x: p.x + n.x * k, z: p.z + n.z * k };
  });
}

/** Road cells (2 m) a car can use, per level: inside a road strip (cells by the kerb cost more). */
const CELL = 2;
const roadGrids = new WeakMap<object, { x0: number; z0: number; nx: number; nz: number; ok: Uint8Array }>();

function roadGrid(level: World['level']) {
  const had = roadGrids.get(level);
  if (had) return had;
  const b = level.bounds;
  const x0 = b.minX;
  const z0 = b.minZ;
  const nx = Math.ceil((b.maxX - b.minX) / CELL);
  const nz = Math.ceil((b.maxZ - b.minZ) / CELL);
  const ok = new Uint8Array(nx * nz);
  for (const s of level.surfaces ?? []) {
    if (s.kind !== 'road') continue;
    const a = s.area;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < nz; j++) {
        const x = x0 + (i + 0.5) * CELL;
        const z = z0 + (j + 0.5) * CELL;
        if (x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ) ok[i + j * nx] = 1;
      }
  }
  const g = { x0, z0, nx, nz, ok };
  roadGrids.set(level, g);
  return g;
}

/**
 * The way along the roads from `from` to the road spot nearest `to` (cell centres, with straight
 * runs merged). Off the road map entirely, it is just the straight line.
 */
export function roadPath(level: World['level'], from: Vec3, to: Vec3): Vec3[] {
  const g = roadGrid(level);
  const cellOf = (p: { x: number; z: number }) => {
    const i = Math.floor((p.x - g.x0) / CELL);
    const j = Math.floor((p.z - g.z0) / CELL);
    return i >= 0 && j >= 0 && i < g.nx && j < g.nz ? i + j * g.nx : -1;
  };
  const centre = (c: number) => ({
    x: g.x0 + ((c % g.nx) + 0.5) * CELL,
    y: 0,
    z: g.z0 + (Math.floor(c / g.nx) + 0.5) * CELL,
  });
  const nearest = (p: { x: number; z: number }) => {
    let best = -1;
    let bd = Infinity;
    for (let c = 0; c < g.ok.length; c++) {
      if (!g.ok[c]) continue;
      const q = centre(c);
      const d = (q.x - p.x) ** 2 + (q.z - p.z) ** 2;
      if (d < bd) {
        bd = d;
        best = c;
      }
    }
    return best;
  };
  const start = g.ok[cellOf(from)] ? cellOf(from) : nearest(from);
  const goal = nearest(to);
  if (start < 0 || goal < 0) return [{ ...to }];
  // A cell next to a non-road cell is by the kerb: keep to the middle of the road.
  const kerb = (c: number) => {
    const ci = c % g.nx;
    const cj = Math.floor(c / g.nx);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz || !g.ok[i + j * g.nx]) return true;
      }
    return false;
  };
  // Plain A* over the road cells, 8 neighbours.
  const cost = new Float64Array(g.ok.length).fill(Infinity);
  const prev = new Int32Array(g.ok.length).fill(-1);
  const open: number[] = [start];
  cost[start] = 0;
  const h = (c: number) => {
    const a = centre(c);
    const b = centre(goal);
    return Math.hypot(a.x - b.x, a.z - b.z);
  };
  while (open.length) {
    let k = 0;
    for (let n = 1; n < open.length; n++)
      if (cost[open[n]!]! + h(open[n]!) < cost[open[k]!]! + h(open[k]!)) k = n;
    const c = open.splice(k, 1)[0]!;
    if (c === goal) break;
    const ci = c % g.nx;
    const cj = Math.floor(c / g.nx);
    for (let di = -1; di <= 1; di++)
      for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.nx || j >= g.nz) continue;
        const n = i + j * g.nx;
        if (!g.ok[n]) continue;
        const nc = cost[c]! + (di && dj ? 1.414 : 1) * CELL * (kerb(n) ? 4 : 1);
        if (nc < cost[n]!) {
          if (cost[n] === Infinity) open.push(n);
          cost[n] = nc;
          prev[n] = c;
        }
      }
  }
  if (prev[goal]! < 0 && goal !== start) return [{ ...to }];
  const cells: number[] = [];
  for (let c = goal; c >= 0; c = prev[c]!) {
    cells.push(c);
    if (c === start) break;
  }
  cells.reverse();
  // Keep only the corners.
  const out: Vec3[] = [];
  for (let n = 0; n < cells.length; n++) {
    const a = cells[n - 1];
    const b = cells[n]!;
    const c = cells[n + 1];
    if (a === undefined || c === undefined || b - a !== c - b) out.push(centre(b));
  }
  return out;
}
