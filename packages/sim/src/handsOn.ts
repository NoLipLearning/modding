import type { Vec3 } from '@ci/shared';
import { HANDLER, dropPerson } from './bodies';
import { CAR_HIT, onFoot, reel, reeling, type OnFoot } from './carHit';
import { civSay, civUp, setState as setCivState, stungLine } from './civilians/ai';
import { fellOver } from './fireCrew';
import { officerFistsOf } from './fists';
import { officerFalls } from './officerDown';
import { collide } from './player';
import { P } from './ragdoll/body';
import { geometryNow } from './stopCar';
import { POSES } from './skeleton';
import { DT, type Officer, type World } from './types';

/**
 * Hands and pepper spray, the same for everybody who is not a suspect: bystanders, passers-by, medics,
 * firefighters, the K9 handler and partners (Eric, Dec 23: "why don't some systems translate across
 * characters"). Whoever `onFoot` finds can be pushed, punched and sprayed, so a new kind of person needs
 * nothing here but a case in `knockOver`.
 *
 *  - a shove sends them stumbling; shoved again before they have caught their balance, over they go;
 *  - a punch rocks them, and a second one on the trot may floor them;
 *  - spray: hands over their eyes, wandering off blind, into walls, over their own feet.
 *
 * What it does to the game's own suspects is in `fists.ts` and `driver/fight.ts`.
 */
export const HANDS = {
  /** How fast a shove and a punch send them off (m/s): about 1 m and 0.4 m before they stop. */
  shove: 3.4,
  punch: 1.5,
  /** They fight for their balance this long after a shove: shove them again in that time and over they go. */
  wobble: 1.7,
  /** Flat on their back before they start to get up (s). */
  out: 2.4,
  /** How hard they go over backwards (m/s). */
  over: 2.6,
  /** A punch on somebody still off balance floors them this often. */
  floors: 0.5,
} as const;

export const BLIND = {
  /** Seconds before they can see again. */
  secs: 4.5,
  /** How fast they blunder about (m/s). */
  pace: 1.15,
  /** One in so many falls over their own feet on the way. */
  trips: 0.4,
  /** An officer's aim is off for this long, and their feet wander this fast. */
  officer: 4,
  sway: 0.45,
} as const;

/** Between 0 and 1, and the same on every machine: no dice. */
const luck = (id: string, t: number, salt: number): number => {
  let h = Math.imul(Math.round(t * 30) + 1, 2654435761) ^ salt;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** Away from whoever did it. */
const awayFrom = (from: Vec3, p: Vec3): { x: number; z: number } => {
  const dx = p.x - from.x;
  const dz = p.z - from.z;
  const l = Math.hypot(dx, dz);
  return l < 1e-3 ? { x: 0, z: 1 } : { x: dx / l, z: dz / l };
};

/** The bystander behind an `onFoot`, if that is what they are. */
const civOf = (world: World, p: OnFoot) => (p.kind === 'civ' ? world.civilians[p.i] : undefined);

/** On their knees or cowering: nothing to stumble on. */
const low = (world: World, p: OnFoot): boolean => {
  const c = civOf(world, p);
  return c?.state === 'kneel' || c?.state === 'cower';
};

/** Flat on their back as a limp body, unhurt: they get up again. A rioter is out of the round. */
export function knockOver(
  world: World,
  p: OnFoot,
  dir: { x: number; z: number },
  speed: number = HANDS.over,
): void {
  if (world.reels) delete world.reels[p.id];
  const vel = { x: dir.x * speed, y: 0.9, z: dir.z * speed };
  const c = civOf(world, p);
  dropPerson(world, p.id, 'takedown', {
    thrown: { vel, at: P.neck },
    up: c && world.horde ? false : HANDS.out,
  });
  switch (p.kind) {
    case 'civ':
      c!.path = [];
      c!.goal = null;
      c!.phoneOut = false;
      setCivState(world, c!, 'down');
      return;
    case 'walker':
      world.walkers[p.i]!.down = true;
      return;
    case 'medic': {
      const m = world.ems!.medics[p.i]!;
      m.down = true;
      m.pose = POSES.down.slice();
      m.blend = POSES.down.slice();
      return;
    }
    case 'fire':
      return fellOver(world, p.i, HANDS.out);
    case 'handler':
      world.k9!.handler.down = true;
      return;
    case 'officer':
      return officerFalls(world, world.officers[p.i]!, undefined, HANDS.out + 1);
  }
}

/** An officer shoves somebody who is not a suspect. */
export function shoveAway(world: World, by: Officer, p: OnFoot): void {
  const dir = awayFrom(by.pos, p.pos);
  if (reeling(world, p.id) || low(world, p)) return knockOver(world, p, dir);
  reel(world, p.id, dir, HANDS.shove, HANDS.wobble);
  offBalance(world, p, HANDS.wobble);
}

/** An officer's fist lands on somebody who is not a suspect. True when it floors them. */
export function punched(world: World, by: Officer, p: OnFoot): boolean {
  const dir = awayFrom(by.pos, p.pos);
  if (low(world, p) || (reeling(world, p.id) && world.rng.next() < HANDS.floors)) {
    knockOver(world, p, dir);
    if (p.kind !== 'officer')
      world.events.push({
        t: world.t,
        type: 'civilianHit',
        id: p.id,
        zone: 'head',
        dead: false,
        by: 'officer',
        weapon: 'fist',
      });
    return true;
  }
  reel(world, p.id, dir, HANDS.punch);
  offBalance(world, p);
  return false;
}

function offBalance(world: World, p: OnFoot, secs: number = CAR_HIT.reel): void {
  const c = civOf(world, p);
  if (c) c.stagger = secs;
  if (p.kind !== 'officer') return;
  officerFistsOf(world.officers[p.i]!).reel = CAR_HIT.reel;
  world.events.push({ t: world.t, type: 'officerStagger', ...(p.i > 0 ? { oi: p.i } : {}) });
}

/** Pepper spray in the face. False when it has nobody to blind this way (a rioter just drops). */
export function sprayPerson(world: World, id: string, by: 'officer' | 'driver', from: Vec3): boolean {
  const p = onFoot(world).find((q) => q.id === id);
  const c = p && civOf(world, p);
  if (!p || c?.fighter || low(world, p)) return false;
  const again = world.reels?.[id]?.blind;
  const dir = awayFrom(from, p.pos);
  const way = Math.atan2(dir.x, dir.z) + (luck(id, world.t, 1) - 0.5) * 1.6;
  const secs = p.kind === 'officer' ? BLIND.officer : BLIND.secs;
  (world.reels ??= {})[id] = {
    at: again && reeling(world, id) ? world.reels![id]!.at : world.t,
    until: world.t + secs,
    vx: 0,
    vz: 0,
    secs,
    blind: { way, x: p.pos.x, z: p.pos.z, ...(luck(id, world.t, 2) < BLIND.trips ? { trips: true } : {}) },
  };
  if (p.kind === 'officer') {
    officerFistsOf(world.officers[p.i]!).reel = BLIND.officer;
    const oi = world.officers.indexOf(world.officer);
    world.events.push({
      t: world.t,
      type: 'officerHit',
      hp: world.officers[p.i]!.hp,
      by: 'spray',
      at: { x: Math.round(from.x * 100) / 100, z: Math.round(from.z * 100) / 100 },
      ff: oi,
      ...(p.i > 0 ? { oi: p.i } : {}),
    });
    return true;
  }
  world.events.push({ t: world.t, type: 'civilianHit', id, zone: 'head', dead: false, by, weapon: 'spray' });
  if (c) {
    c.path = [];
    c.goal = null;
    c.phoneOut = false;
    c.stagger = BLIND.secs;
    setCivState(world, c, 'idle');
    civSay(world, c, stungLine(world, c, 'spray'), true);
  }
  return true;
}

export const blinded = (world: World, id: string): boolean =>
  !!world.reels?.[id]?.blind && reeling(world, id);

/**
 * One tick of everybody with a face full of pepper spray, after whatever they had meant to do this tick:
 * wherever that took them, they are blundering about instead.
 */
export function stepBlind(world: World): void {
  if (!world.reels) return;
  let up: Map<string, OnFoot> | undefined;
  for (const [id, r] of Object.entries(world.reels)) {
    const b = r.blind;
    if (!b) continue;
    up ??= new Map(onFoot(world).map((q) => [q.id, q]));
    const p = up.get(id);
    if (!p || world.t >= r.until) {
      delete world.reels[id];
      if (p) seesAgain(world, p);
      continue;
    }
    const s = world.t - r.at;
    const officer = p.kind === 'officer';
    // Both hands on the gurney: they stand there and swear.
    const stuck = p.kind === 'medic' && world.ems?.held;
    const way = b.way + Math.sin(s * 1.9 + b.way * 3) * 1.1 + Math.sin(s * 0.8 + b.way) * 0.9;
    // In fits and starts.
    const pace = stuck
      ? 0
      : (officer ? BLIND.sway : BLIND.pace) * (0.55 + 0.45 * Math.sin(s * 3.1 + b.way * 5));
    if (!officer && !stuck && Math.hypot(p.pos.x - b.x, p.pos.z - b.z) < 1) {
      p.pos.x = b.x;
      p.pos.z = b.z;
    }
    const was = { x: p.pos.x, z: p.pos.z };
    const dir = { x: Math.sin(way), z: Math.cos(way) };
    p.pos.x += dir.x * pace * DT;
    p.pos.z += dir.z * pace * DT;
    collide(p.pos, CAR_HIT.person, geometryNow(world).solids, world.level.bounds);
    b.x = p.pos.x;
    b.z = p.pos.z;
    if (officer) continue;
    faceWay(world, p, way);
    const got = (p.pos.x - was.x) * dir.x + (p.pos.z - was.z) * dir.z;
    // Straight into something: they bounce off it onto their back. Or over their own feet, forwards.
    if (pace > 0.5 && s > 0.4 && got < pace * DT * 0.2) knockOver(world, p, { x: -dir.x, z: -dir.z }, 1.8);
    else if (b.trips && s > r.secs * 0.5) knockOver(world, p, dir, 2);
  }
  if (!Object.keys(world.reels).length) delete world.reels;
}

function faceWay(world: World, p: OnFoot, yaw: number): void {
  const who =
    p.kind === 'civ'
      ? world.civilians[p.i]
      : p.kind === 'walker'
        ? world.walkers[p.i]
        : p.kind === 'medic'
          ? world.ems?.medics[p.i]
          : p.kind === 'fire'
            ? world.fireCrew?.men[p.i]
            : p.id === HANDLER
              ? world.k9?.handler
              : undefined;
  // Holding the gurney they go on facing it.
  if (who && !(p.kind === 'medic' && world.ems?.held)) who.yaw = yaw;
}

/** Their eyes clear, and the first thing they see is you. */
function seesAgain(world: World, p: OnFoot): void {
  const c = civOf(world, p);
  if (c) return civUp(world, c);
  if (p.kind !== 'walker') return;
  const { x, z } = world.officer.pos;
  world.walkers[p.i]!.react = { mode: 'flee', delay: 0, t: 5, then: 5, speed: 3.2, from: { x, z } };
}
