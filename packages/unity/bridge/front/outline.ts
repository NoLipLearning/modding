/** What is close enough to use or talk to, and in sight, for Front/Hud/Outline.cs: `OutlineFacts`. */
import {
  allSuspects,
  canSecure,
  carPoint,
  clearView,
  doorSegment,
  doorsOf,
  eyeOf,
  HEAD_Y,
  nearestDoor,
  reachableSeat,
  seesSuspect,
  type World,
} from '@ci/sim';
import { heightAt, type Vec3 } from '@ci/shared';

/** Further off nobody gets an outline, so whether they are in sight is not looked at (metres). */
const RANGE = 9;
const LOW = new Set(['prone', 'down', 'tased', 'struggling']);

/** A point a hand's width nearer the eye, so the thing itself does not count as being in its own way. */
function toward(p: Vec3, eye: Vec3): Vec3 {
  const k = Math.min(0.5, 0.15 / (Math.hypot(eye.x - p.x, eye.y - p.y, eye.z - p.z) || 1));
  return { x: p.x + (eye.x - p.x) * k, y: p.y + (eye.y - p.y) * k, z: p.z + (eye.z - p.z) * k };
}

export function outlineFacts(w: World) {
  const o = w.officer;
  if (!o.alive || o.seated || w.opts.patrol) return null;
  const eye = eyeOf(o);
  const far = (p: Vec3) => Math.hypot(p.x - o.pos.x, p.z - o.pos.z);
  const suspects = allSuspects(w).flatMap((d, i) => {
    const dist = far(d.pos);
    if (d.escaped || dist > RANGE) return [];
    const pose = LOW.has(d.state) ? 'low' : d.state === 'in_car' ? 'car' : d.state === 'kneeling' ? 'kneeling' : 'up';
    const hill = heightAt(w.level, d.pos.x, d.pos.z);
    return [{ id: i ? `extra${i}` : 'driver', pose, pos: d.pos, dist, hill, seen: seesSuspect(w, d) }];
  });
  const civilians = w.civilians.flatMap((c) => {
    const dist = far(c.pos);
    if (c.state === 'gone' || dist > RANGE) return [];
    const down = c.state === 'down';
    const at = (y: number) => clearView(w, eye, { x: c.pos.x, y, z: c.pos.z });
    return [{ id: c.id, pose: down ? 'low' : 'up', pos: c.pos, dist, seen: down ? at(0.3) : at(0.95) || at(HEAD_Y) }];
  });
  return { eye, yaw: o.yaw, pitch: o.pitch, suspects, civilians, door: door(w, eye), carDoor: carDoor(w, eye), gun: gun(w, eye) };
} // prettier-ignore

function door(w: World, eye: Vec3) {
  const i = nearestDoor(w);
  if (i < 0) return undefined;
  const def = w.level.doors![i]!;
  const [a, b] = doorSegment(def, w.doors[i]!.angle);
  // One in the next wall along is in reach too, so it has to be in sight; its top half counts, as a counter can stand in front.
  const seen = [1, 1.8].some((y) =>
    [0.15, 0.5, 0.85].some((k) => clearView(w, eye, toward({ x: a.x + (b.x - a.x) * k, y, z: a.z + (b.z - a.z) * k }, eye))),
  ); // prettier-ignore
  if (!seen) return undefined;
  const box = [a, b].flatMap((p) => [0.05, 2.1].map((y) => ({ x: p.x, y, z: p.z })));
  return { id: def.id, at: { x: (a.x + b.x) / 2, y: 1, z: (a.z + b.z) / 2 }, box };
}

function carDoor(w: World, eye: Vec3) {
  const seat = reachableSeat(w);
  if (!seat) return undefined;
  const d = doorsOf(seat.car)[seat.seat]!;
  const x = Math.sign(d.x) * 0.95;
  const at = carPoint(seat.car, { x, z: d.z }, 0.8);
  if (!clearView(w, eye, toward(at, eye))) return undefined;
  const box = [-0.9, 0.6].flatMap((z) => [0.35, 1.25].map((y) => carPoint(seat.car, { x, z: d.z + z }, y)));
  return { id: seat.car.id, at, box };
}

function gun(w: World, eye: Vec3) {
  if (!canSecure(w)) return undefined;
  const at = w.groundGun.pos;
  return clearView(w, eye, toward({ x: at.x, y: at.y + 0.1, z: at.z }, eye))
    ? { id: 'groundGun', at }
    : undefined;
}
