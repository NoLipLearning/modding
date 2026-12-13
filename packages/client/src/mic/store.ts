import type { Clip } from './capture';

/**
 * The player's own voice for this call, kept in memory only (never written to disk or sent
 * anywhere). The live game and the bodycam replay both play from here. It is emptied at the start
 * of the next call, or by "Delete my voice".
 */
export type Said = { id: string; t: number; clip: Clip; heard: string };

let pending: { id: string; clip: Clip; heard: string; at: number } | null = null;
let said: Said[] = [];
let mode: 'real' | 'game' | 'muted' = 'real';

/** A line the mic heard and the officer is about to say with the player's voice. */
export function stage(id: string, clip: Clip, heard: string, nowMs: number): void {
  pending = { id, clip, heard, at: nowMs };
}

/**
 * The officer's line for `id` is starting at game time `t`: hands over the staged voice (once), and
 * keeps it for the replay. A staged voice that is over 4 s old is dropped, since the order never went out.
 */
export function claim(id: string, t: number, nowMs: number): Said | null {
  const p = pending;
  if (!p || p.id !== id || nowMs - p.at > 4000) return null;
  pending = null;
  const s: Said = { id, t, clip: p.clip, heard: p.heard };
  said.push(s);
  if (said.length > 60) said.shift();
  return s;
}

/** The player's voice for a recorded line, if there is one (the replay asks with the event's time). */
export function voiceFor(id: string, t: number): Said | null {
  return said.find((s) => s.id === id && Math.abs(s.t - t) < 0.02) ?? null;
}

export const saidCount = (): number => said.length;

/** New call: yesterday's voice is not carried over. */
export function newCall(): void {
  pending = null;
  said = [];
}

/** "Delete my voice". */
export const deleteAll = newCall;

export function replayVoice(): typeof mode {
  return mode;
}
export function setReplayVoice(m: typeof mode): void {
  mode = m;
}
