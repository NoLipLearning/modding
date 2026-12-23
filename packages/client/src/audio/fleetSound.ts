import type { SimEvent, Vec3 } from '@ci/shared';
import type { Frame } from '@ci/sim';
import { sfx, synth } from './sfx';

/** What fleet services' drone sounds like: rotors that come and go with it, the welder, and the crate. */
export function createFleetSound(): { event(e: SimEvent, mine: boolean): void; update(f: Frame): void } {
  let beat = -1;
  return {
    event(e, mine) {
      if (e.type === 'crateDown') sfx.crate({ ...e.at, y: 0.2 });
      else if (e.type === 'cruiserFixed') sfx.fixed({ ...e.at, y: 1 });
      else if (e.type === 'ammoTaken' && mine) sfx.stockUp();
    },
    update(f) {
      const b = Math.floor(f.t * 4);
      if (b === beat) return;
      beat = b;
      for (const n of f.fleet?.drones ?? []) {
        const at: Vec3 = n.pos;
        const d = synth.out(at);
        // Four rotors never quite in tune with each other. One swell a quarter second, so it stops by itself.
        const wob = 1 + Math.sin(f.t * 2.7) * 0.04;
        synth.noiseSwell(d, 420 * wob, 'bandpass', 5, 0.5);
        synth.noiseSwell(d, 1150 * wob, 'bandpass', 7, 0.28);
        synth.noiseSwell(d, 2600, 'bandpass', 0.8, 0.05);
        if (n.fixing !== undefined && Math.sin(f.t * 5.3) > -0.75)
          for (let i = 0; i < 4; i++)
            synth.noiseHit(d, 0.05, 5200, 2400, 0.22, 'bandpass', 1.6, Math.random() * 0.24);
      }
    },
  };
}
