import type { Space } from './acoustics';

export const SPACES: readonly Space[] = ['outdoors', 'small', 'hall'];
/**
 * How much reverb each space adds, and the impulse shape: [seconds, decay rate, echo taps (sparse slap)].
 * Outdoors has no slap taps any more: playtesters heard them as a weird repeating echo on every sound.
 */
export const WET: Record<Space, number> = { outdoors: 0.25, small: 0.45, hall: 0.65 };
export const IMPULSE: Record<Space, [number, number, number]> = {
  outdoors: [0.7, 7, 0],
  small: [0.4, 12, 0],
  hall: [1.6, 3.2, 0],
};

/** A synthesized impulse response: decaying noise (plus a few distinct echoes outdoors). */
export function makeImpulse(c: AudioContext, space: Space): AudioBuffer {
  const [secs, decay, taps] = IMPULSE[space];
  const n = Math.floor(c.sampleRate * secs);
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < n; i++) {
      const t = i / c.sampleRate;
      const env = Math.exp(-decay * t) * (1 - Math.exp(-t * 400));
      // Outdoors the tail is thin and short; indoors it is a fuller wash.
      d[i] = (Math.random() * 2 - 1) * env * (space === 'outdoors' ? 0.25 : 0.7);
    }
    for (let k = 1; k <= taps; k++) {
      const at = Math.floor(c.sampleRate * (0.09 * k * k + 0.05 + Math.random() * 0.03));
      for (let j = 0; j < 220 && at + j < n; j++)
        d[at + j]! += ((Math.random() * 2 - 1) * Math.exp(-j / 60) * 0.7) / k;
    }
  }
  return buf;
}
