import type { SimEvent, Vec3 } from '@ci/shared';
import { sfx } from './sfx';

/**
 * Things that are seen to happen and once made no sound at all (Dec 24): something let go of, broken or got
 * out of the trunk, a landing. `at`: where the one doing it is; left out, it is your own hands and feet.
 */
export function smallSound(e: SimEvent, at?: Vec3): void {
  switch (e.type) {
    case 'coneHit':
      sfx.clatter(e.pos);
      break;
    case 'drop':
      sfx.clatter({ ...e.pos, y: 0.1 });
      break;
    case 'stripTaken':
    case 'stripStowed':
      sfx.clatter(at);
      break;
    case 'trunkOpened':
      sfx.door(at, 'door', true);
      break;
    case 'longGun':
      sfx.door(at, 'door', e.how === 'taken');
      break;
    case 'hordeProp':
      if (e.phase !== 'break') break;
      if (e.kind === 'bottle') sfx.glass(at);
      else sfx.kick(at);
      break;
    case 'emsShock':
      // The paddles: the same crackle as a taser.
      sfx.taser(e.at);
      break;
    case 'mess':
      sfx.kick(e.at);
      sfx.clatter(e.at);
      break;
    case 'carSkid':
      sfx.skid(e.at);
      break;
    case 'land':
      if (e.hard) sfx.thud(at);
      break;
    default:
  }
}

/** Shot, struck or run through: somebody who dies of it is heard to, whoever they are. */
export function lastBreath(at: Vec3, pick?: number): void {
  sfx.voice(['dying_groan'], at, 0.9, 0.2, pick);
}

/** How hard a car crash is felt here: 1 behind the wheel, less and less on foot nearby, 0 across the street. */
export function crashFelt(at: Vec3, ear: Vec3, inside: boolean): number {
  if (inside) return 1;
  return Math.max(0, 0.4 * (1 - Math.hypot(at.x - ear.x, at.z - ear.z) / 12));
}
