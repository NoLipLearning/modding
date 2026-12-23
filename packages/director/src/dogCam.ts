import type { SimEvent } from '@ci/shared';
import type { Recording } from '@ci/sim';
import { pick } from './narration';

/**
 * The dog camera: Sergeant Biscuit wears a bodycam too. When he ran somebody down, the video shows the
 * end of it from his chest; failing that, him nosing out somebody who hid; failing that, now and then, the time somebody petted him. Never more than
 * one, and a call without him has none, so its video is exactly what it was.
 */
export type DogCut = { cut: [number, number]; kind: 'chase' | 'find' | 'pet' };

/** The chase: this long before he has him at most and at least, and a moment of holding on. */
const CHASE_MAX_S = 5.6;
const CHASE_MIN_S = 3.6;
const GRAB_TAIL_S = 0.9;
const PET_CUT_S = 3;
/** Nosing somebody out: the last of the trail, and long enough to see who is sitting there. */
const FIND_LEAD_S = 3.8;
const FIND_TAIL_S = 1.8;
/** Shorter than this is a flash, not a shot. */
const SHORTEST_S = 2;

export const DOG_CHASE_LINES = [
  'This footage is from Sergeant Biscuit. His camera has never malfunctioned.',
  "The K9's camera was on the whole time. It was the only one that was.",
  'Sergeant Biscuit also wears a camera. The department was not aware it worked.',
];
export const DOG_FIND_LINES = [
  'Sergeant Biscuit followed a smell. The smell was the suspect.',
  'The suspect was located by the only officer who was looking.',
  "This is the K9's camera. The hiding place did not work on the K9.",
];
/** Somebody has got down behind something, whoever finds them. */
export const HIDE_LINES = [
  'At this point, nobody knows where the suspect is. The suspect is hiding.',
  'The suspect is now hiding. This is also a crime.',
  'The officers lose the suspect. The camera keeps recording.',
];
export const DOG_PET_LINES = [
  'The officer places a hand on the K9. The contact was found to be within policy.',
  "The K9's camera also recorded this. It was submitted as evidence.",
  'The officer debriefs the K9.',
];

/** The dog's stretch of the video, clear of the freeze frames at `stops`; null when he had no moment. */
export function dogCut(
  rec: Pick<Recording, 'events' | 'frames' | 'duration' | 'seed'>,
  stops: readonly number[] = [],
): DogCut | null {
  const his = rec.events.filter((e): e is Extract<SimEvent, { type: 'k9' }> => e.type === 'k9');
  const shown = (from: number, to: number): [number, number] | null => {
    // Only while he is on the recording, and from the last freeze frame on.
    const seen = rec.frames.filter((f) => f.k9 && f.t >= from && f.t <= to);
    if (!seen.length) return null;
    const a = Math.max(seen[0]!.t, ...stops.filter((s) => s >= from && s < to - SHORTEST_S));
    const b = Math.min(rec.duration, seen[seen.length - 1]!.t, ...stops.filter((s) => s > a && s <= to));
    return b - a >= SHORTEST_S ? [a, b] : null;
  };
  const grab = his.findIndex((e) => e.result === 'grab');
  const sent = his
    .slice(0, Math.max(0, grab))
    .reverse()
    .find((e) => e.result === 'sent');
  if (sent) {
    const end = his[grab]!.t;
    const lead = Math.min(CHASE_MAX_S, Math.max(CHASE_MIN_S, end - sent.t + 0.7));
    const cut = shown(Math.max(0, end - lead), end + GRAB_TAIL_S);
    return cut && { cut, kind: 'chase' };
  }
  const found = his.find((e) => e.result === 'found');
  const nosed = found && shown(Math.max(0, found.t - FIND_LEAD_S), found.t + FIND_TAIL_S);
  if (nosed) return { cut: nosed, kind: 'find' };
  const pet = his.find((e) => e.result === 'pet');
  if (!pet || !pick(rec.seed, 'dogPet', [true, false])) return null;
  const cut = shown(pet.t, pet.t + PET_CUT_S);
  return cut && { cut, kind: 'pet' };
}
