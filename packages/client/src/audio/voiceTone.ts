import { actorFor, bodySlot, suspectSlot, voiceCast, type Sex } from '@ci/shared';
import { FIRE_SEX } from '@ci/sim';
import { voicePick } from './voicePick';

/**
 * Men and women (Eric, Dec 20). Every recorded line belongs to a role's voice (the suspect's voice is a
 * man's, the bystander's a woman's) and every grunt is Eric's own, so until a woman's take of each line
 * is recorded, a speaker of the other sex hears that clip played higher or lower. A woman's pain sounds
 * come from her own set (`w_*` in sfx/), where there is one.
 */
const sexes = new Map<string, Sex>();
const byPick = new Map<number, Sex>();

/** Who is a man and who is a woman on this call, by voice slot ("bar-fight/driver", "dale"). */
export function setSlotSex(slot: string, sex: Sex | undefined): void {
  const s = sex ?? 'm';
  sexes.set(slot, s);
  byPick.set(voicePick(slot), s);
}
export function clearSlotSexes(): void {
  sexes.clear();
  byPick.clear();
  FIRE_SEX.forEach((sex, i) => setSlotSex(fireSlot(i), sex));
  setSlotSex('dale', 'm'); // the partner is a man who borrows the bystander's voice
}
/** The voice slot of one of the fire department (their number on the crew). */
export function fireSlot(man: number): string {
  return 'fire/' + man;
}
clearSlotSexes();

/** A man's line played for a woman: about three semitones up (and that much quicker). */
export const UP = 1.2;
/** A woman's line played for a man: about two and a half semitones down. */
export const DOWN = 0.86;
/** The roles whose lines were recorded by a man. */
const MALE_VOICES = new Set(['driver', 'officer', 'medic', 'narrator']);

/** How much faster (and higher) one person's line plays so it fits them. 1: as recorded. */
export function toneFor(slot: string | undefined, voice: string): number {
  const sex = slot ? sexes.get(bodySlot(slot)) : undefined;
  if (!sex) return 1;
  if (sex === 'f' && MALE_VOICES.has(voice)) return UP;
  if (sex === 'm' && voice === 'civilian') return DOWN;
  return 1;
}

/** A cast actor's own take: as recorded, unless the body on this call is the other sex. */
export function castTone(slot: string | undefined, cast = voiceCast): number {
  const actor = actorFor(slot, cast);
  const sex = slot ? sexes.get(bodySlot(slot)) : undefined;
  const voiced = actor ? (cast.sexes?.[actor] ?? 'm') : undefined;
  if (!sex || !voiced || sex === voiced) return 1;
  return sex === 'f' ? UP : DOWN;
}

/** Whether the person a grunt `pick` belongs to is a woman. */
export const womanPick = (pick?: number): boolean => pick !== undefined && byPick.get(pick) === 'f';

/** A man's pain sound and the woman's set it maps to. */
export const WOMAN_SOUND: Record<string, string> = {
  shot_gasp: 'w_shot',
  shot_cry: 'w_shot',
  pain_deep_man: 'w_shot',
  pain_high_voice: 'w_yelp',
  hit_grunt_light: 'w_grunt',
  hit_grunt_heavy: 'w_grunt',
  hit_yelp_sharp: 'w_yelp',
  punch_taken: 'w_grunt',
  punch_effort: 'w_grunt',
  resist_grunt: 'w_grunt',
  dying_groan: 'w_dying',
  winded_gasp: 'w_gasp',
  fear_gasp: 'w_gasp',
  fear_squeal: 'w_scream',
  surrender_wail: 'w_scream',
  dog_bitten_scream: 'w_scream',
  taser_scream_long: 'w_taser_scream',
  taser_scream_short: 'w_taser_scream',
  taser_mama: 'w_taser_scream',
};
/** A man's recording played for a woman who has no sound of her own for it: well up the scale. */
export const WOMAN_PITCH = 1.35;

/** Tells the voices who on a call is a man and who is a woman (the looks `callLooks` rolled). */
export function tellSexes(
  incident: { id: string; civilians?: readonly { id: string }[] },
  looks: { driver: { sex?: Sex }; civilians: readonly { sex?: Sex }[]; extras: readonly { sex?: Sex }[] },
): void {
  clearSlotSexes();
  setSlotSex(suspectSlot(incident.id, 0), looks.driver.sex);
  looks.extras.forEach((l, i) => setSlotSex(suspectSlot(incident.id, i + 1), l.sex));
  (incident.civilians ?? []).forEach((c, i) => setSlotSex(incident.id + '/' + c.id, looks.civilians[i]?.sex));
}

/**
 * How much louder a line is than plain talk, from its words. Every recording is evened out to the same
 * loudness, so without this a scream is no louder than "Yeah, we're good". A scream is one that starts
 * with "Aah", or is nothing but short shouts; anything else that shouts is somewhere between.
 */
export const SCREAM = 1.7;
export const SHOUT = 1.3;
export function effort(text: string): number {
  if (/^aa+h\b/i.test(text)) return SCREAM;
  const parts = text.match(/[^.!?]+[.!?-]*/g) ?? [];
  const shouted = parts.filter((p) => p.includes('!')).length;
  if (!shouted) return 1;
  if (shouted === parts.length && shouted > 1 && text.length < 14 * shouted) return SCREAM;
  return shouted * 2 >= parts.length ? SHOUT : 1;
}
