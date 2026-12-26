/** A minimal WebM (Matroska) writer: one track of already-encoded VP8/VP9 frames, and one of Opus sound if there is any. */

const enc = new TextEncoder();
const bytes = (n: number, len: number): number[] => {
  const out: number[] = [];
  for (let i = len - 1; i >= 0; i--) out.push(Math.floor(n / 2 ** (8 * i)) & 0xff);
  return out;
};
/** EBML element id (already contains its length marker). */
const idBytes = (id: number): number[] => {
  const out: number[] = [];
  let v = id;
  while (v > 0) {
    out.unshift(v & 0xff);
    v = Math.floor(v / 256);
  }
  return out;
};
/** Variable-length size, always 8 bytes so sizes never need a second pass. */
const size8 = (n: number): number[] => [0x01, ...bytes(n, 7)];

function concat(parts: (Uint8Array | number[])[]): Uint8Array {
  let n = 0;
  for (const p of parts) n += p.length;
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}
const el = (id: number, ...body: (Uint8Array | number[])[]): Uint8Array => {
  const b = concat(body);
  return concat([idBytes(id), size8(b.length), b]);
};
const uint = (id: number, v: number) => {
  let len = 1;
  while (v >= 2 ** (8 * len)) len++;
  return el(id, bytes(v, len));
};
const str = (id: number, s: string) => el(id, enc.encode(s));
const f64 = (id: number, v: number) => {
  const b = new Uint8Array(8);
  new DataView(b.buffer).setFloat64(0, v);
  return el(id, b);
};

export type WebmFrame = { data: Uint8Array; timeMs: number; key: boolean };

function soundTrack(s: WebmSound): Uint8Array {
  const preSkip = new DataView(s.head.buffer, s.head.byteOffset).getUint16(10, true);
  return el(
    0xae,
    uint(0xd7, 2),
    uint(0x73c5, 2),
    uint(0x83, 2),
    str(0x86, 'A_OPUS'),
    el(0x63a2, s.head),
    uint(0x56aa, Math.round((preSkip * 1e9) / 48_000)),
    uint(0x56bb, 80_000_000),
    el(0xe1, f64(0xb5, 48_000), uint(0x9f, s.channels)),
  );
}

/** Encoded Opus packets (48 kHz) and the codec's own header, as the encoder hands them over. */
export type WebmSound = { packets: readonly WebmFrame[]; head: Uint8Array; channels: number };

/** The header of an Opus stream, for an encoder that doesn't give one. */
export function opusHead(channels: number, preSkip = 312): Uint8Array {
  const b = new Uint8Array(19);
  b.set(enc.encode('OpusHead'));
  b[8] = 1;
  b[9] = channels;
  const v = new DataView(b.buffer);
  v.setUint16(10, preSkip, true);
  v.setUint32(12, 48_000, true);
  return b;
}

/** Builds the whole file in memory (a short clip is a few MB). */
export function buildWebm(
  codec: 'V_VP8' | 'V_VP9',
  width: number,
  height: number,
  frames: readonly WebmFrame[],
  durationMs: number,
  sound?: WebmSound,
): Uint8Array {
  const header = el(
    0x1a45dfa3,
    uint(0x4286, 1),
    uint(0x42f7, 1),
    uint(0x42f2, 4),
    uint(0x42f3, 8),
    str(0x4282, 'webm'),
    uint(0x4287, 4),
    uint(0x4285, 2),
  );
  const info = el(
    0x1549a966,
    uint(0x2ad7b1, 1_000_000),
    f64(0x4489, durationMs),
    str(0x4d80, 'ci'),
    str(0x5741, 'ci'),
  );
  const tracks = el(
    0x1654ae6b,
    el(
      0xae,
      uint(0xd7, 1),
      uint(0x73c5, 1),
      uint(0x83, 1),
      str(0x86, codec),
      el(0xe0, uint(0xb0, width), uint(0xba, height)),
    ),
    ...(sound ? [soundTrack(sound)] : []),
  );
  const packets = sound?.packets ?? [];
  let a = 0;
  const clusters: Uint8Array[] = [];
  let i = 0;
  while (i < frames.length) {
    const base = frames[i]!.timeMs;
    const blocks: Uint8Array[] = [];
    const block = (track: number, f: WebmFrame) => {
      const rel = Math.round(f.timeMs - base);
      blocks.push(el(0xa3, [0x80 | track, ...bytes(rel & 0xffff, 2), f.key ? 0x80 : 0], f.data));
    };
    // A new cluster at each key frame keeps block times within the signed 16-bit offset.
    do {
      block(1, frames[i]!);
      i++;
      // The sound up to the next picture goes with this one.
      const till = frames[i]?.timeMs ?? Infinity;
      while (a < packets.length && packets[a]!.timeMs < till) block(2, packets[a++]!);
    } while (i < frames.length && !frames[i]!.key);
    clusters.push(el(0x1f43b675, uint(0xe7, Math.round(base)), ...blocks));
  }
  return concat([header, el(0x18538067, info, tracks, ...clusters)]);
}
