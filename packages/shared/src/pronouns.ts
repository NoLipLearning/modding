import type { Sex } from './outfits';

const SWAP: Record<string, string> = {
  he: 'she',
  "he's": "she's",
  "he'd": "she'd",
  "he'll": "she'll",
  him: 'her',
  his: 'her',
  himself: 'herself',
  sir: "ma'am",
  man: 'woman',
  guy: 'lady',
};
const WORDS = /\b(he's|he'd|he'll|himself|he|him|his|sir|man|guy)\b/gi;

/**
 * Most shared lines (the medic, the pat-down, the incident video, the review) were written about a man.
 * This rewords one of them for the person it is about, so a woman is never called "he". Only pass it text
 * where every "he" is that person: written calls already say it right.
 */
export function aboutPerson(text: string, sex: Sex | undefined): string {
  if (sex !== 'f') return text;
  return text.replace(WORDS, (w) => {
    const to = SWAP[w.toLowerCase()]!;
    return w === w.toUpperCase()
      ? to.toUpperCase()
      : /^[A-Z]/.test(w)
        ? to[0]!.toUpperCase() + to.slice(1)
        : to;
  });
}
