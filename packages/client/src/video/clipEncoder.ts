import { buildWebm, opusHead, type WebmFrame, type WebmSound } from './webm';

/** Turns a stream of canvas frames into a downloadable video file. */
export type ClipEncoder = {
  /** Adds the canvas as the next frame; resolves when the encoder can take another. */
  frame(i: number): Promise<void>;
  /** Ends the file, with the clip's sound when there is any (only where `takesSound`). */
  finish(sound?: AudioBuffer | null): Promise<{ blob: Blob; ext: string }>;
  cancel(): void;
  readonly kind: 'webcodecs' | 'recorder';
  /** Sound can go in the file here; a recorder films in real time and has no use for a finished track. */
  readonly takesSound: boolean;
};

const OPUS = { codec: 'opus', sampleRate: 48_000, numberOfChannels: 2, bitrate: 128_000 };

async function canEncodeSound(): Promise<boolean> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return false;
  try {
    return !!(await AudioEncoder.isConfigSupported(OPUS)).supported;
  } catch {
    return false;
  }
}

/** The whole soundtrack as Opus packets. */
async function encodeSound(buf: AudioBuffer): Promise<WebmSound> {
  const packets: WebmFrame[] = [];
  let head: Uint8Array | null = null;
  let error: unknown = null;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      packets.push({ data, timeMs: chunk.timestamp / 1000, key: true });
      const d = meta?.decoderConfig?.description;
      if (d && !head)
        head = ArrayBuffer.isView(d)
          ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength).slice()
          : new Uint8Array(d).slice();
    },
    error: (e) => (error = e),
  });
  encoder.configure(OPUS);
  const chans = [0, 1].map((c) => buf.getChannelData(Math.min(c, buf.numberOfChannels - 1)));
  const step = OPUS.sampleRate / 10;
  for (let at = 0; at < buf.length && !error; at += step) {
    const n = Math.min(step, buf.length - at);
    const data = new Float32Array(n * 2);
    chans.forEach((ch, c) => data.set(ch.subarray(at, at + n), c * n));
    const a = new AudioData({
      format: 'f32-planar',
      sampleRate: OPUS.sampleRate,
      numberOfFrames: n,
      numberOfChannels: 2,
      timestamp: Math.round((at * 1e6) / OPUS.sampleRate),
      data,
    });
    encoder.encode(a);
    a.close();
  }
  await encoder.flush();
  if (error) throw error;
  encoder.close();
  return { packets, head: head ?? opusHead(2), channels: 2 };
}

function isEmbedded(): boolean {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

/** The most a clip may weigh while it is being made (a 30 second clip is about 15 MB). */
export const CLIP_MAX_BYTES = 48_000_000;

const CODECS = [
  { enc: 'vp09.00.10.08', mkv: 'V_VP9' as const },
  { enc: 'vp8', mkv: 'V_VP8' as const },
];
const RECORDER_TYPES = [
  ['video/webm;codecs=vp9', 'webm'],
  ['video/webm', 'webm'],
  ['video/mp4', 'mp4'],
] as const;

/** Why a clip can't be made here, or null when it can. */
export function clipUnsupported(canvas: HTMLCanvasElement): string | null {
  if (isEmbedded())
    return 'Downloads are blocked in an embedded page. Open the game in its own browser tab to share a clip.';
  const hasRecorder = typeof MediaRecorder !== 'undefined' && typeof canvas.captureStream === 'function';
  if (typeof VideoEncoder === 'undefined' && !hasRecorder)
    return 'This browser cannot record video. Try a recent Chrome, Edge, Firefox or Safari.';
  return null;
}

async function pickCodec(w: number, h: number, fps: number, bitrate: number) {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;
  for (const c of CODECS) {
    try {
      const cfg = { codec: c.enc, width: w, height: h, framerate: fps, bitrate };
      if ((await VideoEncoder.isConfigSupported(cfg)).supported) return { ...c, cfg };
    } catch {
      /* try the next one */
    }
  }
  return null;
}

/**
 * Deterministic encoding: every frame is stamped with its own time, so a slow machine only makes the
 * clip take longer to render, never choppy. Falls back to recording the canvas in real time where
 * WebCodecs can't do VP8/VP9 (Safari writes mp4 that way).
 */
export async function createClipEncoder(canvas: HTMLCanvasElement, fps: number): Promise<ClipEncoder | null> {
  const w = canvas.width;
  const h = canvas.height;
  const codec = await pickCodec(w, h, fps, 4_000_000);
  if (codec) {
    const takesSound = await canEncodeSound();
    const out: WebmFrame[] = [];
    let error: unknown = null;
    const encoder = new VideoEncoder({
      output: (chunk) => {
        const data = new Uint8Array(chunk.byteLength);
        chunk.copyTo(data);
        bytes += data.byteLength;
        out.push({ data, timeMs: chunk.timestamp / 1000, key: chunk.type === 'key' });
      },
      error: (e) => (error = e),
    });
    encoder.configure(codec.cfg);
    let n = 0;
    let bytes = 0;
    return {
      kind: 'webcodecs',
      takesSound,
      async frame(i) {
        if (error) throw error;
        // The whole clip sits in memory until it is saved: stop before that gets out of hand.
        if (bytes > CLIP_MAX_BYTES)
          throw new Error('The clip got too big for this device. Try a shorter one.');
        const vf = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps) });
        encoder.encode(vf, { keyFrame: n % 60 === 0 });
        vf.close();
        n++;
        while (encoder.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 4));
      },
      async finish(sound) {
        await encoder.flush();
        if (error) throw error;
        encoder.close();
        out.sort((a, b) => a.timeMs - b.timeMs);
        // A soundtrack that fails costs the sound, never the clip.
        const track = sound ? await encodeSound(sound).catch(() => undefined) : undefined;
        const file = buildWebm(codec.mkv, w, h, out, (n * 1000) / fps, track);
        return { blob: new Blob([file as BlobPart], { type: 'video/webm' }), ext: 'webm' };
      },
      cancel() {
        try {
          encoder.close();
        } catch {
          /* already closed */
        }
      },
    };
  }
  if (typeof MediaRecorder === 'undefined' || typeof canvas.captureStream !== 'function') return null;
  const choice = RECORDER_TYPES.find(([t]) => MediaRecorder.isTypeSupported(t));
  if (!choice) return null;
  const stream = canvas.captureStream(0);
  const track = stream.getVideoTracks()[0] as (MediaStreamTrack & { requestFrame?: () => void }) | undefined;
  const rec = new MediaRecorder(stream, { mimeType: choice[0], videoBitsPerSecond: 4_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const stopped = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start();
  return {
    kind: 'recorder',
    takesSound: false,
    async frame() {
      track?.requestFrame?.();
      await new Promise((r) => setTimeout(r, 1000 / fps));
    },
    async finish() {
      rec.stop();
      await stopped;
      return { blob: new Blob(chunks, { type: choice[0].split(';')[0] }), ext: choice[1] };
    },
    cancel() {
      try {
        rec.stop();
      } catch {
        /* already stopped */
      }
    },
  };
}
