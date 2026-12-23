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
export const voiceCast = approved as VoiceCast;
export type VocalReaction = 'gasp' | 'scream' | 'yelp';

/**
 * `si`: 0 is the main suspect, 1 the first of the others ("extra1", as the calls and the cast sheet name
 * him). Stable within a call, even if the bystanders speak in a different order on replay.
 */
export const suspectSlot = (incident: string, si = 0, personality?: string) =>
  incident + '/' + (si ? 'extra' + si : 'driver') + (!si && personality ? '#' + personality : '');
/** The body a slot names, without the rolled personality ("traffic-stop/driver#stoner" -> "traffic-stop/driver"). */
export const bodySlot = (slot: string): string => slot.split('#')[0]!;
/** `personality`: the main suspect's rolled type, so each kind of traffic-stop driver can have his own voice. */
export function speakerSlot(incident: string, e: SimEvent, personality?: string): string | undefined {
  if (e.type === 'radio') return e.from ? e.from.toLowerCase().replace(/\s+/g, '') : 'dispatch';
  if (e.type === 'react' && e.who !== 'officer') return suspectSlot(incident, e.si, personality);
  if (e.type !== 'speak') return;
  if (e.who === 'driver') return suspectSlot(incident, e.si, personality);
  if (e.who === 'civilian') return e.civ ? incident + '/' + e.civ : undefined;
  if (e.who === 'medic' || e.who === 'dispatch') return e.who;
}
export function actorFor(slot?: string, cast = voiceCast): string | undefined {
  if (!slot) return;
  if (Object.hasOwn(cast.slots, slot)) return cast.slots[slot];
  const body = bodySlot(slot);
  if (Object.hasOwn(cast.slots, body)) return cast.slots[body];
  // The shared walk-ons (walk-ons.json) can turn up on any call, so each has one voice under "walkon/<id>".
  const walkOn = 'walkon/' + body.split('/')[1];
  return Object.hasOwn(cast.slots, walkOn) ? cast.slots[walkOn] : undefined;
}
/** The take key a bound actor would use for this line, whether or not it is recorded yet. */
export function actorKey(
  slot: string | undefined,
  role: VoiceId | 'reaction',
  key: string,
  cast = voiceCast,
): string | undefined {
  // The narrator is nobody on the scene, so he comes without a slot.
  const actor = actorFor(slot ?? (role === 'narrator' ? role : undefined), cast);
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
