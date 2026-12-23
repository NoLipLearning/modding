import type { Expression } from './expressions';

/** A face for a line nobody wrote one for, from its words. Strongest first; undefined for plain talk. */
const SAID: readonly [RegExp, Expression][] = [
  [/\b(don't shoot|don't kill|oh my god|oh god)\b/i, 'terrified'],
  [/\b(ow|aah|that hurts|my (leg|arm|eyes|wrist|back))\b/i, 'hurt'],
  [/\b(bless you|thank you|thanks|appreciate)\b/i, 'grateful'],
  [/\b(ha|haha|funny|hilarious)\b/i, 'amused'],
  [/\b(get off|back off|shut up|get out|leave me alone|screw you)\b/i, 'snarling'],
  [/\b(sorry|my bad|my fault|embarrassing)\b/i, 'sheepish'],
  [/\b(please|i'm begging|come on, man)\b/i, 'pleading'],
  [/\b(are you serious|seriously|are you kidding|you're kidding|unbelievable|excuse me)\b/i, 'disbelief'],
  [/\b(lawyer|sue|my rights|badge number|supervisor)\b/i, 'defiant'],
  [/\b(i swear|honest|i didn't|wasn't me|never touched)\b/i, 'innocent'],
  [/\b(liar|lying|he started|she started|his fault|her fault|ask him|ask her)\b/i, 'judgmental'],
  [/\b(disgusting|gross|smells?|stinks?|puke)\b/i, 'disgusted'],
  [/\b(oh no|wait, wait|hey, hey|whoa|watch out)\b/i, 'alarmed'],
  [/\b(tired|all night|long day|whatever|fine\b)/i, 'resigned'],
  [/\b(i think|i guess|let me think|what was it|i don't remember)\b/i, 'remembering'],
  [/\b(yeah, right|sure you|oh, great|good for you)\b/i, 'sarcastic'],
  [/^(huh|what|wait)\b.*\?/i, 'confused'],
];
export function guessFace(text: string): Expression | undefined {
  for (const [words, face] of SAID) if (words.test(text)) return face;
  if (/!$/.test(text) && text.length > 6) return 'yelling';
  if (/\?$/.test(text)) return 'skeptical';
  return undefined;
}

/** Plain talk still isn't said with a blank face: it's said in the mood they came with. */
const PLAIN: Record<string, readonly Expression[]> = {
  nervous: ['sheepish', 'dreading', 'forcedSmile'],
  hostile: ['stubborn', 'irritated', 'resentful'],
  drunk: ['spacedOut', 'goofy', 'confused'],
  calm: ['skeptical', 'resigned', 'deadpan'],
};
export function plainFace(text: string, temper = 'calm'): Expression {
  const faces = PLAIN[temper] ?? PLAIN.calm!;
  return faces[text.length % faces.length]!;
}
