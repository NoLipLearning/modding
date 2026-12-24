import type { Vec3 } from '@ci/shared';
import { PARTNER, type ShiftLine } from '@ci/sim';
import { say, type Spoken } from './speech';
import { SERGEANT } from '../hud/tutorial';

/**
 * Plays one line of the shift's radio: dispatch with the squelch and its voice, your own replies
 * in your voice, and things you notice as a caption only.
 */
export function voiceShiftLine(
  l: ShiftLine,
  caption: (who: string, text: string, spoken: Spoken | Promise<Spoken | null>) => void,
  /** Where you are: a passer-by further off is quieter. */
  ear?: Vec3,
): void {
  if (l.who === 'partner') {
    return caption(PARTNER.toUpperCase(), l.text, say(l.text, 'civilian', false, 1, undefined, 'dale'));
  }
  if (l.who === 'sergeant') {
    return caption(SERGEANT, l.text, say(l.text, 'dispatch', false, 1, undefined, 'dozer'));
  }
  if (l.who === 'local') {
    if (l.at) {
      const d = ear ? Math.hypot(l.at.x - ear.x, l.at.z - ear.z) : 0;
      const vol = Math.min(1, 6 / Math.max(6, d));
      return caption('PASSER-BY', l.text, say(l.text, 'civilian', false, vol, l.at, l.slot));
    }
    return caption((l.name ?? 'Passer-by').toUpperCase(), l.text, say(l.text, 'civilian', false));
  }
  if (l.who === 'notice') return caption('NOTICE', l.text, { seconds: 5.4, ended: null });
  const spoken = say(
    l.text,
    l.who === 'dispatch' ? 'dispatch' : 'officer',
    false,
    1,
    undefined,
    l.who === 'dispatch' ? 'dispatch' : undefined,
  );
  caption(l.who === 'dispatch' ? 'DISPATCH' : 'YOU', l.text, spoken);
}
