import * as THREE from 'three';
import { capAlbedo, saturate } from '../style';

/** Material slots of a sculpted body. The geometry stores slots; colours come from a palette. */
export const Slot = {
  skin: 0,
  top: 1,
  topDark: 2,
  topRing: 3,
  bottom: 4,
  bottomSeam: 5,
  bottomHem: 6,
  hair: 7,
  hairDim: 8,
  shoe: 9,
  sole: 10,
  lace: 11,
  eyeWhite: 12,
  iris: 13,
  pupil: 14,
  lid: 15,
  lip: 16,
  lipLine: 17,
  belt: 18,
  buckle: 19,
  vest: 20,
  hand: 21,
  hat: 22,
  flesh: 23,
  fleshB: 24,
  fleshDark: 25,
  rim: 26,
  rimDark: 27,
} as const;
export const SLOT_COUNT = 28;

export type SculptColors = {
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  vest?: boolean;
  gloves?: boolean;
};

/** Multiplies each colour channel by `f` (below 1 darkens). */
export function shade(hex: number, f: number): number {
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

function mix(a: number, b: number, t: number): number {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** Linear RGB triples per slot (the colour space vertex colours are read in). */
export function buildPalette(
  c: SculptColors,
  out: Float32Array = new Float32Array(SLOT_COUNT * 3),
): Float32Array {
  const lip = mix(c.skin, 0x8a3a3a, 0.5);
  const hex: Record<number, number> = {
    [Slot.skin]: c.skin,
    [Slot.top]: c.top,
    [Slot.topDark]: shade(c.top, 0.8),
    [Slot.topRing]: shade(c.top, 0.78),
    [Slot.bottom]: c.bottom,
    [Slot.bottomSeam]: shade(c.bottom, 0.78),
    [Slot.bottomHem]: shade(c.bottom, 0.85),
    [Slot.hair]: c.hair,
    [Slot.hairDim]: shade(c.hair, 0.85),
    [Slot.shoe]: 0x1c1c1e,
    [Slot.sole]: 0xd4d0c8,
    [Slot.lace]: 0xcfcfcf,
    [Slot.eyeWhite]: 0xe6dfd2,
    [Slot.iris]: 0x4a3220,
    [Slot.pupil]: 0x0c0806,
    [Slot.lid]: shade(c.skin, 0.72),
    [Slot.lip]: lip,
    [Slot.lipLine]: shade(lip, 0.6),
    [Slot.belt]: c.vest ? 0x0c0c0c : 0x2a1c12,
    [Slot.buckle]: c.vest ? 0x9a9a9a : 0xbfa458,
    [Slot.vest]: 0x121418,
    [Slot.hand]: c.gloves ? 0x121212 : c.skin,
    [Slot.hat]: shade(c.top, 0.7),
    [Slot.flesh]: 0x7a0808,
    [Slot.fleshB]: 0x9a1414,
    [Slot.fleshDark]: 0x4a0303,
    [Slot.rim]: 0x5a0606,
    [Slot.rimDark]: 0x3a0202,
  };
  const col = new THREE.Color();
  for (let i = 0; i < SLOT_COUNT; i++) {
    capAlbedo(saturate(col.setHex(hex[i] ?? 0x777777)));
    out[i * 3] = col.r;
    out[i * 3 + 1] = col.g;
    out[i * 3 + 2] = col.b;
  }
  return out;
}
