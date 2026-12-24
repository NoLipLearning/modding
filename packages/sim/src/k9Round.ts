import type { Vec3 } from '@ci/shared';
import { othersIn } from './others';
import { DT, type World } from './types';

/**
 * Sergeant Biscuit walks round people, not through them (Eric, Dec 24: nothing passes through anything).
 * Whatever job is moving him, this bends the step he has just taken past anybody on their feet.
 */
export type K9Round = {
  /** Who he is going round, and on which side of them (1 or -1). */
  who: string;
  side: number;
  /** How long he has been getting nowhere (s). */
  stuck: number;
  /** He could not get past on either side: he squeezes by until then. */
  squeeze?: number;
};

/** From somebody's middle to his, going by: their feet and his ribs. */
const PAST_M = 0.45;
/** He starts to go round this far off. */
const SEES_M = 1.15;
const OTHER_SIDE_S = 0.8;
const GIVE_UP_S = 2;
const SQUEEZE_S = 1.5;

/** The one he is on his way to sit with: right up against their leg, but not through it. */
const LEAN_M = 0.36;

/** Everybody on their feet, but whoever he is after. */
function inTheWay(world: World): { who: string; pos: Vec3 }[] {
  const { chase } = world.k9!;
  return [
    ...othersIn(world).filter((o) => o.up && !(o.who.startsWith('officer:') && seated(world, o.who))),
    ...[world.driver, ...world.extras].flatMap((d, i) =>
      d.hp > 0 && !d.ragdoll && !d.escaped && d.state !== 'in_car' && chase?.who !== i
        ? [{ who: `s${i}`, pos: d.pos }]
        : [],
    ),
    ...world.civilians.flatMap((c) =>
      c.hp > 0 && c.state !== 'gone' && c.state !== 'down' ? [{ who: `c:${c.id}`, pos: c.pos }] : [],
    ),
  ];
}
const seated = (world: World, who: string): boolean => {
  const o = world.officers[Number(who.slice(8))]!;
  return !!o.seated || !!o.away;
};

/** He was at `was` and has just walked: past people, with `clear` to keep him out of the walls and the cars. */
export function roundPeople(world: World, was: Vec3, clear: (p: Vec3) => void): void {
  const k = world.k9!;
  const p = k.dog.pos;
  const [mx, mz] = [p.x - was.x, p.z - was.z];
  const s = Math.hypot(mx, mz);
  if (s < 1e-4 || k.down || k.dog.mode === 'pet' || k.dog.mode === 'tug') return;
  if ((k.round?.squeeze ?? 0) > world.t) return;
  let near: { who: string; pos: Vec3 } | undefined;
  let dNear = SEES_M;
  let past = PAST_M;
  for (const o of inTheWay(world)) {
    const [dx, dz] = [o.pos.x - was.x, o.pos.z - was.z];
    const d = Math.hypot(dx, dz);
    const room = o.who === k.calm?.who ? LEAN_M : PAST_M;
    // Behind him, or well off to the side.
    if (d >= dNear || dx * mx + dz * mz <= 0 || Math.abs(dx * mz - dz * mx) / s >= room) continue;
    past = room;
    near = o;
    dNear = d;
  }
  if (!near) {
    delete k.round;
    return;
  }
  const [dx, dz] = [near.pos.x - was.x, near.pos.z - was.z];
  if (k.round?.who !== near.who)
    k.round = { who: near.who, side: dx * mz - dz * mx >= 0 ? 1 : -1, stuck: 0 };
  const r = k.round!;
  // Along the edge of the room they need, or a little out of it when he is in it already.
  const off = dNear > past ? Math.asin(past / dNear) : Math.PI / 2 + 0.4;
  const yaw = Math.atan2(dx, dz) + off * r.side;
  p.x = was.x + Math.sin(yaw) * s;
  p.z = was.z + Math.cos(yaw) * s;
  clear(p);
  k.dog.yaw = yaw;
  // The corner he was making for is where they stand: on to the next.
  const next = k.path[0];
  if (
    next &&
    near.who !== k.calm?.who &&
    Math.hypot(next.x - near.pos.x, next.z - near.pos.z) < PAST_M + 0.1 &&
    Math.hypot(next.x - p.x, next.z - p.z) < SEES_M
  )
    k.path.shift();
  if (Math.hypot(p.x - was.x, p.z - was.z) > s * 0.4) return;
  const before = r.stuck;
  r.stuck += DT;
  if (before < OTHER_SIDE_S && r.stuck >= OTHER_SIDE_S) r.side = -r.side;
  if (r.stuck >= GIVE_UP_S) {
    r.squeeze = world.t + SQUEEZE_S;
    r.stuck = 0;
  }
}
