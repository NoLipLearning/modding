import { inWorks } from './roadwork';
import { BACKUP_HINT, makeBrain } from './brain';
import { CHEST_Y } from './skeleton';
import { dist2d, wrapAngle, type CommandId, type Vec3 } from '@ci/shared';
import { shutDoorCrossing } from './doors';
import { ambushAt, doorToWatch } from './driver/headedOff';
import { openDoors } from './walk';
import { doorToHold } from './stickyDoors';
import { copBarks, type CopBarks } from './copBarks';
import { canCuff, canTakedown } from './interactions';
import { officerSay, radio } from './mission';
import { hasMod } from './modifiers';
import { findPath, walkable } from './nav';
import { eyeOf } from './player';
import { pointAt } from './points';
import { above, lineOfSight } from './raycast';
import { carBlocked, newCar } from './vehicle';
import { backupRescue, REVIVE_REACH } from './officerDown';
import type { Officer, PlayerInput, Vehicle, World } from './types';

/**
 * Backup: calling for it on the radio sends Unit 14, an AI officer. He drives up in a patrol car
 * with the lights on (or walks in where no car fits, like an apartment hallway), then helps on
 * scene: he covers the suspect, gives orders when you go quiet, cuffs a suspect who is down or
 * kneeling while you cover, tackles one who runs past him, and shoots only at a deadly threat.
 *
 * He is an ordinary officer in `world.officers` whose input comes from `backupInput` instead of a
 * player, so every rule (moving, shooting, cuffing, orders, being shot) is the same for him. It is
 * worked out inside the tick from the world alone, so co-op players all see the same backup.
 */

/** Call sign of the backup unit. */
export const BACKUP_NAME = 'Unit 14';
/** Id of the backup's patrol car in `world.cars`. */
export const BACKUP_CAR = 'backup';
/** Seconds from the radio call to backup pulling up. */
export const BACKUP_ETA = 12;
const DRIVE_SPEED = 13;
const BRAKE_DECEL = 5;

/** A backup unit dispatched to this call. */
export type BackupCall = {
  /** When it was called. */
  calledAt: number;
  /** When it should be on scene. */
  dueAt: number;
  /** In the world yet (driving in or walking in). */
  spawned: boolean;
  /** The road in, worked out once when called (null: he walks in). Missing until planned. */
  lane?: Lane | null;
};

/** What the backup officer is up to (kept on his `Officer`, so snapshots carry it). */
export type BackupBrain = {
  phase: 'driving' | 'exiting' | 'onFoot';
  /** Where the car stops, on the way in. */
  stop?: Vec3;
  /** Route around walls to `goal`, and when it was planned. */
  path: Vec3[];
  goal: Vec3 | null;
  pathAt: number;
  /** Which side of the suspect he covers from: 1 or -1 (stays put so he doesn't zig-zag). */
  side: number;
  nextCmdAt: number;
  /** His last order and how many times he has given it in a row (he gives up after two). */
  lastOrder: CommandId | null;
  orderCount: number;
  /** You have given the suspect an order yourself: he follows your lead and backs you up. */
  youOrdered: boolean;
  /** When he last gave an order himself, to tell yours apart. */
  ownCmdAt: number;
  /** What he has remarked on so far (see `copBarks.ts`). */
  barks?: CopBarks;
  spawnedAt: number;
  onSceneAt: number;
  fireToggle: boolean;
  /** Where he means to cover from, and when that was worked out. */
  cover: Vec3 | null;
  coverAt: number;
};

const isAi = (o: Officer) => !!o.ai;
/** Officers played by people (the backup officer doesn't count). */
export const humanOfficers = (w: World) => w.officers.filter((o) => !isAi(o));

/** The player backup covers: the first one still on the call and on their feet (not always seat 1). */
export function leadOfficer(w: World): Officer {
  const humans = humanOfficers(w);
  return (
    humans.find((o) => !o.away && o.alive && !o.down) ??
    humans.find((o) => !o.away && o.alive) ??
    humans.find((o) => !o.away) ??
    w.officers[0]!
  );
}

/** Backup is turned away once a call already has this many officers (matches `MAX_OFFICERS`). */
export const MAX_BACKUP_OFFICERS = 5;

/** The radio call: send backup (or say it's already coming). `quiet`: dispatch has said it another way. */
export function requestBackup(world: World, maxOfficers: number, quiet = false): void {
  if (hasMod(world.opts.mods, 'budget')) {
    // Budget Cuts: the radio call goes out, and nothing comes of it.
    if (!quiet) radio(world, 'Unit 12, copy. Budget cuts: Unit 14 is a rumour. You are the backup.');
    return;
  }
  if (quiet && (world.backup || world.officers.length >= maxOfficers)) return;
  if (world.backup) {
    const left = Math.max(5, Math.round((world.backup.dueAt - world.t) / 5) * 5);
    radio(
      world,
      world.backup.spawned && world.officers.some((o) => o.ai && o.ai.phase === 'onFoot')
        ? `Unit 12, ${BACKUP_NAME} is on scene with you.`
        : `Copy, Unit 12. ${BACKUP_NAME} is still en route, about ${left} seconds out.`,
    );
    return;
  }
  if (world.officers.length >= maxOfficers) {
    radio(world, 'Copy, Unit 12. No units available right now. Hold what you have.');
    return;
  }
  world.backup = { calledAt: world.t, dueAt: world.t + BACKUP_ETA, spawned: false };
  if (!quiet) radio(world, `Copy, Unit 12. ${BACKUP_NAME} is en route to you, about twenty seconds out.`);
}

/** Where the backup car drives in from and where it stops. */
export type Lane = { start: Vec3; stop: Vec3; yaw: number; length: number };

/** The scene's anchor: the player's own patrol car if there is one, else where the call started. */
function anchorOf(world: World): Vec3 {
  const car = world.cars.find((c) => c.police && !c.ai && c.id !== BACKUP_CAR);
  if (car) return { ...car.pos };
  const p = pointAt(world, 'patrolCar') ?? world.level.props.find((x) => x.id === 'patrol')?.pos;
  if (p) return { ...p };
  const start = pointAt(world, world.incident.roles.officer?.start ?? 'playerStart');
  return start ? { ...start } : { ...world.officers[0]!.pos };
}

function anchorYaw(world: World): number | null {
  const car = world.cars.find((c) => c.police && !c.ai && c.id !== BACKUP_CAR);
  if (car) return car.yaw;
  const prop = world.level.props.find((x) => x.id === 'patrol');
  return prop ? (prop.rotY ?? 0) : null;
}

function people(world: World): Vec3[] {
  const out = world.officers.map((o) => o.pos);
  if (!world.driver.escaped) out.push(world.driver.pos);
  for (const c of world.civilians) if (c.state !== 'gone') out.push(c.pos);
  return out;
}

/** Distance from p to the segment a-b, on the ground. */
function segDist(p: Vec3, a: Vec3, b: Vec3): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const l2 = dx * dx + dz * dz;
  const t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)) : 0;
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

/**
 * A straight run in for the backup car: it stops near the scene (ideally behind your car, facing
 * the same way) after driving at least 25 m on clear ground, without passing anyone. Null when
 * no car fits (small interior maps), so backup walks in instead.
 */
export function planLane(
  world: World,
  near?: Vec3,
  /** Something bigger than a car: half its width and length. It stops further back. */
  half?: { x: number; z: number },
): Lane | null {
  // Given `near` (the patient, for the ambulance), park close to it instead of behind your car.
  const anchor = near ? { ...near, y: 0 } : anchorOf(world);
  const ay = near ? null : anchorYaw(world);
  const yaws = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
  if (ay !== null) yaws.unshift(ay);
  const who = people(world);
  const d = world.driver.pos;
  const probe = newCar('probe', anchor, 0);
  if (half) probe.half = half;
  const nose = half ? half.z - 2.4 : 0;
  const big = !!half && nose > 1;
  const fits = (p: Vec3, yaw: number) => {
    probe.pos = { ...p };
    probe.yaw = yaw;
    return !carBlocked(world, probe) && !inWorks(world.roadwork, p, 3);
  };
  let best: (Lane & { score: number }) | null = null;
  for (const yaw of yaws) {
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    for (const back of near
      ? big
        ? [7, 9, 11, 14].map((b) => b + nose)
        : half
          ? // (The last two: off the foot of a pier, say, too narrow to get past it.)
            [5.5, 7, 9, 12, 20, 28]
          : [5, 7, 9, 12]
      : [8, 11, 14, 18])
      for (const side of [0, 2.5, -2.5, 4.5, -4.5]) {
        const stop = {
          x: anchor.x - fx * back + fz * side,
          y: 0,
          z: anchor.z - fz * back - fx * side,
        };
        if (!fits(stop, yaw)) continue;
        // Don't park closer to the suspect than your own car is, or on top of anyone.
        if (!near && dist2d(stop, d) < Math.min(8, dist2d(anchor, d))) continue;
        if (who.some((p) => dist2d(p, stop) < 3.5 + nose)) continue;
        let length = 0;
        for (let l = 1; l <= 70; l++) {
          if (!fits({ x: stop.x - fx * l, y: 0, z: stop.z - fz * l }, yaw)) break;
          length = l;
        }
        if (length < 25) continue;
        const start = { x: stop.x - fx * length, y: 0, z: stop.z - fz * length };
        if (who.some((p) => segDist(p, start, stop) < 2.6)) continue;
        const score =
          Math.min(length, 55) * 0.1 -
          Math.abs(back - (big ? 9 + nose : near ? 6 : 10)) * 0.3 -
          Math.abs(side) * 0.4 +
          (ay !== null && yaw === ay ? 3 : 0);
        if (best && score <= best.score) continue;
        const walk = near ? wayRound(world, { ...stop, x: stop.x - fx * (2.4 + nose + 1), z: stop.z - fz * (2.4 + nose + 1) }, anchor) : 0; // prettier-ignore
        const shut = walk >= 100 || (near && half && !roomPast(world, stop, yaw, half));
        const all = score - (shut ? 30 : walk * 0.15);
        if (!best || all > best.score) best = { start, stop, yaw, length, score: all };
      }
  }
  if (!best) return null;
  const { score: _s, ...lane } = best;
  return lane;
}

/** How far (along the walk) from the scene help appears when it comes in on foot. */
export const WALK_IN_NEAR = 12;

/**
 * Where help walks in from when no car fits. Given `toward` (the scene), it is a spot on the way in
 * from the building's entrance, about WALK_IN_NEAR metres short of the scene: playtesters saw medics
 * appear at the far door and spend ages walking, which felt slow rather than urgent. Without a path
 * it falls back to the way in itself, else where you came in.
 */
export function walkInPoint(world: World, toward?: Vec3): Vec3 {
  let door: Vec3 | null = null;
  for (const name of ['hallExit', 'streetExit'])
    if (!door && pointAt(world, name)) door = { ...pointAt(world, name)! };
  if (!door) return outOfSight(world, toward ?? anchorOf(world)) ?? anchorOf(world);
  if (!toward) return door;
  const path = findPath(world.level, door, toward);
  if (!path?.length) return door;
  let pts = [door, ...path];
  // Never past a shut door: the crew should knock (or wait at a locked one), not appear inside.
  for (let i = 1; i < pts.length; i++) {
    const cut = shutDoorCrossing(world, pts[i - 1]!, pts[i]!);
    if (cut === null) continue;
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = dist2d(a, b);
    const f = d > 0 ? Math.max(0, cut - 1.2 / d) : 0;
    pts = [...pts.slice(0, i), { x: a.x + (b.x - a.x) * f, y: 0, z: a.z + (b.z - a.z) * f }];
    break;
  }
  // Walk back from the scene end of the path until WALK_IN_NEAR metres have been covered, and on from there until
  // nobody sees them turn up: in the data center they came out of thin air five metres off.
  let near: Vec3 | null = null;
  let gone = 0;
  let next = WALK_IN_NEAR;
  for (let i = pts.length - 1; i > 0; i--) {
    const a = pts[i]!;
    const b = pts[i - 1]!;
    const d = dist2d(a, b);
    for (; next <= gone + d; next += 1) {
      const f = (next - gone) / d;
      const p = { x: a.x + (b.x - a.x) * f, y: 0, z: a.z + (b.z - a.z) * f };
      near ??= p;
      if (!inSight(world, p, 25)) return p;
    }
    gone += d;
  }
  // In view all the way: through the door, then, unless that is a very long walk.
  return near && gone > WALK_IN_NEAR * 3 ? near : door;
}

/** A place with no way in on the map: the nearest spot to come from (or leave by) that nobody is looking at. */
function outOfSight(world: World, by: Vec3): Vec3 | null {
  const b = world.level.bounds;
  const spots: { p: Vec3; d: number }[] = [];
  for (let x = by.x - 27; x <= by.x + 27; x += 3)
    for (let z = by.z - 27; z <= by.z + 27; z += 3) {
      const p = { x, y: 0, z };
      const d = dist2d(p, by);
      if (d < WALK_IN_NEAR || x < b.minX + 1 || x > b.maxX - 1 || z < b.minZ + 1 || z > b.maxZ - 1) continue;
      if (walkable(world.level, p, p)) spots.push({ p, d });
    }
  spots.sort((m, n) => m.d - n.d);
  let looks = 0;
  for (const { p } of spots) {
    if (inSight(world, p, 60)) continue;
    if (++looks > 8) return null;
    if (findPath(world.level, p, by)?.length) return p;
  }
  return null;
}

/** Any officer can see something as tall as an ambulance there (`within`: this near to where they look, rad). */
export const inSight = (world: World, p: Vec3, far: number, within = Math.PI): boolean =>
  world.officers.some(
    (o) =>
      o.alive &&
      !o.away &&
      dist2d(o.pos, p) < far &&
      Math.abs(wrapAngle(Math.atan2(o.pos.x - p.x, o.pos.z - p.z) - o.yaw)) < within &&
      [0.8, 2].some((y) => lineOfSight(world, eyeOf(o), { x: p.x, y: p.y + y, z: p.z })),
  );

/** Room beside it, on one side or the other, for a stretcher from its back doors to the front. */
function roomPast(world: World, stop: Vec3, yaw: number, half: { x: number; z: number }): boolean {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return [1, -1].some((side) => {
    for (let z = -half.z; z <= half.z; z += 0.5)
      for (const out of [0.3, 0.8]) {
        const x = side * (half.x + out);
        const p = { x: stop.x + x * c + z * s, z: stop.z - x * s + z * c };
        if (!walkable(world.level, p, p)) return false;
      }
    return true;
  });
}

/** How much further it is on foot than straight across: a rail or a wall in between, up to all the way round. */
function wayRound(world: World, from: Vec3, to: Vec3): number {
  const way = findPath(world.level, from, to);
  if (!way?.length) return 100;
  let far = 0;
  let at = from;
  for (const p of way) {
    far += dist2d(at, p);
    at = p;
  }
  // The way ends as near as it can get.
  far += dist2d(at, to) > 1.5 ? 100 : 0;
  return Math.max(0, far - dist2d(from, to) - 3);
}

function newBrain(world: World, phase: BackupBrain['phase']): BackupBrain {
  return {
    phase,
    path: [],
    goal: null,
    pathAt: -99,
    side: 1,
    nextCmdAt: world.t + 3,
    lastOrder: null,
    orderCount: 0,
    youOrdered: false,
    ownCmdAt: -99,
    spawnedAt: world.t,
    onSceneAt: -1,
    fireToggle: false,
    cover: null,
    coverAt: -99,
  };
}

/**
 * Brings the backup unit in when it's due: the car appears down the road just long enough before
 * the ETA to drive up, or the officer appears at the way in. `makeOfficer` builds a fresh officer
 * at a point; `seat` is called with the new officer's index once he is in `world.officers`.
 */
export function updateBackupArrival(world: World, makeOfficer: (at: Vec3) => Officer): void {
  const b = world.backup;
  if (!b || b.spawned || world.mission.ended) return;
  if (b.lane === undefined) b.lane = planLane(world);
  const lane = b.lane;
  const travel = lane ? lane.length / (DRIVE_SPEED * 0.8) + 2 : 0;
  if (world.t < b.dueAt - travel) return;
  b.spawned = true;
  if (lane) {
    const car = newCar(BACKUP_CAR, lane.start, lane.yaw);
    car.lights = true;
    car.siren = true;
    const o = makeOfficer(car.pos);
    o.name = BACKUP_NAME;
    o.ai = { ...newBrain(world, 'driving'), stop: lane.stop };
    o.brain = makeBrain(world.seed, 'backup', BACKUP_HINT);
    o.seated = true;
    world.officers.push(o);
    car.seats[0] = world.officers.length - 1;
    world.cars.push(car);
  } else {
    const o = makeOfficer(walkInPoint(world, anchorOf(world)));
    o.name = BACKUP_NAME;
    o.ai = newBrain(world, 'onFoot');
    o.brain = makeBrain(world.seed, 'backup', BACKUP_HINT);
    o.fl = true;
    world.officers.push(o);
  }
}

function idle(o: Officer): PlayerInput {
  return {
    move: { x: 0, z: 0 },
    yaw: o.yaw,
    pitch: o.pitch,
    sprint: false,
    crouchToggle: false,
    aim: false,
    fire: false,
    reload: false,
    flashlightToggle: false,
    interact: false,
    aid: false,
    clear: false,
  };
}

const yawTo = (from: Vec3, to: Vec3) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

/** A press of the use key: down on one tick, up on the next. */
function press(o: Officer, input: PlayerInput): void {
  input.interact = !o.lastInteract;
}

function drive(world: World, o: Officer, brain: BackupBrain, car: Vehicle | undefined): PlayerInput {
  const input = idle(o);
  if (!car || !brain.stop) {
    brain.phase = 'exiting';
    return input;
  }
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const left = (brain.stop.x - car.pos.x) * fx + (brain.stop.z - car.pos.z) * fz;
  const want = left > 0.3 ? Math.min(DRIVE_SPEED, Math.sqrt(2 * BRAKE_DECEL * left)) : 0;
  input.move.z = Math.max(-1, Math.min(1, (want - car.speed) * 0.7));
  if (want === 0 && car.speed > 0.2) input.move.z = -1;
  input.yaw = car.yaw + Math.PI;
  // Stopped (or stuck behind something for a while): out of the car.
  const stuck = world.t - brain.spawnedAt > 25;
  if ((left <= 0.3 && Math.abs(car.speed) < 0.3) || stuck) {
    input.move.z = 0;
    car.siren = false;
    brain.phase = 'exiting';
  }
  return input;
}

/** Where to stand to cover the suspect: off to one side of you, so you're never in his line of fire. */
function coverSpot(world: World, brain: BackupBrain): Vec3 {
  if (brain.cover && world.t - brain.coverAt < 1) return brain.cover;
  brain.coverAt = world.t;
  brain.cover = pickCover(world, brain);
  return brain.cover;
}

function pickCover(world: World, brain: BackupBrain): Vec3 {
  const d = world.driver.pos;
  const me = leadOfficer(world);
  const toMe = Math.atan2(me.pos.x - d.x, me.pos.z - d.z);
  const r = Math.max(4, Math.min(7, dist2d(me.pos, d)));
  const eye = { x: d.x, y: world.driver.state === 'in_car' ? 1.0 : 1.3, z: d.z };
  const tries: { p: Vec3; side: number }[] = [];
  for (const a of [0.9, 0.6, 1.3])
    for (const side of [brain.side, -brain.side])
      for (const rr of [r, r - 1.5])
        tries.push({
          p: { x: d.x + Math.sin(toMe + side * a) * rr, y: 0, z: d.z + Math.cos(toMe + side * a) * rr },
          side,
        });
  // Somewhere he can stand, clear of you, that sees the suspect; else just somewhere clear of you.
  const stand = (p: Vec3) => walkable(world.level, p, p) && dist2d(p, me.pos) > 2;
  const pick =
    tries.find((x) => stand(x.p) && lineOfSight(world, above(world, x.p, 1.35), eye)) ??
    tries.find((x) => stand(x.p));
  if (!pick) return { ...world.officers.find((o) => o.ai)!.pos };
  brain.side = pick.side;
  return pick.p;
}

/** Walks toward `goal` (around walls) while facing `face`. */
function moveTo(
  world: World,
  o: Officer,
  brain: BackupBrain,
  input: PlayerInput,
  goal: Vec3,
  stopAt: number,
): void {
  const far = dist2d(o.pos, goal);
  if (far <= stopAt) {
    brain.path = [];
    return;
  }
  const moved = !brain.goal || dist2d(brain.goal, goal) > 1;
  if (moved || world.t - brain.pathAt > 1.5 || !brain.path.length) {
    brain.goal = { ...goal };
    brain.pathAt = world.t;
    brain.path = walkable(world.level, o.pos, goal)
      ? [{ ...goal }]
      : (findPath(world.level, o.pos, goal) ?? [{ ...goal }]);
  }
  while (brain.path.length > 1 && dist2d(o.pos, brain.path[0]!) < 0.5) brain.path.shift();
  const next = brain.path[0]!;
  // A shut door in his way: he opens it. A locked one stays shut.
  if (shutDoorCrossing(world, o.pos, next) !== null) openDoors(world, o.pos);
  const dx = next.x - o.pos.x;
  const dz = next.z - o.pos.z;
  const l = Math.hypot(dx, dz) || 1;
  const sy = Math.sin(input.yaw);
  const cy = Math.cos(input.yaw);
  // World direction into the officer's own frame: forward (-sin, -cos), right (cos, -sin).
  input.move.z = (dx * -sy + dz * -cy) / l;
  input.move.x = (dx * cy + dz * -sy) / l;
  // Hurry when far and not covering with the gun up.
  input.sprint = far > 9 && !input.aim && input.move.z > 0.7;
}

/** An order to give right now, if the suspect needs one. */
function orderFor(world: World): CommandId | null {
  const d = world.driver;
  switch (d.state) {
    case 'armed':
      return 'drop';
    case 'standing':
    case 'holding':
    case 'reaching':
      return 'hands';
    case 'hands_up':
      return d.handsBehind ? null : 'knees';
    case 'kneeling':
      return d.handsBehind ? null : 'behind';
    case 'flee':
      return 'stop';
    default:
      return null;
  }
}

function driverShotRecently(world: World, s: number): boolean {
  for (let k = world.events.length - 1; k >= 0; k--) {
    const e = world.events[k]!;
    if (world.t - e.t > s) return false;
    if (e.type === 'shot' && e.by === 'driver') return true;
  }
  return false;
}

/** True when nothing but the suspect is in the way of a shot at him. */
function clearShot(world: World, o: Officer): boolean {
  const eye = eyeOf(o);
  const d = world.driver.pos;
  if (!lineOfSight(world, eye, above(world, d, CHEST_Y))) return false;
  const people = [
    ...world.officers.filter((x) => x !== o && x.alive).map((x) => x.pos),
    ...world.civilians.filter((c) => c.state !== 'gone' && c.state !== 'down').map((c) => c.pos),
  ];
  return !people.some((p) => segDist(p, o.pos, d) < 1 && dist2d(p, o.pos) < dist2d(d, o.pos));
}

/** One tick of the backup officer's thinking: the input he "presses". Run while acting as him. */
export function backupInput(world: World, o: Officer): PlayerInput {
  const brain = o.ai!;
  if (!o.alive) return idle(o);
  const car = world.cars.find((c) => c.id === BACKUP_CAR);
  if (brain.phase === 'driving') return drive(world, o, brain, car);
  if (brain.phase === 'exiting') {
    const input = idle(o);
    if (!o.seated) {
      brain.phase = 'onFoot';
      return input;
    }
    if (car && Math.abs(car.speed) > 1) {
      input.move.z = -1;
      return input;
    }
    press(o, input);
    return input;
  }

  const input = idle(o);
  const d = world.driver;
  const dist = dist2d(o.pos, d.pos);
  const me = leadOfficer(world);
  if (brain.onSceneAt < 0 && (dist < 14 || world.t - brain.spawnedAt > 6)) {
    brain.onSceneAt = world.t;
    const busy = d.state !== 'cuffed' && d.state !== 'down' && !d.escaped;
    officerSay(
      world,
      busy ? `${BACKUP_NAME}, on scene. I've got cover, go ahead.` : `${BACKUP_NAME}, on scene.`,
    );
  }
  copBarks(world, o, brain);
  // He can't see somebody who is hiding either.
  if (d.escaped || d.hide?.phase === 'down') {
    moveTo(world, o, brain, input, me.pos, 3);
    return input;
  }
  // A player on the ground comes first, unless somebody is still armed: he gets one of you up, once.
  const fallen = backupRescue(world);
  if (fallen && !(d.gunOut || (d.knifeOut && d.state === 'armed'))) {
    input.yaw = yawTo(o.pos, fallen.pos);
    if (dist2d(o.pos, fallen.pos) < REVIVE_REACH - 0.3) input.interact = true;
    else moveTo(world, o, brain, input, fallen.pos, REVIVE_REACH - 0.5);
    return input;
  }
  const chest = { x: d.pos.x, y: d.state === 'prone' || d.state === 'down' ? 0.3 : CHEST_Y, z: d.pos.z };
  const eye = eyeOf(o);
  input.yaw = yawTo(o.pos, d.pos);
  input.pitch = Math.atan2(chest.y - eye.y, Math.max(0.5, dist));

  const done = d.state === 'cuffed' || d.state === 'down';
  const watch = doorToWatch(world, leadOfficer(world).pos);
  const hold = doorToHold(world) ?? (watch && { at: watch });
  const threat = d.gunOut || (d.knifeOut && d.state === 'armed');
  const meCuffing = humanOfficers(world).some(
    (x) => x.cuffProg > 0 || (x.alive && dist2d(x.pos, d.pos) < 1.6),
  );
  const cuffable =
    d.state === 'prone' ||
    d.state === 'kneeling' ||
    (d.state === 'hands_up' && d.handsBehind) ||
    d.state === 'struggling' ||
    (d.state === 'tased' && d.t > 1);

  if (threat) {
    // Gun up on a deadly threat; shoot only when he is shooting, or a knife is closing on someone.
    input.weapon = 1;
    input.aim = true;
    const knifeClose =
      d.knifeOut && world.officers.some((x) => x.alive && dist2d(x.pos, d.pos) < 3.5) && d.state === 'armed';
    // A gun only in his hand leaves you room to talk him into dropping it; once he fires, he's answered.
    const shooting = d.gunOut && d.state === 'armed' && driverShotRecently(world, 3);
    if ((shooting || knifeClose) && dist < 30 && clearShot(world, o)) {
      if (o.ammo <= 0) input.reload = true;
      else {
        brain.fireToggle = !brain.fireToggle;
        input.fire = brain.fireToggle;
      }
    }
    moveTo(world, o, brain, input, coverSpot(world, brain), 1);
  } else if (cuffable && !meCuffing && d.t > 1.2) {
    // You cover, he cuffs.
    input.weapon = 0;
    if (dist < 1.5 && canCuff(world)) {
      input.interact = true;
      input.move = { x: 0, z: 0 };
    } else moveTo(world, o, brain, input, d.pos, canCuff(world) ? 1.3 : 0.6);
  } else if (d.state === 'flee' && ambushAt(world, o.pos)) {
    // He is coming out of this very door: stand still and let him.
    input.weapon = 0;
  } else if (d.state === 'flee') {
    input.weapon = 0;
    moveTo(world, o, brain, input, d.pos, 0.8);
    input.sprint = true;
    if (dist < 1.6 && canTakedown(world)) press(o, input);
  } else if (done) {
    input.weapon = 0;
    moveTo(world, o, brain, input, d.pos, 2.6);
  } else if (hold) {
    // You go in and talk; he has the door.
    input.weapon = 0;
    moveTo(world, o, brain, input, hold.at, 0.35);
  } else {
    // Cover: pistol out at low ready, from off to your side.
    input.weapon = 1;
    input.aim = d.state === 'reaching' || d.state === 'holding' || d.state === 'exiting';
    moveTo(world, o, brain, input, coverSpot(world, brain), 1);
  }

  // Orders: he follows your lead. Only after you've given orders yourself (so he doesn't shout over
  // a calm talk-down), or at a weapon; only when you've gone quiet; never the same one over and over.
  const yours = d.lastCmd > brain.ownCmdAt + 0.01 ? d.lastCmd : -99;
  if (!brain.youOrdered)
    brain.youOrdered = world.events.some((e) => e.type === 'cmd' && e.group === 'order' && !e.oi);
  const cmd = orderFor(world);
  if (cmd !== brain.lastOrder) brain.orderCount = 0;
  if (
    cmd &&
    (brain.youOrdered || threat) &&
    brain.orderCount < 2 &&
    brain.onSceneAt >= 0 &&
    world.t >= brain.nextCmdAt &&
    world.t - yours > 4 &&
    world.t >= world.mission.cmdReadyAt &&
    dist < 14 &&
    lineOfSight(world, eye, above(world, d.pos, 1.3))
  ) {
    brain.nextCmdAt = world.t + 6;
    brain.ownCmdAt = world.t;
    brain.lastOrder = cmd;
    brain.orderCount += 1;
    input.command = cmd;
  }
  return input;
}
