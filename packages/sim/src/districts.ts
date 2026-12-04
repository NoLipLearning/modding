import type { Level, Site } from '@ci/shared';
import { hashSeed } from './modifiers';

/** How far into a call dispatch adds its word about the part of town (after the opening lines). */
export const DISTRICT_LINE_AT = 22;

/** The line dispatch says about where the call landed, or null when the site has no district. */
export function districtLineFor(level: Level, site: Site | null, seed: number): string | null {
  const d = site?.district ? level.districts?.[site.district] : undefined;
  if (!d) return null;
  return d.radio[hashSeed(`district:${seed}:${site!.id}`) % d.radio.length]!;
}

/** The line for this tick: once, as the call passes `DISTRICT_LINE_AT`. */
export function districtLine(
  level: Level,
  site: Site | null,
  seed: number,
  t: number,
  dt: number,
): string | null {
  if (t < DISTRICT_LINE_AT || t - dt >= DISTRICT_LINE_AT) return null;
  return districtLineFor(level, site, seed);
}
