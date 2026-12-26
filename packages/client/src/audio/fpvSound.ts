import type { SimEvent } from '@ci/shared';
import { fpvOf, type Frame } from '@ci/sim';
import { sfx, synth } from './sfx';

/**
 * The racing drone's sounds. Four small props scream higher with the throttle; from inside the goggles it is
 * right in the ears, and the wind comes up with speed. Everything stops by itself when no frame asks for it.
 */
export function createFpvSound(): {
  /** `me`: whose ears these are (an officer's number). */
  event(e: SimEvent, me: number): void;
  /** `flown`: whose drone the picture comes from, or -1 when it is nobody's. */
  update(f: Frame, flown: number): void;
} {
  let beat = -1;
  let warned = -1;
  return {
    event(e, me) {
      if (e.type === 'fpvSwipe') {
        // Somebody else's: only that one's props are heard, from where they are (see `update`).
        if ((e.oi ?? 0) !== me) return;
        // The props going past an ear.
        const d = synth.out(undefined);
        synth.noiseHit(d, 0.34, 1500, 380, 0.3, 'bandpass', 1.4);
        synth.tone(d, 720, 0.3, 0.05, 'sawtooth', 340);
      } else if (e.type === 'fpvBump') {
        const d = synth.out(e.at);
        synth.noiseHit(d, 0.07, 3800, 900, 0.5, 'bandpass', 1.6);
        if (e.dead) {
          sfx.clatter(e.at);
          synth.noiseHit(d, 0.5, 6500, 500, 0.4, 'highpass', 0.6, 0.04);
        } else
          for (let i = 0; i < 4; i++)
            synth.noiseHit(d, 0.03, 5200, 3000, 0.22, 'bandpass', 3, 0.05 + i * 0.035);
      } else if (e.type === 'fpvSwat') {
        synth.noiseHit(synth.out(e.at), 0.14, 700, 120, 0.8);
      } else if (e.type === 'fpvNet') {
        if (e.left < 0 && (e.oi ?? 0) !== me) return;
        const d = synth.out(e.at);
        if (e.left < 0) synth.noiseHit(d, 0.03, 2400, 1200, 0.25, 'bandpass', 4);
        else if (e.si === undefined) {
          // Gas thump, then the cord paying out.
          synth.noiseHit(d, 0.12, 900, 120, 0.8);
          synth.noiseHit(d, 0.3, 3200, 1200, 0.22, 'bandpass', 1.2, 0.05);
        } else {
          synth.noiseHit(d, 0.16, 500, 90, 0.8);
          for (let i = 0; i < 4; i++)
            synth.noiseHit(d, 0.05, 2600, 1500, 0.2, 'bandpass', 4, 0.04 + i * 0.05);
        }
      } else if (e.type === 'fpvBonk') {
        // Two heads, one hollow knock.
        const d = synth.out(e.at);
        synth.tone(d, 310, 0.16, 0.5, 'sine', 170);
        synth.tone(d, 640, 0.07, 0.25, 'triangle', 420);
        synth.noiseHit(d, 0.05, 900, 300, 0.5, 'bandpass', 2);
      } else if (e.type === 'fpvPop') {
        // A cork, then the cords going past.
        const d = synth.out(e.at);
        synth.tone(d, 260, 0.09, 0.45, 'sine', 720);
        synth.noiseHit(d, 0.05, 1800, 700, 0.4, 'bandpass', 2);
        for (let i = 0; i < 5; i++)
          synth.noiseHit(d, 0.05, 3000 - i * 300, 1500, 0.18, 'bandpass', 4, 0.08 + i * 0.06);
      } else if (e.type === 'fpvPhase' && (e.to === 'fly' || (e.to === 'spare' && (e.oi ?? 0) === me))) {
        // The three notes the motors play when they are armed.
        [523, 659, 784].forEach((n, i) =>
          synth.tone(synth.out(undefined), n, 0.11, 0.07, 'square', n, i * 0.12),
        );
      }
    },
    update(f, flown) {
      const b = Math.floor(f.t * 4);
      if (b === beat) return;
      beat = b;
      const all = f.fpv;
      if (!all) return;
      const whine = (n: Pick<typeof all, 'pos' | 'dead' | 'throttle' | 'off'>, mine: boolean) => {
        if (n.off || n.dead || n.throttle <= 0.03) return;
        const d = synth.out(mine ? undefined : n.pos);
        const k = mine ? 0.34 : 0.8;
        const hz = 330 + n.throttle * 520;
        for (const [m, q, v] of [
          [1, 14, 0.5],
          [1.03, 16, 0.4],
          [2.02, 14, 0.3],
          [4.1, 9, 0.14],
        ] as const)
          // prettier-ignore
          synth.noiseSwell(d, hz * m * (1 + Math.sin(f.t * 2.7 + m) * 0.02), 'bandpass', q, v * k * (0.55 + n.throttle * 0.6));
      };
      // The first flight is one drone's.
      const drones = all.phase === 'tour' ? [all] : [all, ...(all.wing ?? [])];
      drones.forEach((n, i) => whine(n, all.phase === 'tour' ? flown >= 0 : i === flown));
      if (flown < 0) return;
      const n = fpvOf(all, flown)!;
      const d = synth.out(undefined);
      synth.noiseSwell(d, 500 + n.speed * 45, 'lowpass', 0.6, Math.min(0.16, n.speed * 0.009));
      if (n.snow > 0.12) synth.noiseSwell(d, 3400, 'highpass', 0.5, n.snow * 0.1);
      // The battery beeps at the pilot, faster toward the end.
      if (n.phase !== 'fly' || n.battery > 0.2) return;
      const every = n.battery < 0.08 ? 2 : 4;
      if (b % every === 0 && b !== warned) synth.tone(d, 1900, 0.07, 0.06, 'square');
      warned = b;
    },
  };
}
