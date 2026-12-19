/** Read a short window from the decoded dialogue before it is mixed with other sounds.
 * The four steps share face textures. No analyser nodes or work on silent NPCs. */
export function mouthStep(samples: Float32Array, hz: number, at: number): number {
  const start = Math.max(0, Math.floor((at - 0.026) * hz));
  const end = Math.min(samples.length, Math.ceil((at + 0.034) * hz));
  let energy = 0,
    n = 0;
  for (let i = start; i < end; i += 8) {
    const x = samples[i]!;
    energy += x * x;
    n++;
  }
  const rms = Math.sqrt(energy / Math.max(1, n));
  return rms < 0.009 ? 0 : rms < 0.038 ? 1 : rms < 0.095 ? 2 : 3;
}

export class MouthTrack {
  private readonly active = new Map<string, () => number>();
  start(
    slot: string,
    clock: () => number,
    pcm: Float32Array,
    hz: number,
    from: number,
    length: number,
    rate: number,
  ) {
    // AudioBufferSourceNode.start can detach getChannelData's backing array.
    // Save only the small envelope, never a second copy of the recording.
    const steps = new Uint8Array(Math.ceil(length * 50) + 1);
    for (let i = 0; i < steps.length; i++) steps[i] = mouthStep(pcm, hz, from + i / 50);
    const began = clock();
    const current = () => {
      const elapsed = (clock() - began) * rate;
      if (elapsed < 0 || elapsed >= length) return 0;
      return steps[Math.round(elapsed * 50)] ?? 0;
    };
    this.active.set(slot, current);
    return () => {
      if (this.active.get(slot) === current) this.active.delete(slot);
    };
  }
  read(slot: string) {
    return this.active.get(slot)?.() ?? 0;
  }
  clear() {
    this.active.clear();
  }
}
export const mouths = new MouthTrack();
