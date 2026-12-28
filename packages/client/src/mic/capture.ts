import { addMicToClip } from '../audio/sfx';
/**
 * Records what the player says while the mic key is held: raw sound (not a compressed file, so it
 * works the same in every browser), kept at 16 kHz mono, up to 8 seconds. It stays in memory only.
 */
export const MAX_SECONDS = 8;
export const RATE = 16000;

export type Clip = { samples: Float32Array; rate: number; seconds: number };

const WORKLET = `
class Tap extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor('ci-mic-tap', Tap);`;

/** Average neighbouring samples down to 16 kHz. */
export function downsample(chunks: Float32Array[], fromRate: number): Float32Array {
  let n = 0;
  for (const c of chunks) n += c.length;
  const flat = new Float32Array(n);
  let o = 0;
  for (const c of chunks) {
    flat.set(c, o);
    o += c.length;
  }
  if (fromRate <= RATE) return flat;
  const ratio = fromRate / RATE;
  const out = new Float32Array(Math.floor(flat.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio);
    const b = Math.min(flat.length, Math.floor((i + 1) * ratio));
    let s = 0;
    for (let k = a; k < b; k++) s += flat[k]!;
    out[i] = s / Math.max(1, b - a);
  }
  return out;
}

export function rms(a: ArrayLike<number>): number {
  if (!a.length) return 0;
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * a[i]!;
  return Math.sqrt(s / a.length);
}

export type Capture = ReturnType<typeof createCapture>;

export function createCapture() {
  let ctx: AudioContext | null = null;
  let stream: MediaStream | null = null;
  let chunks: Float32Array[] = [];
  let held = false;
  let frames = 0;
  let level = 0;
  let state: 'idle' | 'opening' | 'ready' | 'denied' | 'none' = 'idle';

  const onChunk = (c: Float32Array) => {
    level = Math.max(rms(c) * 3, level * 0.85);
    if (!held || !ctx) return;
    if (frames / ctx.sampleRate >= MAX_SECONDS) return;
    chunks.push(c);
    frames += c.length;
  };

  async function open(): Promise<boolean> {
    if (state === 'ready') return true;
    if (state === 'denied' || state === 'none') return false;
    if (state === 'opening') return false;
    if (!navigator.mediaDevices?.getUserMedia) {
      state = 'none';
      return false;
    }
    state = 'opening';
    try {
      // Echo cancelling on, auto-gain off: the game's own sound shouldn't come back in, and a quiet voice stays quiet.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
      });
      ctx = new AudioContext();
      // What you say with the talk key held is part of the game, so the bug clip hears it too.
      addMicToClip(stream, () => held);
      const src = ctx.createMediaStreamSource(stream);
      let ok = false;
      if (ctx.audioWorklet) {
        try {
          const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
          await ctx.audioWorklet.addModule(url);
          URL.revokeObjectURL(url);
          const node = new AudioWorkletNode(ctx, 'ci-mic-tap');
          node.port.onmessage = (e: MessageEvent<Float32Array>) => onChunk(e.data);
          const mute = ctx.createGain();
          mute.gain.value = 0;
          src.connect(node).connect(mute).connect(ctx.destination);
          ok = true;
        } catch {
          ok = false;
        }
      }
      if (!ok) {
        // Older browsers: the plain tap.
        const node = ctx.createScriptProcessor(2048, 1, 1);
        node.onaudioprocess = (e) => onChunk(new Float32Array(e.inputBuffer.getChannelData(0)));
        const mute = ctx.createGain();
        mute.gain.value = 0;
        src.connect(node).connect(mute).connect(ctx.destination);
      }
      state = 'ready';
      return true;
    } catch (err) {
      const name = (err as DOMException | undefined)?.name ?? '';
      state = name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'denied';
      return false;
    }
  }

  return {
    open,
    /** idle (never asked) | opening | ready | denied (said no) | none (no microphone). */
    get state() {
      return state;
    },
    /** 0..1 loudness of the last moments, for the level meter. */
    get level() {
      return Math.min(1, level);
    },
    get holding() {
      return held;
    },
    begin(): void {
      chunks = [];
      frames = 0;
      held = true;
      void ctx?.resume();
    },
    /** Stops recording and returns what was said (null if nothing was captured). */
    end(): Clip | null {
      held = false;
      if (!ctx || !chunks.length) return null;
      const samples = downsample(chunks, ctx.sampleRate);
      chunks = [];
      return { samples, rate: RATE, seconds: samples.length / RATE };
    },
    decay(dt: number): void {
      level *= Math.max(0, 1 - dt * 4);
    },
    close(): void {
      stream?.getTracks().forEach((t) => t.stop());
      void ctx?.close();
      ctx = null;
      stream = null;
      state = 'idle';
      // Or the next test starts with what is left of a loud voice, and hears one in silence.
      level = 0;
    },
  };
}
