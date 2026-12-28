/** A message with long lists of numbers in it, as words and one row of bytes: that is how it gets from one engine to another. */
const KINDS = { Float32Array, Uint8Array, Uint16Array, Uint32Array, Float64Array, Int32Array };
type Kind = keyof typeof KINDS;
type Numbers = InstanceType<(typeof KINDS)[Kind]>;
type Place = { $: Kind; at: number; n: number };

export function pack(what: unknown): [string, Uint8Array] {
  const all: Numbers[] = [];
  let size = 0;
  const json = JSON.stringify(what, (_, v: unknown) => {
    if (!ArrayBuffer.isView(v)) return v;
    const list = v as Numbers;
    const place: Place = { $: list.constructor.name as Kind, at: size, n: list.length };
    if (!(place.$ in KINDS)) throw new Error(`no way to hand over a ${place.$}`);
    all.push(list);
    // Each starts at a multiple of eight, so that it can be read where it lies.
    size += Math.ceil(list.byteLength / 8) * 8;
    return place;
  });
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const l of all) {
    bytes.set(new Uint8Array(l.buffer, l.byteOffset, l.byteLength), at);
    at += Math.ceil(l.byteLength / 8) * 8;
  }
  return [json, bytes];
}
export const unpack = (json: string, bytes: Uint8Array): unknown =>
  JSON.parse(json, (_, v: unknown) => {
    const p = v as Place | null;
    // A list of its own each: the row of bytes can go once they are out.
    return p && typeof p === 'object' && typeof p.$ === 'string'
      ? new KINDS[p.$](bytes.buffer as ArrayBuffer, bytes.byteOffset + p.at, p.n).slice()
      : v;
  });
