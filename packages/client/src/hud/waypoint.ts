import type { Vec3 } from '@ci/shared';
import { pendingCall, pursuitInfo, shiftWorld, sightNow, type Shift, type World } from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt } from './draw';
import { fs } from './scale';

/**
 * Waypoints (playtest round 2: "add waypoints showing where to go"). One marker at a time:
 *  - on a Patrol Shift, while a call is en route: the call's address;
 *  - on a call: the scene (where the suspect was when the call began), until you get there.
 * It sits over the spot in the world, or pins to the screen edge with an arrow when the spot is
 * behind you or off screen. Settings can turn it off.
 */
export type Waypoint = { pos: Vec3; label: string };

/** How close counts as there: the scene marker then goes for good. */
export const ARRIVED_M = 12;

/** By the call's recording, which a co-op resync keeps when it swaps the world for the server's copy. */
const sceneOf = new WeakMap<World['frames'], { pos: Vec3; reached: boolean }>();

export function waypointFor(w: World, shift?: Shift | null): Waypoint | null {
  if (shift) {
    const c = pendingCall(shift);
    if (c?.state === 'enRoute' && shiftWorld(shift) === w) {
      // A pursuit on its way: the marker counts down to the runner reaching the spot.
      const chase = pursuitInfo(w);
      if (chase && (chase.phase === 'coming' || chase.phase === 'chase'))
        return { pos: chase.at, label: `SPIKES HERE ${Math.ceil(chase.left)}s` };
      return { pos: c.at, label: c.address.toUpperCase() };
    }
    // An on-view moment between calls: optional, so its marker only says what it is.
    const sight = !c && shiftWorld(shift) === w ? sightNow(shift) : null;
    if (sight) return { pos: { ...sight.pos, y: 1.6 }, label: sight.sight.label };
  }
  if (w.opts.patrol || !w.officer.alive) return null;
  let s = sceneOf.get(w.frames);
  if (!s) {
    s = { pos: { ...w.driver.pos }, reached: false };
    sceneOf.set(w.frames, s);
  }
  if (!s.reached && Math.hypot(w.officer.pos.x - s.pos.x, w.officer.pos.z - s.pos.z) < ARRIVED_M)
    s.reached = true;
  return s.reached ? null : { pos: s.pos, label: 'SCENE' };
}

/** Where on screen to draw it: on the spot when in view, else pinned to the edge (with `edge` set). */
export function waypointScreen(
  at: { x: number; y: number } | null,
  behind: boolean,
  side: number,
): { x: number; y: number; edge: boolean } {
  const m = 60;
  if (at && !behind && at.x >= m && at.x <= W - m && at.y >= m && at.y <= H - m)
    return { ...at, edge: false };
  // Off screen: pin to the left or right edge, below the controls list and the objectives.
  const x = side < 0 ? m : W - m;
  const y = H * 0.66;
  return { x, y, edge: true };
}

/** A place name short enough for a marker: the street goes first, then whole words, never half of one. */
export function shortPlace(label: string, max = 30): string {
  if (label.length <= 24) return label;
  const name = label.split(',')[0]!;
  if (name.length <= max) return name;
  return `${name.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

export function drawWaypoint(
  ctx: CanvasRenderingContext2D,
  wp: Waypoint,
  spot: { x: number; y: number; edge: boolean },
  side: number,
  dist: number,
): void {
  const { x, y } = spot;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.strokeStyle = 'rgba(255,211,77,.95)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(0, -11);
  ctx.lineTo(11, 0);
  ctx.lineTo(0, 11);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (spot.edge) {
    ctx.fillStyle = 'rgba(255,211,77,.95)';
    ctx.beginPath();
    const s = side < 0 ? -1 : 1;
    ctx.moveTo(s * 26, 0);
    ctx.lineTo(s * 16, -7);
    ctx.lineTo(s * 16, 7);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  const align = spot.edge ? (side < 0 ? 'left' : 'right') : 'center';
  const tx = spot.edge ? (side < 0 ? x - 12 : x + 12) : x;
  const m = dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
  txt(ctx, shortPlace(wp.label), tx, y + fs(30), 16, 'rgba(255,211,77,.95)', align, DISPLAY, '700');
  txt(ctx, m, tx, y + fs(50), 16, 'rgba(255,255,255,.92)', align, DISPLAY, '600');
}

/** Seconds on foot far from the call before its marker comes back even with waypoints off. */
export const LOST_AFTER = 30;
/** How far from the call counts as lost (m). */
export const LOST_M = 60;

/**
 * The never-stuck marker (plan W5), shown whatever the waypoint setting says: on a call where the
 * player has been stuck a while, it points at the person; on patrol, lost on foot far from the call
 * for a while, it points at the call.
 */
export function helpWaypoint(w: World, shift: Shift | null | undefined, lostFor: number): Waypoint | null {
  if (!w.opts.patrol && w.officer.alive && (w.mission.nudge?.level ?? 0) >= 2 && !w.mission.ended)
    return { pos: w.driver.pos, label: 'HERE' };
  if (shift && lostFor >= LOST_AFTER) {
    const c = pendingCall(shift);
    if (c?.state === 'enRoute') return { pos: c.at, label: c.address.toUpperCase() };
  }
  return null;
}

/** Whether the officer is on foot and far from the call they are heading to. */
export function isLost(w: World, shift: Shift | null | undefined): boolean {
  const c = shift ? pendingCall(shift) : null;
  return (
    !!c &&
    c.state === 'enRoute' &&
    !w.officer.seated &&
    Math.hypot(w.officer.pos.x - c.at.x, w.officer.pos.z - c.at.z) > LOST_M
  );
}
