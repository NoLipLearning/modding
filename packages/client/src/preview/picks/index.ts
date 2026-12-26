// PREVIEW ONLY: /picks.html?show=brace|domino|getup|slow... window.frameAt(seconds) plays on and draws.
import { q } from './kit';
import { falls } from './falls';
import { people } from './people';
import { fights } from './fights';
import { crews } from './crews';
import { drive } from './drive';
import { town } from './town';
import { chaos } from './chaos';
import { promo } from './promo';

const shows: Record<string, () => void | Promise<void>> = {
  ...falls,
  ...people,
  ...fights,
  ...crews,
  ...drive,
  ...town,
  ...chaos,
  ...promo,
};
void shows[q.get('show') ?? 'brace']!();
