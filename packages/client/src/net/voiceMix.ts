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

export type Mix = { prox: number; radio: number };

/**
 * One teammate's mix: their voice in the air by distance, and on the radio while they hold the
 * key. A muted player, or one who is down, is silent on both.
 */
export function teammateMix(o: { dist: number; radio: boolean; muted: boolean; alive: boolean }): Mix {
  if (o.muted || !o.alive) return { prox: 0, radio: 0 };
  return { prox: proximityGain(o.dist), radio: o.radio ? 1 : 0 };
}
