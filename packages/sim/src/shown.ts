import { wrapAngle, type Vec3 } from '@ci/shared';
import { walkerId } from './raycast';
import { DT, type Frame, type World } from './types';

/**
 * Nobody is seen to turn or move faster than a body can. The rules put people where they need them (a medic
 * at the handles, a bystander facing the way out), now and then all in one tick; on screen they snapped round
 * in a thirtieth of a second and their legs wound up under them. The rules keep what they say, and the
 * recording, which is what everybody sees, gets there at a pace somebody could.
 */
export const SHOWN = {
  /** The fastest anybody turns on their feet (rad/s): right round to look behind them takes about 0.4 s. */
  turn: 9,
  /** Slower than this it isn't touched, and how much faster per radian still to go: it eases out at the end. */
  least: 2.5,
  gain: 14,
  /** The fastest somebody on their feet catches up with their own place (m/s), and is lifted or let down. */
  slide: 7,
  lift: 2.6,
  /**
   * How quickly somebody gets going, or going again the other way (m/s for every second): who turns back at a
   * run puts a foot down and pushes off. And how far behind their own place that may leave them (m): a suspect
   * is aimed at, so not far.
   */
  push: 22,
  behind: 0.4,
  aimedAt: 0.16,
  /** Further than this (m) they were put somewhere else, by a cut or a new call: there at once. */
  cut: 2.2,
} as const;

export type Shown = {
  x: number;
  y: number;
  z: number;
  yaw: number;
  t: number;
  /** Their own place (the rules'), the last step of it, and the step that was seen. */
  px: number;
  pz: number;
  dx: number;
  dz: number;
  vx: number;
  vz: number;
};
type Seen = { pos: Vec3; yaw: number; up?: number };

/** `loose`: somebody else has them (a ragdoll, a seat, a car), and only where they are is noted. */
function ease(
  world: World,
  id: string,
  p: Seen,
  loose: boolean,
  height: 'y' | 'up' | null,
  behind: number = SHOWN.behind,
): void {
  // prettier-ignore
  const all = (world.shown ??= {});
  const was = all[id];
  const y = height === 'up' ? (p.up ?? 0) : p.pos.y;
  const far = was ? Math.hypot(p.pos.x - was.x, p.pos.z - was.z) : 0;
  if (!was || loose || far > SHOWN.cut || world.t - was.t > DT * 1.5 || Math.abs(y - was.y) > SHOWN.cut) {
    // Carried or thrown until now, they are already moving when they are on their own feet again.
    const near = was && far <= SHOWN.cut;
    const [vx, vz] = near ? [p.pos.x - was.x, p.pos.z - was.z] : [0, 0];
    all[id] = { x: p.pos.x, y, z: p.pos.z, yaw: p.yaw, t: world.t, px: p.pos.x, pz: p.pos.z, dx: vx, dz: vz, vx, vz }; // prettier-ignore
    return;
  }
  const off = wrapAngle(p.yaw - was.yaw);
  const most = Math.min(SHOWN.turn, SHOWN.least + SHOWN.gain * Math.abs(off)) * DT;
  if (Math.abs(off) > most) p.yaw = wrapAngle(was.yaw + Math.sign(off) * most);
  const [px, pz] = [p.pos.x, p.pos.z];
  const [dx, dz] = [px - was.px, pz - was.pz];
  // Two who want the same spot push each other to and fro on every tick: neither of them trembles, they stand.
  const shaking = dx * was.dx + dz * was.dz < 0;
  const [tx, tz] = shaking
    ? [(px + was.px) / 2 - was.x, (pz + was.pz) / 2 - was.z]
    : [px - was.x, pz - was.z];
  const left = Math.hypot(tx, tz);
  // As fast as they were already going that way, and a push: nothing of a run is left when it is turned round.
  const had = left > 1e-6 ? Math.max(0, (was.vx * tx + was.vz * tz) / left) : 0;
  const step = Math.min(left, SHOWN.slide * DT, had + SHOWN.push * DT * DT);
  const k = left > 1e-6 ? step / left : 0;
  let [x, z] = [was.x + tx * k, was.z + tz * k];
  const lag = Math.hypot(px - x, pz - z);
  if (lag > behind && step < SHOWN.slide * DT) {
    const most = Math.min(lag - behind, SHOWN.slide * DT - step) / lag;
    x += (px - x) * most;
    z += (pz - z) * most;
  }
  p.pos.x = x;
  p.pos.z = z;
  let up = y;
  if (height) {
    const lift = SHOWN.lift * DT;
    up = was.y + Math.min(lift, Math.max(-lift, y - was.y));
    if (up !== y) {
      if (height === 'up') p.up = up;
      else p.pos.y = up;
    }
  }
  all[id] = { x, y: up, z, yaw: p.yaw, t: world.t, px, pz, dx, dz, vx: x - was.x, vz: z - was.z };
}

/** The frame that is about to be recorded, everybody in it. */
export function easeShown(world: World, f: Frame): void {
  const suspects = [world.driver, ...world.extras];
  [f.driver, ...(f.extras ?? [])].forEach((d, i) => {
    const s = suspects[i]!;
    const loose = !!s.ragdoll || s.state === 'in_car' || s.state === 'exiting' || s.state === 'tased';
    ease(world, `suspect:${i}`, d, loose, 'y', SHOWN.aimedAt);
  });
  f.civilians?.forEach((c, i) => {
    const id = world.civilians[i]?.id;
    if (id) ease(world, id, c, !!c.body || !!c.gone, 'y');
  });
  f.walkers?.forEach((w, i) => ease(world, walkerId(i), w, !!w.body || !!w.up || w.ride !== undefined, null));
  f.ems?.medics.forEach((m, n) => {
    const i = m.i ?? n;
    ease(world, `medic:${i}`, m, !!m.body || !!world.ems?.medics[i]?.seat, 'up');
  });
  // Riding, or whirled about by a hose that got away, is as fast as it is.
  f.fireCrew?.men.forEach((m) => {
    const it = { pos: { x: m.x, y: 0, z: m.z }, yaw: m.yaw };
    const man = world.fireCrew?.men[m.i];
    ease(world, `fire:${m.i}`, it, !!m.body || m.ride !== undefined || !!man?.spin, null);
    m.x = it.pos.x;
    m.z = it.pos.z;
    m.yaw = it.yaw;
  });
  const g = f.ems?.gurney;
  if (g) ease(world, 'gurney', g, false, null);
  if (f.k9) ease(world, 'handler', f.k9.handler, !!f.k9.handler.body, null);
}
