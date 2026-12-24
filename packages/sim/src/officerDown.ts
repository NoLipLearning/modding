import type { Vec3 } from '@ci/shared';
import { dropPerson } from './bodies';
import { endMission } from './mission';
import { P } from './ragdoll/body';
import { DT, type Officer, type PlayerInput, type World } from './types';

/**
 * Officer down (officer down and co-op plan, step O3). An officer whose health runs out is not dead:
 * they are down, on the ground, with a generous clock. A partner holding the use key beside them
 * gets them back on their feet, wounded. Holding it while walking drags them instead. Alone, Unit 14
 * (if called) picks you up once a call. If the clock runs out the officer is out for the rest of the
 * call, and the call ends when no player is left who could still get up.
 *
 * No dice anywhere in here.
 */
/** Seconds on the ground before an officer is out for the call. */
export const DOWN_S = 90;
/** Seconds of holding the use key to get a partner up. */
export const REVIVE_S = 4;
/** How close you must be to help (m). */
export const REVIVE_REACH = 1.8;
/** Health when you get back up. */
export const REVIVE_HP = 40;
/** A dragged officer trails this far behind whoever is pulling (m). */
const DRAG_GAP = 0.95;

export const BACKUP_REVIVE_LINE = 'Unit 14. Up you get. I am not doing your paperwork as well.';

const isDown = (o: Officer) => !!o.down;
/** Flat for a moment, tased or winded: up again on their own, so nothing is over because of it. */
export const upSoon = (o: Officer): boolean => !!(o.down?.tased || o.down?.winded);

const oiTag = (world: World, o: Officer) => {
  const oi = world.officers.indexOf(o);
  return oi > 0 ? { oi } : {};
};

/** What a round or a fist does to an officer it puts down: over backwards, away from it (m/s). No hop: nobody floats. */
const KNOCK = 2;

/** They go limp where they stand, like everybody else. Shot at the wheel, they stay in the seat. */
function goesLimp(world: World, o: Officer, from?: Vec3): void {
  const id = `officer:${world.officers.indexOf(o)}`;
  if (o.seated || world.bodies?.[id]) return;
  const dx = from ? o.pos.x - from.x : 0;
  const dz = from ? o.pos.z - from.z : 0;
  const far = Math.hypot(dx, dz);
  const vel = { x: (dx / far) * KNOCK, y: 0, z: (dz / far) * KNOCK };
  dropPerson(world, id, 'fall', far > 0.01 ? { thrown: { vel, at: P.neck } } : {});
}

/**
 * Health has run out: a player goes down (revivable); the AI backup officer is simply out. `from` is where
 * the blow came from (left out: they just drop, like from blood loss).
 */
export function officerFalls(world: World, o: Officer, from?: Vec3, winded?: number): void {
  goesLimp(world, o, from);
  o.alive = false;
  // Knocked flat, not beaten: up again on their own in a few seconds (a car, see `carHit.ts`).
  if (winded) {
    o.down = { at: world.t, until: world.t + winded, prog: 0, heldAt: -1, winded: true };
    world.events.push({ t: world.t, type: 'officerFell', ...oiTag(world, o) });
    return;
  }
  if (o.ai) return officerOut(world, o);
  o.down = { at: world.t, until: world.t + DOWN_S, prog: 0, heldAt: -1 };
  world.events.push({ t: world.t, type: 'officerFell', ...oiTag(world, o) });
}

/** Out for the rest of the call. The call is lost when no player could still get up. */
function officerOut(world: World, o: Officer): void {
  delete o.down;
  world.events.push({ t: world.t, type: 'officerDown', ...oiTag(world, o) });
  // The AI backup officer doesn't keep the call going for players who are all out.
  // Nor does an officer whose player has dropped out.
  if (!world.officers.some((x) => !x.ai && !x.away && (x.alive || x.down)))
    endMission(world, 5, 'officerDown');
}

/** `by`: whoever got them up; the ambulance crew when missing. */
export function revive(world: World, o: Officer, by?: Officer): void {
  const tased = o.down?.tased || o.down?.winded;
  delete o.down;
  o.alive = true;
  // Tased or winded, not hurt: they keep their own health.
  if (!tased) o.hp = REVIVE_HP;
  o.deathT = 0;
  o.revived = (o.revived ?? 0) + 1;
  // Whoever got them up also stopped the bleeding; the limp or the shaky arm stays (plan O2).
  if (o.wound) {
    o.wound.bleed = 0;
    o.wound.bandage = 0;
  }
  const byIdx = world.officers.indexOf(by ?? o);
  world.events.push({
    t: world.t,
    type: 'officerUp',
    ...(by ? {} : { self: true }),
    by: byIdx,
    ...(by?.ai ? { backup: true } : {}),
    ...(tased ? { winded: true as const } : {}),
    ...oiTag(world, o),
  });
  if (by?.ai) {
    world.backupRevived = true;
    world.events.push({ t: world.t, type: 'radio', text: BACKUP_REVIVE_LINE, from: 'UNIT 14' });
  }
}

/** The downed officer this one could help right now (the nearest in reach), or null. */
export function reviveTarget(world: World, o: Officer = world.officer): Officer | null {
  if (!o.alive || o.seated) return null;
  if (o.ai && world.backupRevived) return null;
  let best: Officer | null = null;
  let bestD = REVIVE_REACH;
  for (const x of world.officers) {
    if (x === o || !isDown(x)) continue;
    const d = Math.hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z);
    if (d < bestD) {
      best = x;
      bestD = d;
    }
  }
  return best;
}

/** The downed player the backup officer should go to (he gets one of you up once a call), or null. */
export function backupRescue(world: World): Officer | null {
  if (world.backupRevived) return null;
  return world.officers.find((x) => !x.ai && isDown(x)) ?? null;
}

/** For the hint bar: what the use key does about a downed partner, or null. */
export function reviveHint(world: World): string | null {
  const t = reviveTarget(world);
  if (!t) return null;
  const name = t.name ?? 'your partner';
  return t.down!.prog > 0 ? `Getting ${name} up… keep holding F` : `Hold F to get ${name} up (walk to drag)`;
}

/** For the HUD of an officer who is down: seconds left, and how far a partner has got (0 to 1). */
export function downInfo(world: World, oi = 0): { left: number; prog: number } | null {
  const d = world.officers[oi]?.down;
  return d ? { left: Math.max(0, d.until - world.t), prog: d.prog } : null;
}

/**
 * The acting officer's part, each tick: on the ground they can give up (the Code 4 key); on their
 * feet, holding use beside a downed partner gets them up, or drags them when walking. Returns true
 * when the use key was spent on a partner, so it does nothing else this tick.
 */
export function updateOfficerDown(world: World, input: PlayerInput): boolean {
  const o = world.officer;
  if (o.down) {
    // Only somebody who is really down can give up. Tased or winded, they are up again in a moment: the
    // key used to end the whole call as "officer down" there.
    if (input.clear && !o.down.tased && !o.down.winded) officerOut(world, o);
    return false;
  }
  if (!input.interact) return false;
  const t = reviveTarget(world, o);
  if (!t) return false;
  const d = t.down!;
  d.heldAt = world.tick;
  const walking = Math.hypot(input.move.x, input.move.z) > 0.2;
  if (walking) {
    // Dragged: they trail behind the puller, and the count starts again when you stop.
    d.prog = 0;
    const dx = t.pos.x - o.pos.x;
    const dz = t.pos.z - o.pos.z;
    const far = Math.hypot(dx, dz);
    if (far > DRAG_GAP) {
      t.pos.x = o.pos.x + (dx / far) * DRAG_GAP;
      t.pos.z = o.pos.z + (dz / far) * DRAG_GAP;
    }
    return true;
  }
  d.prog += DT / REVIVE_S;
  if (d.prog >= 1) revive(world, t, o);
  return true;
}

/** Once a tick, after everyone has acted: clocks run out, and a let-go revive starts over. */
export function updateDowned(world: World): void {
  for (const o of world.officers) {
    const d = o.down;
    if (!d) continue;
    if (d.heldAt !== world.tick) d.prog = 0;
    if ((d.tased || d.winded) && world.t >= d.until) {
      // The cycle is over, or they have their breath back: up on their own feet, health as it was.
      delete o.down;
      o.alive = true;
      world.events.push({
        t: world.t,
        type: 'officerUp',
        by: world.officers.indexOf(o),
        self: true,
        winded: true,
        ...oiTag(world, o),
      });
    } else if (world.t >= d.until && !world.mission.ended) officerOut(world, o);
  }
}

/** A new call: everyone who went down is back on their feet (medical leave is short, and fully paid). */
export function backOnDuty(o: Officer, fullHp: number): void {
  if (o.alive && !o.down) return;
  delete o.down;
  o.alive = true;
  o.hp = fullHp;
  o.deathT = 0;
}
