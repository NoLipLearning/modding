import type { Hat } from '@ci/shared';

/**
 * How hats and heads agree (Eric, Dec 23: hair stuck out through hats). A hat is made once, for the
 * bare everyday skull. The hair gives way: under a hat it is pressed down to a thin layer on the skull
 * and swells out again below the edge, whatever the hairdo is (`pressed`, used by `headSdf`). A big
 * head bends its hat with the very shape that bent the head (`bigPoint` in bigHead.ts). So a new hat, a
 * new hairdo or a new head needs no numbers of its own. Checked by test/hatFit.test.ts.
 */
/** The hat's edge at the forehead, in the neck pivot's space: over the hairline, clear of raised brows. */
export const EDGE_Y = 0.262;
export const EDGE_Z = 0.13;
/** Hats sit lower at the back: how far the edge drops for each unit further back. */
export const EDGE_DROP = 0.11;

/** What a hat covers: everything above its edge, or only a band round the head. */
export type Cover = 'crown' | 'band';
export const coverOf = (hat: Hat): Cover => (hat === 'visor' || hat === 'headlamp' ? 'band' : 'crown');
/** Half the height of a band, and where its middle is above the edge. */
export const BAND_MID = 0.012;
const BAND_HALF = 0.018;
/** The layer of hair left under a hat, and how fast it swells out again past the edge. */
export const PRESSED = 0.01;
const SWELL = 0.8;
const SWELL_ABOVE = 0.45;

/** How thick the hair may be at a spot (pivot space). */
export function pressed(cover: Cover, y: number, z: number): number {
  const h = y - EDGE_Y - EDGE_DROP * (z - EDGE_Z);
  const past = cover === 'crown' ? -0.006 - h : Math.abs(h - BAND_MID) - BAND_HALF;
  // Slower above a band, or the hair on top overhangs it like a mushroom.
  const swell = cover === 'band' && h > BAND_MID ? SWELL_ABOVE : SWELL;
  return PRESSED + swell * Math.max(0, past);
}
