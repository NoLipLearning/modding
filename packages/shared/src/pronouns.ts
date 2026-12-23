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

/** First names on the calls whose suspect goes by one. Everybody else is what they are: "Shoplifter", "Man at the grill". */
const NAMES =
  /^(?:(?:mr|mrs|ms|miss|dr)\. |(?:chad|dale|danny|delphine|dennis|gary|glenn|gordon|kevin|len|miles|ricky|ron|walter)\b)/i;
/** Whether a suspect's label (`roles.driver.label`) is their name. */
export const isNamed = (label: string): boolean => NAMES.test(label);

/**
 * A suspect in the middle of a sentence, from their label: "the shoplifter", but "Mr. Rudd", not "the mr. rudd".
 * A note in brackets ("Chad (the streamer)") is for the screen, not for saying.
 */
export function calledInText(label = 'Driver'): string {
  const plain = label.replace(/\s*\(.*\)$/, '');
  return isNamed(plain) ? plain : `the ${plain.toLowerCase().replace(/^the /, '')}`;
}
/** The same at the start of a sentence. */
export const calledFirst = (label?: string): string => calledInText(label).replace(/^the /, 'The ');
