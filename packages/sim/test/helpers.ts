import { IncidentSchema, loadLevel } from '@ci/shared';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { expect } from 'vitest';
import {
  CHEST_Y,
  createWorld,
  emptyInput,
  step,
  type PlayerInput,
  type World,
  type WorldOpts,
} from '../src/index';
import { sceneChoices } from '../src/scene';

export const level = loadLevel(levelJson);
/** The traffic stop as it plays: every driver has a conversation of their own. */
export const stopWithScenes = IncidentSchema.parse(incidentJson);
/** The tests' bench: the same stop with nothing scripted, so a test decides who says what. */
export const incident: typeof stopWithScenes = { ...stopWithScenes, scenes: undefined };

export function makeWorld(opts: Partial<WorldOpts> = {}): World {
  return createWorld(level, incident, { seed: 1, driverMode: 'comply', ...opts });
}

/** The same bench as one of the case calls, whose people still have small talk to check in on. */
export function makeCaseWorld(opts: Partial<WorldOpts> = {}, id = 'case-union-party'): World {
  const w = makeWorld(opts);
  w.incident = { ...w.incident, id };
  return w;
}

/** Advance `seconds` of sim time feeding the same input every tick. */
export function run(world: World, seconds: number, input: Partial<PlayerInput> = {}): void {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) step(world, { ...emptyInput(world), ...input });
}

/** Yaw/pitch that point the officer's chest camera at the driver's chest. */
export function aimAtDriver(world: World): { yaw: number; pitch: number } {
  const o = world.officer;
  const d = world.driver;
  const dx = d.pos.x - o.pos.x;
  const dz = d.pos.z - o.pos.z;
  const h = Math.hypot(dx, dz);
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(CHEST_Y - 1.38, h) };
}

/** An officer who takes the first thing there is to say whenever a scene leaves it to them. */
export const answering = (w: World): Partial<PlayerInput> => {
  const open = sceneChoices(w)[0];
  return { yaw: w.officer.yaw, pitch: 0, ...(open ? { ask: open.id } : {}) };
};

/** Runs ticks until `pred` holds or `maxSeconds` pass. Returns whether it held. */
export function runUntil(
  world: World,
  pred: (w: World) => boolean,
  maxSeconds: number,
  input: (w: World) => Partial<PlayerInput> = () => ({}),
): boolean {
  const n = Math.round(maxSeconds * 30);
  for (let i = 0; i < n; i++) {
    if (pred(world)) return true;
    step(world, { ...emptyInput(world), ...input(world) });
  }
  return pred(world);
}

/** Driver out of the car with the reach beat fired now; returns once he is in `state`. */
export function driverReady(
  intent: 'fight' | 'comply' | 'flee',
  state: 'armed' | 'holding',
  opts: Partial<WorldOpts> = {},
): World {
  const w = makeWorld({ driverMode: intent, ...opts });
  w.officer.pos = { x: -2.6, y: 0, z: 3.5 };
  w.driver.exitAt = 0;
  runUntil(w, (x) => x.driver.state === 'standing', 5);
  w.driver.beatAt = w.t;
  expect(runUntil(w, (x) => x.driver.state === state, 4)).toBe(true);
  return w;
}

/** Aims for 0.6 s, then pulls the trigger once. */
export function aimAndFire(w: World, weapon: 1 | 2 = 1): void {
  for (let i = 0; i < 18; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon });
  step(w, { ...emptyInput(w), ...aimAtDriver(w), aim: true, weapon, fire: true });
}

/**
 * Like `aimAndFire(w, 2)`, but a taser that only half lands (one probe misses, Dec 19) is reloaded and
 * fired again, so a test that needs him on the ground gets him there whatever the dice say. True when the first shot
 * was clean (a test about the body on the ground can skip the seeds where it was not).
 */
export function taseHim(w: World): boolean {
  for (let i = 0; i < 6; i++) {
    aimAndFire(w, 2);
    if (w.driver.state === 'tased') return i === 0;
    w.officer.taser = 1;
    w.officer.taserLink = -1;
    w.officer.nextShot = 0;
    run(w, 1.2);
  }
  return false;
}

/**
 * Lets what was just said be heard: runs `atLeast` seconds, then on until nobody at the scene is
 * mid-line and nothing is waiting its turn (lines take as long as their recording, and an answer
 * starts when the question ends). `radio` waits for the radio to go quiet as well.
 */
export function heard(world: World, atLeast = 0, radio = false, max = 40): void {
  run(world, atLeast);
  const f = world.floor;
  runUntil(
    world,
    (w) =>
      w.t >= f.freeAt.talk &&
      (!radio || w.t >= f.freeAt.radio) &&
      !f.waiting.some((x) => radio || x.lane === 'talk') &&
      Object.keys(f.held).length === 0,
    max,
  );
}
