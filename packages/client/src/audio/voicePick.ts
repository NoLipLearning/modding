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
