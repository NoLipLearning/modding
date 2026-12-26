import type { Vec3 } from '@ci/shared';
import { onFoot } from './carHit';
import { officerForward } from './combat';
import { crittersInFront, scareCritters } from './critters';
import { sprayBlinds } from './driver/fight';
import { burning, douse, putOut, type Fire } from './fires';
import { sprayPerson } from './handsOn';
import { raiseFlag } from './mission';
import { eyeOf } from './player';
import { lineOfSight } from './raycast';
import { HEAD_Y } from './skeleton';
import { trunkCar } from './spikes';
import { runAct } from './stage';
import { asSuspect, suspectAt } from './suspects';
import { DT, type Officer, type PlayerInput, type World } from './types';

/**
 * The fire extinguisher in every cruiser's trunk (Dec 26): something for the third officer to run for while
 * one moves the truck and one sees to the man. It is there whenever something is burning, in any call. It
 * puts out whatever is alight, people too, and anybody else who gets the powder in the face is blind for a
 * while, partners included. It empties. Worked out in the tick from what the players press.
 */
export const EXTINGUISHER = {
  /** Something has to be burning this near for anybody to think of it (m). */
  near: 60,
  /** How far the powder goes, and how wide (m, rad either side). */
  range: 5,
  cone: 0.24,
  /** Seconds of powder in one, and between two puffs. */
  holds: 12,
  every: 0.2,
  /** How much of a fire's heat it takes away in a second. */
  cools: 0.24,
  /** In the face only from this near (m), and nobody again for this long (s). */
  face: 2.8,
  spare: 6,
} as const;

/** An officer with one in their hands. */
export type Extinguisher = {
  left: number;
  /** The use key is still down from taking it. */
  held: boolean;
  /** Powder coming out, and when the next puff is due. */
  on?: true;
  next: number;
  /** Who had it in the face, and when. */
  got?: Record<string, number>;
};

const FLAMES = ['flames', 'flamesLow'];
const people = (w: World) => [w.driver, ...w.extras, ...w.civilians];
/** Somebody on fire. */
export const alight = (p: { stage?: { wear?: readonly string[] } }): boolean =>
  !!p.stage?.wear?.some((x) => FLAMES.includes(x));

/** Something, or somebody, is burning near enough to run for it. */
function wanted(w: World): boolean {
  const o = w.officer.pos;
  const near = (p: { x: number; z: number }) => Math.hypot(p.x - o.x, p.z - o.z) < EXTINGUISHER.near;
  return !!w.fires?.some((f) => burning(f) && near(f)) || people(w).some((p) => alight(p) && near(p.pos));
}
const canTake = (w: World): boolean => {
  const o = w.officer;
  return !o.ext && !o.hose && !o.strip && !o.carry && !o.ai && !!trunkCar(w) && wanted(w);
};

/** The use key at an open trunk. */
export function takeExtinguisher(world: World): boolean {
  if (!canTake(world)) return false;
  const o = world.officer;
  trunkCar(world)!.trunkAt = world.t;
  o.ext = { left: EXTINGUISHER.holds, held: true, next: 0 };
  o.weapon = 0;
  world.events.push({ t: world.t, type: 'extinguisher', phase: 'take' });
  return true;
}

function drop(world: World, o: Officer): void {
  delete o.ext;
  world.events.push({ t: world.t, type: 'extinguisher', phase: 'drop' });
}

/** For the hint bar. */
export function extinguisherHint(w: World): string | null {
  const e = w.officer.ext;
  if (!e) return canTake(w) ? 'F  Take the fire extinguisher' : null;
  if (e.left <= 0) return 'It is empty.   F  Drop it';
  const n = Math.ceil((e.left / EXTINGUISHER.holds) * 10);
  return `FIRE  Spray  ${'■'.repeat(n)}${'□'.repeat(10 - n)}   F  Put it down`;
}

/** Before the officer acts: fire sprays it, use puts it down, and both hands are full meanwhile. */
export function holdExtinguisher(world: World, input: PlayerInput): PlayerInput {
  const o = world.officer;
  const e = o.ext;
  if (!e) return input;
  if (!o.alive || o.away || o.seated) {
    drop(world, o);
    return input;
  }
  if (input.interact && !e.held) {
    drop(world, o);
    o.lastInteract = true;
    return input;
  }
  e.held = input.interact;
  if (input.fire && e.left > 0) e.on = true;
  else delete e.on;
  o.weapon = 0;
  if (e.on) {
    const had = e.left;
    e.left = Math.max(0, e.left - DT);
    cool(world);
    if (world.t >= e.next) puff(world, o, e);
    if (had > 0 && e.left <= 0) world.events.push({ t: world.t, type: 'extinguisher', phase: 'empty' });
  }
  const { weapon: _w, trunkGun: _g, ...rest } = input;
  return {
    ...rest,
    aim: false,
    fire: false,
    reload: false,
    interact: false,
    aid: false,
    shove: false,
    kick: false,
    peek: false,
  };
}

/** How far off `p` is, if the powder reaches it (`wide`: how big it is), or -1. */
function reached(world: World, p: Vec3, wide = 0): number {
  const eye = eyeOf(world.officer);
  const f = officerForward(world);
  const to = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
  const d = Math.hypot(to.x, to.y, to.z);
  if (d < 0.01 || d > EXTINGUISHER.range + wide) return -1;
  const off = Math.acos(Math.max(-1, Math.min(1, (to.x * f.x + to.y * f.y + to.z * f.z) / d)));
  return off <= EXTINGUISHER.cone + Math.atan2(wide, d) ? d : -1;
}

/** The powder on whatever burns. */
function cool(world: World): void {
  for (const f of world.fires ?? []) {
    if (!burning(f) || reached(world, { x: f.x, y: f.y + 0.3, z: f.z }, f.size) < 0) continue;
    if (f.piece) coolPiece(world, f);
    else douse(world, f.x, f.z, EXTINGUISHER.cools * DT);
  }
  for (const p of people(world)) {
    if (!alight(p) || reached(world, { x: p.pos.x, y: 0.5, z: p.pos.z }, 0.7) < 0) continue;
    const who = p === world.driver ? 'driver' : 'id' in p ? String(p.id) : null;
    if (!who) continue;
    for (const x of FLAMES) runAct(world, { who, unwear: x });
    runAct(world, { who, wear: 'smoulder' });
    raiseFlag(world, `${who}Doused`);
  }
}

/** A scene's own fire: its script would put it out in the end, but it need not wait for that. */
function coolPiece(world: World, f: Fire): void {
  const was = f.heat;
  f.heat -= EXTINGUISHER.cools * DT;
  f.steam = Math.max(f.steam, 0.2);
  if (f.heat <= 0.02) {
    runAct(world, { piece: f.piece!, set: 'out' });
    putOut(world, f);
    raiseFlag(world, 'fireOut');
    raiseFlag(world, 'foughtFire');
  } else if (was > 0.55 && f.heat <= 0.55) runAct(world, { piece: f.piece!, set: 'low' });
}

/** One puff of it: the cloud everybody sees, and whoever is standing in the way. */
function puff(world: World, o: Officer, e: Extinguisher): void {
  e.next = world.t + EXTINGUISHER.every;
  const eye = eyeOf(o);
  const f = officerForward(world);
  // (A cloud stops at the ground.)
  const r = f.y < -0.05 ? Math.min(EXTINGUISHER.range, (eye.y - o.pos.y) / -f.y) : EXTINGUISHER.range;
  const b = { x: eye.x + f.x * r, y: eye.y + f.y * r, z: eye.z + f.z * r };
  world.events.push({ t: world.t, type: 'extinguisher', phase: 'puff', a: eye, b });
  scareCritters(world, crittersInFront(world, o, EXTINGUISHER.face, 0.5), o.pos, 7);
  for (const p of onFoot(world)) {
    if (p.kind === 'officer' && world.officers[p.i] === o) continue;
    if (world.t - (e.got?.[p.id] ?? -1e9) < EXTINGUISHER.spare) continue;
    const head = { x: p.pos.x, y: p.pos.y + HEAD_Y, z: p.pos.z };
    const d = reached(world, head, 0.15);
    if (d < 0 || d > EXTINGUISHER.face || !lineOfSight(world, eye, head)) continue;
    (e.got ??= {})[p.id] = world.t;
    if (p.kind !== 'suspect') sprayPerson(world, p.id, 'officer', o.pos);
    // Somebody who was on fire a moment ago has no complaints about powder.
    else if (!suspectAt(world, p.i)!.stage?.wear?.length)
      asSuspect(world, p.i, () => void sprayBlinds(world));
  }
}
