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

/** What the lips do on a sound: nothing special, spread (E), rounded (O), shut (M, B, P), lip to teeth (F, V). */
export const LIPS = { plain: 0, wide: 1, round: 2, shut: 3, teeth: 4 } as const;
/** How wide and how tall each makes the mouth. */
export const LIP_W = [1, 1.14, 0.5, 1, 0.92];
export const LIP_H = [1, 0.8, 1.35, 1, 0.7];
/** An opening and a lip shape in one number, which is what a face is drawn from. */
export const mouthShape = (v: number) => ({ open: v & 3, lips: v >> 2 });

/** The letters of a line as the sounds a mouth shows, so many of each as it takes to say. */
export function lipsOf(text: string): { lips: number; open: number }[] {
  const out: { lips: number; open: number }[] = [];
  const say = (lips: number, open: number, n: number) => {
    for (let i = 0; i < n; i++) out.push({ lips, open });
  };
  const s = text.toLowerCase();
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    const two = s.slice(i, i + 2);
    if (['oo', 'ou', 'ow', 'wh'].includes(two)) {
      say(LIPS.round, 2, 3);
      i++;
    } else if (['ee', 'ea', 'ie', 'ey', 'ay', 'ai'].includes(two)) {
      say(LIPS.wide, 2, 3);
      i++;
    } else if (c === 'a') say(LIPS.plain, 3, 2);
    else if ('ei'.includes(c)) say(LIPS.wide, 2, 2);
    else if ('ouw'.includes(c)) say(LIPS.round, 2, 2);
    else if ('mbp'.includes(c)) say(LIPS.shut, 0, 2);
    else if ('fv'.includes(c)) say(LIPS.teeth, 1, 2);
    else if (/[a-z]/.test(c)) say('szty'.includes(c) ? LIPS.wide : LIPS.plain, 1, 1);
    else if (',.?!'.includes(c)) say(LIPS.shut, 0, 4);
    else if (c === ' ') say(LIPS.plain, 0, 1);
    else if (/[0-9]/.test(c)) say(LIPS.wide, 2, 4);
  }
  return out;
}

export class MouthTrack {
  /** On calls that are acted out, the lips fit the words, and move even where a line has no recording. */
  shaped = false;
  private readonly active = new Map<string, () => number>();
  start(
    slot: string,
    clock: () => number,
    pcm: Float32Array,
    hz: number,
    from: number,
    length: number,
    rate: number,
    text = '',
  ) {
    const lips = this.shaped ? lipsOf(text) : [];
    // AudioBufferSourceNode.start can detach getChannelData's backing array.
    // Save only the small envelope, never a second copy of the recording.
    const steps = new Uint8Array(Math.ceil(length * 50) + 1);
    for (let i = 0; i < steps.length; i++) steps[i] = mouthStep(pcm, hz, from + i / 50);
    const began = clock();
    const current = () => {
      const elapsed = (clock() - began) * rate;
      if (elapsed < 0 || elapsed >= length) return 0;
      const open = steps[Math.round(elapsed * 50)] ?? 0;
      const lip = lips[Math.floor((elapsed / length) * lips.length)];
      // The sound says how loud, the words say what shape: lips meet on an M however loud it is.
      if (!lip || !open) return open;
      return lip.lips === LIPS.shut ? 0 : open + lip.lips * 4;
    };
    this.active.set(slot, current);
    return () => {
      if (this.active.get(slot) === current) this.active.delete(slot);
    };
  }
  /** A line with no recording yet: the mouth goes by its letters. Returns how to stop it. */
  mime(slot: string, text: string, seconds: number, clock: () => number) {
    const lips = lipsOf(text);
    const began = clock();
    const current = () => {
      const lip = lips[Math.floor(((clock() - began) / seconds) * lips.length)];
      return lip?.open ? lip.open + lip.lips * 4 : 0;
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
