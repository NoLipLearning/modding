import { dist2d, type Vec3 } from '@ci/shared';
import type { World } from '../types';
import { chance } from './beats';
import { GENTLE } from './pace';

/**
 * "Huh?" (Eric, Dec 25): said from across the lot, or over a party's speaker, the officer's first try isn't
 * heard. They ask what he said and the question stays open, so the player says it again (or steps closer).
 * Once for each person in a call: funny the first time, a nuisance the second. No dice are rolled.
 */

/** Further off than this, ordinary talk gets lost. */
export const FAR_M = 7;
/** Somebody this close to a playing speaker hears the song, not the officer. */
export const MUSIC_M = 5;
/** What they say, by who they are. All of them have a recording. */
const DRIVER = ['Huh?', 'Sorry. What?', 'Say again?'] as const;
const BYSTANDER = ['What?'] as const;

/** A speaker in the call's scene that is still playing, if one stands by `at`. */
const musicBy = (world: World, at: Vec3): boolean =>
  !!world.site?.adds?.props?.some((p) => {
    if (p.params?.model !== 'speaker') return false;
    const set = p.id ? world.pieces?.[p.id]?.set : undefined;
    return set !== 'off' && set !== 'gone' && dist2d(p.pos, at) < MUSIC_M;
  });

/** What `who` says when the officer's words don't reach him; undefined when they do, or he has asked once already. */
export function huh(world: World, who: string, at: Vec3): string | undefined {
  if (world.incident.real || GENTLE.includes(world.incident.id) || world.mission.ended) return undefined;
  // Between two waves of drones every second counts: asking again would eat the break.
  if (world.swarm) return undefined;
  const f = world.floor;
  if (f.huh?.includes(who)) return undefined;
  if (dist2d(world.officer.pos, at) <= FAR_M && !musicBy(world, at)) return undefined;
  f.huh = [...(f.huh ?? []), who];
  const lines = /^(driver|extra\d)$/.test(who) ? DRIVER : BYSTANDER;
  return lines[Math.floor(chance(world, 61) * lines.length)];
}
/** The whole line is somebody asking what was said. */
export const askedWhat = (text: string): boolean => /^(what|huh|sorry\W+what|say again)\?$/i.test(text);
