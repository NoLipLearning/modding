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

/** A caption counts as "being said" until this long after its voice stops; then it is dimmed history. */
export const CAPTION_SYNC = 0.2;
/** Lines shorter than this come up whole: there is no time to read them a phrase at a time. */
export const PHRASE_MIN_SECONDS = 2.5;

/** Splits a line where a speaker would breathe: after a sentence, a comma, a dash. */
export function phrasesOf(text: string): string[] {
  return text.split(/(?<=[.!?,;:\u2014])\s+/).filter(Boolean);
}

/**
 * The part of a timed line on screen `at` seconds into its `seconds` of voice: phrase by phrase,
 * each phrase coming up as the voice reaches it (by its share of the letters), never more than
 * `CAPTION_SYNC` early. A short or one-phrase line shows whole.
 */
export function captionShown(text: string, at: number, seconds: number): string {
  const parts = phrasesOf(text);
  if (parts.length < 2 || seconds < PHRASE_MIN_SECONDS || at >= seconds) return text;
  const total = parts.reduce((n, p) => n + p.length, 0);
  let before = 0;
  let shown = 0;
  for (const p of parts) {
    if ((before / total) * seconds > at + CAPTION_SYNC / 2) break;
    shown++;
    before += p.length;
  }
  return parts.slice(0, Math.max(1, shown)).join(' ');
}

/** True while the caption's voice is on (and for `CAPTION_SYNC` after): it is drawn bright. */
export function captionLive(spokenUntil: number, now: number): boolean {
  return now <= spokenUntil + CAPTION_SYNC;
}
