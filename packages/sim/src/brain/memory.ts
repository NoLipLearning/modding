import type { Brain } from './traits';

/** How many things a person remembers noticing. */
export const MEMORY_KEEP = 12;

/** The person notices something at time `t` (seconds into the call or shift), maybe by `who`. */
export function noticed(brain: Brain, kind: string, t: number, who?: string): void {
  const events = brain.memory.events;
  events.push(who === undefined ? { kind, t } : { kind, t, who });
  if (events.length > MEMORY_KEEP) events.splice(0, events.length - MEMORY_KEEP);
}

/** Did they notice `kind` within the last `withinS` seconds (as of `now`)? */
export function remembers(brain: Brain, kind: string, withinS: number, now: number): boolean {
  return brain.memory.events.some((e) => e.kind === kind && now - e.t <= withinS);
}
