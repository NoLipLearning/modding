import { goreStyle, holeStyle, type GoreStyle } from '../goreStyle';
import type { Build, Hairdo, Hat, Outfit, Sex } from '@ci/shared';
import * as THREE from 'three';
import { capAlbedo, saturate } from '../style';
import { made } from './host';

/** Material slots of a sculpted body. The geometry stores slots; colours come from a palette. */
/** Brighter meat with a near-black torn edge, for the new hole ideas. */
const HOLE_WOUND: Record<number, number> = {
  23: 0x8e0808,
  24: 0xc41a1a,
  25: 0x220000,
  26: 0x3a0303,
  27: 0x180000,
  30: 0xe4ccb4,
  31: 0xa85a50,
};
/** The inside of a wound, per blood look (see goreStyle.ts). */
const WOUND: Record<GoreStyle, Record<number, number>> = {
  now: { 23: 0x7a0808, 24: 0x9a1414, 25: 0x4a0303, 26: 0x5a0606, 27: 0x3a0202 },
  wet: { 23: 0x6e0202, 24: 0x8c0606, 25: 0x2c0000, 26: 0x4a0202, 27: 0x1e0000 },
  max: { 23: 0x6e0202, 24: 0x8c0606, 25: 0x2c0000, 26: 0x4a0202, 27: 0x1e0000 },
  comic: { 23: 0xc01010, 24: 0xe02a2a, 25: 0x5a0000, 26: 0x2a0000, 27: 0x140000 },
};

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
  brow: 28,
  mouth: 29,
  bone: 30,
  boneDark: 31,
  /** Worn over the shirt (a vest, an apron, hi-vis): its cloth, a dark trim, a pale trim, an accent. */
  wear: 32,
  wearDark: 33,
  wearLight: 34,
  wearAccent: 35,
  /** A big head's nose: a drinker's version of their own skin. */
  nose: 36,
  /** Straps (or the sock) and the slab of what the call put on their feet. */
  strap: 37,
  slab: 38,
  /** Thread, only ever in the clothes' picture (paint.ts): on the trousers, and on the shirt. */
  stitch: 39,
  topStitch: 40,
} as const;
export const SLOT_COUNT = 41;

/** A judge's gown is black, whatever else they have on. */
export const GOWN_BLACK = 0x222224;
/** Colours of the things worn over the shirt, picked per person (`wearTint`). */
export const APRON_COLORS = [0x3e6a3a, 0x8a6a3a, 0xe8e4da, 0x2f4a6e];
export const QUILT_COLORS = [0x4a5238, 0x5a3a2c, 0x3c4a46];
export const TIE_COLORS = [0xa02a2a, 0x2a4a8a, 0x6a2a6a, 0x2a2a2a];
/** One of `list`, the same for the same look (the seed is the look's hash). */
export function wearTint(seed: number, list: readonly number[], salt: number): number {
  return list[((seed >>> salt) ^ salt) % list.length]!;
}

/** The four `wear` slot colours for an outfit. */
function wearColors(c: SculptColors, h: number): [number, number, number, number] {
  const white = 0xf0f0ec;
  switch (c.outfit) {
    case 'hivis':
      return [0xd8f020, 0x9aaa18, 0xc8ccd4, 0xc8ccd4];
    case 'turnout':
      // The tape: yellow with a silver line down the middle, and black clasps.
      return [0xd9ee2a, 0x1c1c20, 0xdfe4ea, 0xb98a2c];
    case 'medic':
      // Navy patches, dark tubing, white letters on them, and a gold badge.
      return [0x1d3f7c, 0x15181f, 0xf4f4f0, 0xe0ac2c];
    case 'judge':
      // The black of the seams, and white linen: her lace has a shadow in it, he wears a tie.
      return [
        GOWN_BLACK,
        0x08080a,
        white,
        c.sex === 'f' ? 0x9c9ca2 : wearTint(h, [0x8a1f24, 0x27406e, 0x2a2a2a], 5),
      ];
    case 'bartender':
      return [0x18181c, 0x0c0c0e, white, 0xbfa458];
    case 'biker':
      return [0x2a1c12, 0x140e08, 0xc8c8c8, 0xc8a040];
    case 'western':
      return [shade(c.top, 0.42), shade(c.top, 0.3), 0xf4efe2, 0xb8322a];
    case 'quilted': {
      const a = wearTint(h, QUILT_COLORS, 3);
      return [a, shade(a, 0.7), 0xe8e4da, 0xbfa458];
    }
    case 'workwear':
      return [c.top, shade(c.top, 0.72), 0xe8e4da, 0x4a3a28];
    case 'apron': {
      const a = wearTint(h, APRON_COLORS, 3);
      return [a, shade(a, 0.75), white, white];
    }
    case 'suit':
      return [c.top, 0x15161a, white, wearTint(h, TIE_COLORS, 5)];
    case 'tank':
      return [c.top, mix(shade(c.top, 0.72), 0x8a6a3a, 0.25), white, white];
    default:
      return [c.top, shade(c.top, 0.7), 0xe8e4da, 0xe8e4da];
  }
}

/** What the call has put on each foot, instead of their own shoes. */
export type Feet = { L?: 'sock' | 'sandal' | 'flipflop'; R?: 'sock' | 'sandal' | 'flipflop' };
const FOOTWEAR = {
  sock: [0xf2efe6, 0xf2efe6],
  sandal: [0x7a4a2a, 0x3a2a1c],
  flipflop: [0xe05a2a, 0x1f9a8a],
} as const;

export type SculptColors = {
  feet?: Feet;
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  vest?: boolean;
  gloves?: boolean;
  /** What they wear (plan C8; see `@ci/shared` outfits). Missing: tee and jeans, average build. */
  outfit?: Outfit;
  build?: Build;
  hat?: Hat;
  /** A headlamp the call strapped on (`wear` in its stage): it presses the hair like a hat's band. */
  strapped?: boolean;
  glasses?: boolean;
  hairdo?: Hairdo;
  barefoot?: boolean;
  /** No clothes on, and cut by broken glass (`wear: ['bare']` in a call's scene). */
  bare?: boolean;
  old?: boolean;
  /** Man or woman (missing: a man). */
  sex?: Sex;
  /** Seen through the powder: a big head (sculpt/bigHead.ts). */
  big?: boolean;
};

const isBlue = (hex: number) => (hex & 255) > ((hex >> 16) & 255) * 1.15;
/** Blue trousers are jeans, unless what goes with them says otherwise: scrubs are the same blue all over. */
export const jeans = (c: SculptColors): boolean =>
  !c.vest &&
  !!c.outfit &&
  !['suit', 'bartender', 'robe', 'jogger', 'turnout', 'medic', 'judge'].includes(c.outfit) &&
  c.bottom !== c.top &&
  isBlue(c.bottom);

/** Multiplies each colour channel by `f` (below 1 darkens). */
export function shade(hex: number, f: number): number {
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((hex >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

function mix(a: number, b: number, t: number): number {
  const c = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

/** Same colours, same hash (the sculpt's look seed uses the same numbers). */
function looksHash(c: SculptColors): number {
  let h = 2166136261;
  for (const v of [c.skin, c.top, c.bottom, c.hair]) h = Math.imul(h ^ v, 16777619);
  return h >>> 0;
}
/** A deterministic pick from a list, independent per `salt`. */
function pick<T>(h: number, salt: number, list: readonly T[]): T {
  return list[(Math.imul(h ^ (salt * 0x9e3779b1), 2246822519) >>> 8) % list.length]!;
}

const SLIPPER_COLORS = [0xf0b0c8, 0xf0f0ec, 0x7a5a3a];
/** Shoe, sole and laces, to go with the shape (`shoeFor` in body.ts). */
function shoeColors(c: SculptColors, h: number): Record<number, number> {
  const pair = (shoe: number, sole: number, lace = 0xe8e6de) => ({
    [Slot.shoe]: shoe,
    [Slot.sole]: sole,
    [Slot.lace]: lace,
  });
  if (c.vest) return pair(0x1a1a1e, 0x0a0a0c, 0x3a3a40);
  switch (c.outfit) {
    case 'western':
      return pair(0x6a3a20, 0x2a170c, 0x6a3a20);
    case 'workwear':
    case 'hivis':
      return pair(0xa0703a, 0x3a2414, 0xd8b030);
    case 'turnout':
      return pair(0x1d1d20, 0xd8b030, 0xd8b030);
    case 'medic':
      return pair(0x1a1a1e, 0x0a0a0c, 0x3a3a40);
    case 'judge':
      return pair(0x161616, 0x0a0a0a);
    case 'biker':
      return pair(0x1c1a1a, 0x0c0c0c, 0x5a5a5a);
    case 'suit':
    case 'bartender':
    case 'cardigan':
      return c.sex === 'f'
        ? pair(pick(h, 2, [0x8a1f2a, 0x1c1c1e, 0x3a4a6a]), 0x2a1c14)
        : pair(pick(h, 2, [0x2a2220, 0x6a3418]), 0x0c0806);
    case 'robe': {
      const fluff = pick(h, 7, SLIPPER_COLORS);
      return pair(fluff, shade(fluff, 0.6));
    }
    default: {
      const shoe = pick(h, 2, [0x26262a, 0xe2e0d8, 0xb02a2a, 0x2a4a8a, 0x3a6a4a, 0x26262a]);
      return pair(shoe, 0xf0eee6, shoe === 0xe2e0d8 ? 0x5a6a8a : 0xf4f2ea);
    }
  }
}

/** Linear RGB triples per slot (the colour space vertex colours are read in). */
export function buildPalette(
  c: SculptColors,
  out: Float32Array = new Float32Array(SLOT_COUNT * 3),
): Float32Array {
  if (made) {
    made.palette(c, out);
    return out;
  }
  const h = looksHash(c);
  const lip = mix(c.skin, 0x8a3a3a, 0.5);
  const gown = c.outfit === 'judge' && !c.vest;
  // Pyjamas that go with the robe, not jeans.
  const legs = gown ? shade(GOWN_BLACK, 0.8) : c.outfit === 'robe' && !c.vest ? shade(c.top, 0.8) : c.bottom;
  const top = gown ? GOWN_BLACK : c.top;
  const hex: Record<number, number> = {
    [Slot.skin]: c.skin,
    [Slot.top]: top,
    [Slot.topDark]: shade(top, 0.8),
    [Slot.topRing]: shade(top, gown ? 0.74 : 0.78),
    [Slot.bottom]: legs,
    [Slot.bottomSeam]: shade(legs, 0.78),
    [Slot.bottomHem]: shade(legs, 0.85),
    [Slot.stitch]: jeans(c) ? mix(c.bottom, 0xd8913c, 0.72) : shade(gown ? legs : c.bottom, 0.6),
    [Slot.topStitch]: shade(top, gown ? 0.3 : 0.62),
    [Slot.hair]: c.hair,
    [Slot.hairDim]: shade(c.hair, 0.85),
    ...shoeColors(c, h),
    [Slot.strap]: FOOTWEAR[c.feet?.L ?? c.feet?.R ?? 'sock'][0],
    [Slot.slab]: FOOTWEAR[c.feet?.L ?? c.feet?.R ?? 'sock'][1],
    [Slot.eyeWhite]: 0xf4f0e6,
    [Slot.iris]: pick(h, 1, [0x2c4a6a, 0x3a2410, 0x2c5a3a, 0x3a2410]),
    [Slot.pupil]: 0x16100c,
    [Slot.lid]: shade(c.skin, 0.6),
    [Slot.lip]: lip,
    [Slot.lipLine]: shade(lip, 0.6),
    [Slot.brow]: mix(c.hair, 0x120a06, c.old ? 0.35 : 0.6),
    [Slot.mouth]: shade(mix(c.skin, 0x5a2420, 0.6), 0.7),
    [Slot.belt]: c.vest || c.outfit === 'medic' ? 0x0c0c0c : 0x2a1c12,
    [Slot.buckle]: c.vest || c.outfit === 'medic' ? 0x9a9a9a : c.outfit === 'western' ? 0xe6e2d4 : 0xbfa458,
    [Slot.vest]: 0x121418,
    // Nobody wears a ski mask and leaves fingerprints.
    [Slot.hand]: c.gloves || c.hat === 'skiMask' ? 0x121212 : c.skin,
    [Slot.hat]: c.vest ? shade(c.top, 0.7) : pick(h, 3, [0xb02a2a, 0x2a4a9a, 0x2a7a4a, 0xd8b030, 0x4a4a52]),
    ...(holeStyle() !== 'now' ? HOLE_WOUND : WOUND[goreStyle()]),
    [Slot.bone]: 0xe6dcc0,
    ...Object.fromEntries(wearColors(c, h).map((col, i) => [Slot.wear + i, col] as const)),
    [Slot.boneDark]: 0xc0a890,
    [Slot.nose]: mix(c.skin, 0xd0432e, 0.38),
  };
  if (c.bare) {
    for (const s of [Slot.top, Slot.topDark, Slot.topRing, Slot.bottom, Slot.bottomSeam, Slot.bottomHem])
      hex[s] = c.skin;
    hex[Slot.wear] = 0x9c0d0d;
    hex[Slot.wearDark] = mix(c.skin, 0x6a1210, 0.62);
  }
  if (c.barefoot || c.bare) hex[Slot.shoe] = hex[Slot.sole] = hex[Slot.lace] = c.skin;
  // The face is a drawn picture now (`render/faceKit.ts`); the features sculpted in stay skin.
  hex[Slot.pupil] = hex[Slot.brow] = hex[Slot.mouth] = c.skin;
  const col = new THREE.Color();
  for (let i = 0; i < SLOT_COUNT; i++) {
    capAlbedo(saturate(col.setHex(hex[i] ?? 0x777777)));
    out[i * 3] = col.r;
    out[i * 3 + 1] = col.g;
    out[i * 3 + 2] = col.b;
  }
  return out;
}
