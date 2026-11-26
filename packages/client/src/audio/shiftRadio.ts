import type { ShiftLine } from '@ci/sim';
import { sfx } from './sfx';
import { say } from './speech';

/**
 * Plays one line of the shift's radio: dispatch with the squelch and its voice, your own replies
 * in your voice, and things you notice as a caption only.
 */
export function voiceShiftLine(
  l: ShiftLine,
  caption: (who: string, text: string, dur: number) => void,
): void {
  if (l.who === 'notice') return caption('NOTICE', l.text, 6);
  if (l.who === 'dispatch') sfx.radio(Math.min(6, l.text.length * 0.06));
  caption(l.who === 'dispatch' ? 'DISPATCH' : 'YOU', l.text, Math.max(4, l.text.length * 0.065));
  say(l.text, l.who === 'dispatch' ? 'dispatch' : 'officer', l.who === 'officer');
}
