import type { SimEvent, Vec3 } from '@ci/shared';
import { sfx } from './sfx';

/** The sound of a scene script's stage direction, if it has one. */
export function sceneSound(e: Extract<SimEvent, { type: 'scene' }>, at?: Vec3): void {
  // A jump ahead in the day is nobody pressing a button.
  if (e.cue === 'camOff' && e.later) return;
  if (e.cue === 'camOff' || e.cue === 'camOn') sfx.camOff();
  else if (e.cue === 'sound' && e.id === 'phone') sfx.phone(at);
  else if (e.cue === 'sound' && e.id === 'carDoor') sfx.door(at, 'door', false);
  else if (e.cue === 'sound' && e.id === 'crinkle') sfx.crinkle(at);
  else if (e.cue === 'sound' && e.id === 'squish') sfx.squish(at);
}
