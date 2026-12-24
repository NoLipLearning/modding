import {
  allSuspects,
  canSecure,
  doorsOf,
  carPoint,
  doorSegment,
  eyeOf,
  clearView,
  seesSuspect,
  nearestDoor,
  reachableSeat,
  HEAD_Y,
  type World,
} from '@ci/sim';
import { heightAt, type Vec3 } from '@ci/shared';
import { W, H } from '../render/renderer';

/** Where a world point lands on the screen, or null when it is behind the camera. */
export type Project = (p: Vec3) => { x: number; y: number } | null;
export type Box = { x0: number; y0: number; x1: number; y1: number };
/** What the officer is looking at that they can use. */
export type UseTarget = { kind: 'person' | 'door' | 'carDoor' | 'gun'; id: string; box: Vec3[] };

/** How near the crosshair a person has to be, in radians (a little more for someone far away). */
const AIM_RAD = 0.1;
const PERSON_RANGE = 9;
const DOOR_LOOK_RAD = 0.7;

const corners = (cx: number, cz: number, rx: number, rz: number, y0: number, y1: number): Vec3[] =>
  [y0, y1].flatMap((y) => [
    { x: cx - rx, y, z: cz - rz },
    { x: cx + rx, y, z: cz - rz },
    { x: cx - rx, y, z: cz + rz },
    { x: cx + rx, y, z: cz + rz },
  ]);

/** Angle (radians) between where the officer looks and a point. */
function angleTo(w: World, p: Vec3): number {
  const o = w.officer;
  const eye = eyeOf(o);
  const f = {
    x: -Math.sin(o.yaw) * Math.cos(o.pitch),
    y: Math.sin(o.pitch),
    z: -Math.cos(o.yaw) * Math.cos(o.pitch),
  };
  const dx = p.x - eye.x;
  const dy = p.y - eye.y;
  const dz = p.z - eye.z;
  const l = Math.hypot(dx, dy, dz) || 1;
  return Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dy * f.y + dz * f.z) / l)));
}

/** A point a hand's width nearer the eye, so the thing itself does not count as being in its own way. */
function toward(p: Vec3, eye: Vec3): Vec3 {
  const k = Math.min(0.5, 0.15 / (Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) || 1));
  return { x: p.x + (eye.x - p.x) * k, y: p.y + (eye.y - p.y) * k, z: p.z + (eye.z - p.z) * k };
}

/**
 * The thing under the crosshair that you can use or talk to: a person, a door in reach, the car
 * door you could get into, or a weapon on the ground you could secure. Pure; the same world and
 * look give the same answer.
 */
export function useTarget(w: World): UseTarget | null {
  const o = w.officer;
  if (!o.alive || o.seated || w.opts.patrol) return null;
  const eye = eyeOf(o);
  let best: { t: UseTarget; a: number } | null = null;
  const offer = (t: UseTarget, a: number) => {
    if (!best || a < best.a) best = { t, a };
  };

  allSuspects(w).forEach((d, i) => {
    if (d.escaped) return;
    const dist = Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
    if (dist > PERSON_RANGE) return;
    const low = d.state === 'prone' || d.state === 'down' || d.state === 'tased' || d.state === 'struggling';
    const inCar = d.state === 'in_car';
    const hill = heightAt(w.level, d.pos.x, d.pos.z);
    const y0 = inCar ? 0.6 : hill;
    const y1 = (inCar ? 0 : hill) + (inCar ? 1.5 : low ? 0.6 : d.state === 'kneeling' ? 1.25 : 1.85);
    const r = low ? 0.9 : 0.45;
    const mid: Vec3 = { x: d.pos.x, y: (y0 + y1) / 2, z: d.pos.z };
    const a = angleTo(w, mid);
    if (a > Math.max(AIM_RAD, Math.atan(0.5 / Math.max(dist, 0.5)))) return;
    // Never through a wall, sitting in a car or not (car windows are for looking through).
    if (!seesSuspect(w, d)) return;
    offer(
      { kind: 'person', id: i === 0 ? 'driver' : `extra${i}`, box: corners(d.pos.x, d.pos.z, r, r, y0, y1) },
      a,
    );
  });
  for (const c of w.civilians) {
    if (c.state === 'gone') continue;
    const dist = Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
    if (dist > PERSON_RANGE) continue;
    const down = c.state === 'down';
    const mid: Vec3 = { x: c.pos.x, y: down ? 0.3 : 0.95, z: c.pos.z };
    const a = angleTo(w, mid);
    if (a > Math.max(AIM_RAD, Math.atan(0.5 / Math.max(dist, 0.5)))) continue;
    if (!clearView(w, eye, mid) && !(!down && clearView(w, eye, { ...mid, y: HEAD_Y }))) continue;
    offer(
      {
        kind: 'person',
        id: c.id,
        box: corners(c.pos.x, c.pos.z, down ? 0.9 : 0.45, down ? 0.9 : 0.45, 0, down ? 0.6 : 1.85),
      },
      a,
    );
  }
  if (best) return (best as { t: UseTarget }).t;

  const di = nearestDoor(w);
  if (di >= 0) {
    const def = w.level.doors![di]!;
    const [a, b] = doorSegment(def, w.doors[di]!.angle);
    const mid = { x: (a.x + b.x) / 2, y: 1, z: (a.z + b.z) / 2 };
    // One in the next wall along is in reach too: it has to be in sight, looking at it a little this side of it.
    // Its top half too: a counter can stand in front of the rest.
    const seen = [1, 1.8].some((y) =>
      [0.15, 0.5, 0.85].some((k) =>
        clearView(w, eye, toward({ x: a.x + (b.x - a.x) * k, y, z: a.z + (b.z - a.z) * k }, eye)),
      ),
    );
    if (seen && angleTo(w, mid) < DOOR_LOOK_RAD)
      return {
        kind: 'door',
        id: def.id,
        box: [
          { ...a, y: 0.05 },
          { ...a, y: 2.1 },
          { ...b, y: 0.05 },
          { ...b, y: 2.1 },
        ],
      };
  }
  const seat = reachableSeat(w);
  if (seat) {
    const d = doorsOf(seat.car)[seat.seat]!;
    const side = Math.sign(d.x);
    const pts = [-0.9, 0.6].flatMap((z) =>
      [0.35, 1.25].map((y) => carPoint(seat.car, { x: side * 0.95, z: d.z + z }, y)),
    );
    const door = carPoint(seat.car, { x: side * 0.95, z: d.z }, 0.8);
    if (clearView(w, eye, toward(door, eye)) && angleTo(w, door) < DOOR_LOOK_RAD)
      return { kind: 'carDoor', id: seat.car.id, box: pts };
  }
  if (canSecure(w)) {
    const g = w.groundGun.pos;
    if (!clearView(w, eye, toward({ x: g.x, y: g.y + 0.1, z: g.z }, eye))) return null;
    return { kind: 'gun', id: 'groundGun', box: corners(g.x, g.z, 0.3, 0.3, 0, 0.2) };
  }
  return null;
}

/** The screen rectangle round a target (null when it is mostly behind the camera). */
export function screenBox(t: UseTarget, project: Project): Box | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of t.box) {
    const s = project(p);
    if (!s) return null;
    x0 = Math.min(x0, s.x);
    y0 = Math.min(y0, s.y);
    x1 = Math.max(x1, s.x);
    y1 = Math.max(y1, s.y);
  }
  if (x1 - x0 < 6 || y1 - y0 < 6) return null;
  // Close up (a door in front of you) the box runs off the screen: keep its brackets in view.
  const m = 22;
  return {
    x0: Math.max(m, Math.min(x0, W - 2 * m)),
    y0: Math.max(m, Math.min(y0, H - 2 * m)),
    x1: Math.min(W - m, Math.max(x1, 2 * m)),
    y1: Math.min(H - m, Math.max(y1, 2 * m)),
  };
}

/**
 * A soft glow outline: four corner brackets and a faint frame. Drawn on the 2D overlay, so it needs
 * no new shaders or meshes and costs a handful of canvas strokes.
 */
export function drawOutline(ctx: CanvasRenderingContext2D, b: Box, t: number): void {
  const pad = 8;
  const x0 = b.x0 - pad;
  const y0 = b.y0 - pad;
  const x1 = b.x1 + pad;
  const y1 = b.y1 + pad;
  const len = Math.min(26, (x1 - x0) * 0.3, (y1 - y0) * 0.3);
  const pulse = 0.7 + 0.15 * Math.sin(t * 4);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255,220,120,.9)';
  ctx.shadowBlur = 12;
  ctx.strokeStyle = `rgba(255,230,150,${0.28 * pulse})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 10);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,236,170,${pulse})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (const [x, y, dx, dy] of [
    [x0, y0, 1, 1],
    [x1, y0, -1, 1],
    [x0, y1, 1, -1],
    [x1, y1, -1, -1],
  ] as const) {
    ctx.moveTo(x + dx * len, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy * len);
  }
  ctx.stroke();
  ctx.restore();
}
