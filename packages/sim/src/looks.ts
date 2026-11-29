import type { Incident } from '@ci/shared';

/** Box-body colours of a person (the skinned characters take only the skin tone). */
export type Look = { skin: number; top: number; bottom: number; hair: number };

const SKINS = [0xf0c8a8, 0xe0b896, 0xd1a07e, 0xc59374, 0xa8775a, 0x8a5a3c, 0x6e4630, 0x4f3222];
const TOPS = [
  0x2d3138, 0x6b2a2a, 0x2f5d7a, 0x8a7a52, 0x3e5a36, 0x5a2a5a, 0xb8b4a8, 0x1c1c20, 0x8a3a2a, 0x2a4a6e,
  0xa08a3a, 0x4a4e56,
];
const BOTTOMS = [0x2b3552, 0x24262c, 0x3a3a44, 0x4a3d2c, 0x5a5a60, 0x1d2230, 0x3c4a5a];
const HAIRS = [0x14110f, 0x0f0c0a, 0x3b2618, 0x8a6a3a, 0x5a3a22, 0x9a9a96, 0x2a2018];

/** A small hash-based dice roller: looks never draw on the run's own dice, so nothing else changes. */
function dice(seed: number, salt: string): () => number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A look rolled from the run's seed for one person (`who` tells them apart). */
export function rollLook(seed: number, who: string): Look {
  const r = dice(seed, who);
  const pick = (a: readonly number[]) => a[Math.floor(r() * a.length)]!;
  return { skin: pick(SKINS), top: pick(TOPS), bottom: pick(BOTTOMS), hair: pick(HAIRS) };
}

/** Light skin (the skinned character pack has a light and a dark texture). */
export const lightSkin = (l: Look): boolean => ((l.skin >> 16) & 0xff) > 0xb0;

/**
 * How everyone on a call looks this run: the content's own look where it sets one (a suspect the
 * dispatcher described, a named bystander), else rolled from the seed, so each run brings new faces.
 */
export function callLooks(
  incident: Incident,
  seed: number,
): { driver: Look; civilians: Look[]; extras: Look[] } {
  return {
    driver: { ...rollLook(seed, 'driver'), ...incident.roles.driver.look },
    civilians: (incident.civilians ?? []).map((c) => c.look ?? rollLook(seed, `civ:${c.id}`)),
    extras: (incident.roles.extras ?? []).map((x, i) => x.look ?? rollLook(seed, `extra:${i}`)),
  };
}
