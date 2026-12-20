/**
 * A steady number for one person (their voice slot, such as "bar-fight/driver"), used to choose
 * which recorded yelp, scream or groan they make. The same person always gets the same recording,
 * so a suspect's voice never jumps to someone else's mid-call (ChatGPT's bug list, Dec 19).
 */
export function voicePick(slot: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < slot.length; i++) {
    h ^= slot.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

/**
 * How fast (and so how high) one person's recorded yelps play: 0.84 to 1.16, fixed per person.
 * Eric and his coworker recorded every grunt, so without this every suspect sounds like the same two men
 * (Eric, Dec 20: "change them for different people"). No person (undefined) plays as recorded.
 */
export function voiceRate(pick?: number): number {
  if (pick === undefined) return 1;
  return 0.84 + ((pick >>> 11) % 33) / 100;
}
