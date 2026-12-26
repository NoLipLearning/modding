import { describe, expect, it } from 'vitest';
import { buildWebm, opusHead, type WebmFrame } from '../src/video/webm';

const pic = (timeMs: number, key = false): WebmFrame => ({ data: new Uint8Array([1, 2, 3]), timeMs, key });
const snd = (timeMs: number): WebmFrame => ({ data: new Uint8Array([9, 9]), timeMs, key: true });
const has = (b: Uint8Array, s: string) => Buffer.from(b).includes(s);

/** Every block in the file, in order: which track it belongs to and its time in ms. */
function blocks(file: Uint8Array): { track: number; at: number }[] {
  const out: { track: number; at: number }[] = [];
  const size = (i: number) => {
    let n = 1;
    while (n < 8 && !(file[i]! & (0x80 >> (n - 1)))) n++;
    let v = file[i]! & (0xff >> n);
    let unknown = v === 0xff >> n;
    for (let k = 1; k < n; k++) {
      v = v * 256 + file[i + k]!;
      if (file[i + k] !== 0xff) unknown = false;
    }
    return { n, v: unknown ? -1 : v };
  };
  let base = 0;
  let i = 0;
  while (i < file.length) {
    let n = 1;
    while (n < 4 && !(file[i]! & (0x80 >> (n - 1)))) n++;
    let id = 0;
    for (let k = 0; k < n; k++) id = id * 256 + file[i + k]!;
    const s = size(i + n);
    const body = i + n + s.n;
    // Step into the segment and its clusters, over everything else.
    if (id === 0x18538067 || id === 0x1f43b675) {
      i = body;
      continue;
    }
    if (id === 0xe7) {
      base = 0;
      for (let k = 0; k < s.v; k++) base = base * 256 + file[body + k]!;
    }
    if (id === 0xa3) {
      const rel = new DataView(file.buffer, file.byteOffset + body + 1, 2).getInt16(0);
      out.push({ track: file[body]! & 0x7f, at: base + rel });
    }
    i = body + s.v;
  }
  return out;
}

describe('the sound in a saved clip', () => {
  const frames = Array.from({ length: 90 }, (_, i) => pic(i * 33, i % 60 === 0));

  it('is a second track, laid in step with the pictures', () => {
    const packets = Array.from({ length: 150 }, (_, i) => snd(i * 20));
    const file = buildWebm('V_VP9', 64, 36, frames, 3000, { packets, head: opusHead(2), channels: 2 });
    expect(has(file, 'A_OPUS')).toBe(true);
    expect(has(file, 'OpusHead')).toBe(true);
    const all = blocks(file);
    expect(all.filter((b) => b.track === 1)).toHaveLength(90);
    expect(all.filter((b) => b.track === 2)).toHaveLength(150);
    // A player reads the file front to back, so neither track may run ahead of the other.
    for (let i = 1; i < all.length; i++) expect(all[i]!.at).toBeGreaterThanOrEqual(all[i - 1]!.at);
  });

  it('is left out where the browser has none to give, and the pictures are untouched', () => {
    const file = buildWebm('V_VP8', 64, 36, frames, 3000);
    expect(has(file, 'A_OPUS')).toBe(false);
    expect(blocks(file)).toHaveLength(90);
  });
});
