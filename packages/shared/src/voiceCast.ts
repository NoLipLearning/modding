import approved from '../../../content/voices/cast.json' with { type: 'json' };
import type { SimEvent } from './events';
import type { VoiceId } from './voice';

/**
 * Per-person voices (Eric, Dec 21: "each person should have their own unique voice"). `slots` binds a speaker
 * slot to an actor, `seconds` lists each take the actor has (actor/role/key), `sexes` says whether an actor is
 * a man's or a woman's voice so a body of the other sex hears it pitched. Made by tools/voice-studio.
 */
export type VoiceCast = {
  slots: Record<string, string>;
  seconds: Record<string, number>;
  sexes?: Record<string, 'm' | 'f'>;
};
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
/** The take key a bound actor would use for this line, whether or not it is recorded yet. */
export function actorKey(
  slot: string | undefined,
  role: VoiceId | 'reaction',
  key: string,
  cast = voiceCast,
): string | undefined {
  const actor = actorFor(slot, cast);
  return actor && role !== 'officer' ? actor + '/' + role + '/' + key : undefined;
}

/**
 * The actor's own recording of this line, if there is one. A line the actor has no take of yet plays in the
 * role's shared voice instead of going silent (Eric, Dec 21: rare lines are made later, most-heard first).
 */
export function actorTake(
  slot: string | undefined,
  role: VoiceId | 'reaction',
  key: string,
  cast = voiceCast,
): string | undefined {
  const take = actorKey(slot, role, key, cast);
  return take && cast.seconds[take] ? take : undefined;
}
