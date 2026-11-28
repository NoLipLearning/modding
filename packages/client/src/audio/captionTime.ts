/** How long a caption stays up, from how long its voice line really lasts. */
export const CAPTION_TAIL = 0.6;

const words = (text: string) => text.trim().split(/\s+/).filter(Boolean).length;

/** Guess used until the real duration is known: words at 2.6/s plus 0.8 s, at least 1.8 s. */
export function estimateCaptionSeconds(text: string): number {
  return Math.max(1.8, words(text) / 2.6 + 0.8);
}

/** Longest a browser-voice caption may stay when the utterance never reports its end. */
export function speechSafetyCap(text: string): number {
  return words(text) / 2.3 + 1.5;
}

/** Caption time for a recorded clip of `seconds`. */
export function clipCaptionSeconds(seconds: number): number {
  return seconds + CAPTION_TAIL;
}
