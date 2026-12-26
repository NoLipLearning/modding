import { dist2d } from '@ci/shared';
import { civActive, civSay } from '../civilians/ai';
import { above, lineOfSight } from '../raycast';
import { POSES } from '../skeleton';
import { DT, type World } from '../types';
import { chase, driverSay } from './actions';
import { windingUp, windupReady, windupSeconds } from '../tells';
import { freshLine } from './lines';
import { raiseFlag } from '../mission';
import { HAULED } from './pile';
import { isHeld, PULL, pulledApart, pulledTo, takesAll } from './pull';

/**
 * A fight the officer walks in on (a bar fight's `brawlWith`): the suspect is on the other man,
 * throwing punches, until the officer breaks it up: any order to him, walking right up, the other
 * man leaving, or a few seconds of the officer standing there watching.
 */

/** He stops on his own this long after he first sees the officer. */
const NOTICE_S = 5;
/** He takes in the officer only this close (the street is farther). */
const NOTICE_M = 7;
/** Close enough to pull them apart. */
const SEPARATE_M = 2.5;
/** Arm's length: closer than this and he swings. */
const REACH_M = 0.95;
const PUNCH_S = 0.25;
const TAUNTS = ['Get up! Get up!', 'You done? Huh? You done?', 'Say it again! Say it again!', 'Stay down!'];
const HURT = [
  'Get off me!',
  'Get him off me! Get him off me!',
  'My nose! Ow, my nose!',
  'Okay! Okay! Enough!',
];

/**
 * One tick of the fight: the pose and heading he should take, or null once it's over (and he
 * turns to the officer like any standing suspect).
 */
export function brawl(world: World, dist: number): { pose: number[]; yaw: number } | null {
  const d = world.driver;
  const o = world.officer;
  const c = world.civilians.find((x) => x.id === d.brawl);
  // He notices the officer only once he's close: from the street, the fight goes on.
  if (
    d.brawlSeenAt < 0 &&
    dist < NOTICE_M &&
    lineOfSight(world, above(world, d.pos, 1.6), above(world, o.pos, 1.6))
  )
    d.brawlSeenAt = world.t;
  const over =
    !c ||
    !civActive(c) ||
    c.state === 'walk' ||
    (takesAll(world)
      ? pulledApart(world)
      : !o.alive ||
        d.lastCmd > 0 ||
        dist < SEPARATE_M ||
        (d.brawlSeenAt >= 0 && world.t - d.brawlSeenAt > NOTICE_S));
  if (over) {
    endBrawl(world);
    return null;
  }
  const face = Math.atan2(c.pos.x - d.pos.x, c.pos.z - d.pos.z);
  const drag = pulledTo(world, 'driver');
  if (drag && isHeld(world, 'driver')) {
    const to = { x: drag.x, y: d.pos.y, z: drag.z };
    if (dist2d(to, d.pos) > 0.15) chase(world, to, PULL.speed);
    return { pose: HAULED, yaw: face };
  }
  // The other man is behind an officer: nobody to hit, so he only squares up.
  if (isHeld(world, c.id)) return { pose: POSES.agitated, yaw: face };
  if (dist2d(c.pos, d.pos) > REACH_M) {
    return { pose: POSES.agitated, yaw: chase(world, c.pos, 1.6) };
  }
  d.punchT = Math.max(0, d.punchT - DT);
  d.fireCd -= DT;
  // Plan 16 N3: the fist goes back (a visible wind-up) before every punch.
  if (windupReady(world, d, 'swing', windupSeconds(d), d.fireCd)) {
    d.fireCd = world.rng.range(0.7, 1.4);
    d.punchT = PUNCH_S;
    c.stagger = 0.45;
    world.events.push({ t: world.t, type: 'brawlHit', by: 'driver', id: c.id });
    if (world.rng.next() < 0.35) driverSay(world, world.rng.pick(TAUNTS));
    else if (world.rng.next() < 0.3) civSay(world, c, world.rng.pick(HURT));
  }
  return {
    pose: d.punchT > 0 ? POSES.punch : windingUp(d, 'swing') ? POSES.hookWindR : POSES.agitated,
    yaw: face,
  };
}

/** Broken up: he turns on the officer, and the call's reach beat starts counting. */
export function endBrawl(world: World): void {
  const d = world.driver;
  raiseFlag(world, 'brokenUp');
  d.brawl = null;
  d.punchT = 0;
  d.fireCd = 0;
  const beat = world.incident.beats.find((b) => b.id === 'reach');
  if (beat && !d.beatDone && d.beatAt <= 0)
    d.beatAt = world.t + world.rng.range(beat.after[0], beat.after[1]);
  driverSay(world, freshLine(world, 'agit'), true);
}
