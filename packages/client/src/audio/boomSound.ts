import type { SimEvent } from '@ci/shared';
import { sfx, synth } from './sfx';

/** An ambulance blowing up: the crack, the roar, a long low tail, its siren giving out, and bits of it coming down. */
export function boomSound(e: SimEvent): void {
  if (e.type !== 'emsBoom') return;
  const d = synth.out(e.at);
  synth.noiseHit(d, 0.1, 3600, 500, 1, 'lowpass', 0.8);
  synth.noiseHit(d, 1.1, 1100, 55, 1.5, 'lowpass', 0.7, 0.01);
  synth.tone(d, 105, 0.6, 1, 'sine', 30);
  synth.noiseHit(d, 2.6, 260, 40, 0.7, 'lowpass', 0.7, 0.35);
  synth.tone(d, 900, 1.9, 0.12, 'sawtooth', 70, 0.35);
  sfx.boom(e.at);
  // What went up comes down again, and the wheel is still going.
  [0.85, 1.15, 1.5, 2.1].forEach((s, i) => {
    synth.noiseHit(d, 0.09, 3200 - i * 500, 900, 0.45, 'bandpass', 3, s);
    synth.tone(d, 1300 - i * 170, 0.16, 0.12, 'triangle', 700, s);
  });
  for (let i = 0; i < 7; i++) synth.tone(d, 520, 0.05, 0.08, 'triangle', 430, 5 + 0.34 * (1 - Math.pow(0.8, i)) * 3); // prettier-ignore
}
