import type { Vec3 } from '@ci/shared';
import { doorDistance, doorEvent, doorSegment } from './doors';
import { startleFromSlam } from './rooms';
import type { Officer, World } from './types';

/**
 * A door that will not stay open by itself (`stickyDoors` in a call). Somebody standing at it holds it. When they
 * walk off it slams, and whoever is inside hears that. So with two officers, one holds it while the other
 * goes in and talks. Nobody ever needs a partner for it (Eric, Dec 24): alone, the use key kicks a wedge
 * under it, which creaks and slips out after a while, and Unit 14 comes and holds it if he was called.
 */
export const HOLD_REACH = 1.35;
/** How long it hangs there once let go of. */
export const LET_GO_S = 0.7;
/** How long a wedge lasts, and from when it can be heard going. */
export const WEDGE_S = 40;
export const SLIPPING_S = 10;

/** Once he is dealt with or on the run, a door is just a door again: nobody wants it slamming on the stretcher. */
const DONE = ['cuffed', 'down', 'prone', 'kneeling', 'flee'];
export const doorsStick = (world: World): boolean =>
  !world.mission.ended && !world.driver.escaped && !DONE.includes(world.driver.state);

export const isSticky = (world: World, i: number): boolean => !!world.doors[i]?.sticky && doorsStick(world);

/** Seconds left on the wedge under door `i`, or 0. */
export const wedgeLeft = (world: World, i: number): number =>
  Math.max(0, (world.doors[i]?.wedgeUntil ?? 0) - world.t);

function middle(world: World, i: number): Vec3 {
  const [a, b] = doorSegment(world.level.doors![i]!, 0);
  return { x: (a.x + b.x) / 2, y: 0, z: (a.z + b.z) / 2 };
}

/** Is this officer standing where they can hold door `i`: in the doorway, or at the edge of it? */
export function atDoor(world: World, o: Officer, i: number): boolean {
  if (!o.alive || o.down || o.seated || o.away) return false;
  const m = middle(world, i);
  return (
    Math.hypot(o.pos.x - m.x, o.pos.z - m.z) < HOLD_REACH || doorDistance(world, i, o.pos) < HOLD_REACH - 0.5
  );
}

/** Kicks the wedge under an open one, or back in under it. */
export function wedgeDoor(world: World, i: number): void {
  const st = world.doors[i]!;
  st.wedgeUntil = world.t + WEDGE_S;
  delete st.letGo;
  doorEvent(world, i, 'wedge');
}

/** The door Unit 14 should be holding, and where he stands for it: beside the way in, on the side away from him inside. */
export function doorToHold(world: World): { i: number; at: Vec3 } | null {
  if (!doorsStick(world)) return null;
  const i = world.doors.findIndex((d) => d.sticky && d.open);
  if (i < 0) return null;
  const def = world.level.doors![i]!;
  const m = middle(world, i);
  const along = { x: Math.cos(def.rotY), z: -Math.sin(def.rotY) };
  const out = { x: along.z, z: -along.x };
  const s = world.driver.pos;
  const side = (s.x - m.x) * out.x + (s.z - m.z) * out.z > 0 ? -1 : 1;
  return {
    i,
    at: { x: m.x + along.x * 0.75 + out.x * side * 0.7, y: 0, z: m.z + along.z * 0.75 + out.z * side * 0.7 },
  };
}

/** Somebody who is not an officer, right in the way of it. */
const inTheWay = (world: World, i: number): boolean => {
  const m = middle(world, i);
  return [world.driver, ...world.civilians].some((p) => Math.hypot(p.pos.x - m.x, p.pos.z - m.z) < 0.9);
};

/** Holds, creaks and slams, every tick, before the doors swing. */
export function updateStickyDoors(world: World): void {
  world.doors.forEach((st, i) => {
    if (!st.sticky || !st.open) return;
    if (!doorsStick(world)) {
      delete st.letGo;
      return;
    }
    const left = wedgeLeft(world, i);
    if (left > 0) {
      // Now and then at first, then more and more as it goes.
      const every = left < SLIPPING_S ? 60 : 240;
      if (left < WEDGE_S - 3 && Math.round(left * 30) % every === 0) doorEvent(world, i, 'creak');
      return;
    }
    delete st.wedgeUntil;
    if (world.officers.some((o) => atDoor(world, o, i)) || inTheWay(world, i)) {
      delete st.letGo;
      return;
    }
    st.letGo ??= world.t;
    if (world.t - st.letGo < LET_GO_S) return;
    delete st.letGo;
    st.open = false;
    st.fast = true;
    doorEvent(world, i, 'slam');
    startleFromSlam(world, i, !st.slammed);
    st.slammed = true;
  });
}
