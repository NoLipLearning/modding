import approved from '../../../content/voices/cast.json' with { type: 'json' };
import type { SimEvent } from './events';
import type { VoiceId } from './voice';

export type VoiceCast = { slots: Record<string, string>; seconds: Record<string, number> };
export const voiceCast: VoiceCast = approved;
export type VocalReaction = 'gasp' | 'scream' | 'yelp';

/** Stable within a call, even if the bystanders speak in a different order on replay. */
export const suspectSlot = (incident: string, si = 0) =>
  incident + '/' + (si ? 'extra' + (si - 1) : 'driver');
export function speakerSlot(incident: string, e: SimEvent): string | undefined {
  if (e.type === 'radio') return e.from ? e.from.toLowerCase().replace(/\s+/g, '') : 'dispatch';
  if (e.type === 'react' && e.who !== 'officer') return suspectSlot(incident, e.si);
  if (e.type !== 'speak') return;
  if (e.who === 'driver') return suspectSlot(incident, e.si);
  if (e.who === 'civilian') return e.civ ? incident + '/' + e.civ : undefined;
  if (e.who === 'medic' || e.who === 'dispatch') return e.who;
}
export function actorFor(slot?: string, cast = voiceCast): string | undefined {
  return slot && Object.hasOwn(cast.slots, slot) ? cast.slots[slot] : undefined;
}
/** A bound slot stays bound even when a take is missing. Never borrow another actor's recording. */
export function actorKey(
  slot: string | undefined,
  role: VoiceId | 'reaction',
  key: string,
  cast = voiceCast,
): string | undefined {
  const actor = actorFor(slot, cast);
  return actor && role !== 'officer' ? actor + '/' + role + '/' + key : undefined;
}
