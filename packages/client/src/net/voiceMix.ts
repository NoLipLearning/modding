import { lineOfSight, type World } from '@ci/sim';

/**
 * How loud a teammate is, without the WebRTC and Web Audio plumbing (so it can be unit tested).
 */

/** Full volume within this many metres of a teammate. */
export const NEAR = 2.5;
/** Silent past this many metres (unless they key the radio). */
export const FAR = 22;

/** Proximity voice: full up close, fading with distance, gone across the scene. */
export function proximityGain(dist: number): number {
  if (dist <= NEAR) return 1;
  if (dist >= FAR) return 0;
  const k = (dist - NEAR) / (FAR - NEAR);
  return (1 - k) * (1 - k);
}

/** Which side of a pair of players sends the WebRTC offer (the other answers), so they never both do. */
export function callsFirst(myId: string, theirId: string): boolean {
  const n = (id: string) => Number(id.replace(/\D/g, '')) || 0;
  return n(myId) < n(theirId) || (n(myId) === n(theirId) && myId < theirId);
}

/** Through a wall or a closed door a voice drops to this share of its volume... */
export const MUFFLED_GAIN = 0.45;
/** ...and loses everything above this pitch (Hz): you hear that someone talks, not every word. */
export const MUFFLED_CUTOFF = 650;
/** The low-pass filter's setting in the open: wide enough to change nothing. */
export const OPEN_CUTOFF = 20_000;

/** `cutoff` is the low-pass filter on the in-the-air voice (the radio is never muffled). */
export type Mix = { prox: number; radio: number; cutoff: number };

/**
 * One teammate's mix: their voice in the air by distance, quieter and muffled with a wall in the
 * way, and on the radio while they hold the key. A muted player, or one who is down, is silent on both.
 */
export function teammateMix(o: {
  dist: number;
  radio: boolean;
  muted: boolean;
  alive: boolean;
  walled?: boolean;
}): Mix {
  const cutoff = o.walled ? MUFFLED_CUTOFF : OPEN_CUTOFF;
  if (o.muted || !o.alive) return { prox: 0, radio: 0, cutoff };
  return { prox: proximityGain(o.dist) * (o.walled ? MUFFLED_GAIN : 1), radio: o.radio ? 1 : 0, cutoff };
}

type Head = { pos: { x: number; z: number }; crouch?: boolean };
/** True when a wall, a closed door or a car stands between two officers' heads. */
export function walledOff(world: World, a: Head, b: Head): boolean {
  const at = (h: Head) => ({ x: h.pos.x, y: h.crouch ? 1.0 : 1.6, z: h.pos.z });
  return !lineOfSight(world, at(a), at(b));
}
