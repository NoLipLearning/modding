import type { World } from './types';

/**
 * Getting up again: some are steady, some sway for a moment with their arms out, and a few sit straight back
 * down (Eric, Dec 24: "some people, not all, wobble when getting up"). No dice: who it is follows from who
 * they are and when, so both players see the same.
 */
export const WOOZY = {
  /** This share of them sways, and this share of those goes down once more. */
  some: 0.42,
  again: 0.25,
  /** Seconds till they are up far enough to sway, and how long they do. */
  wait: 0.75,
  secs: 1.9,
  /** The crews shake it off quicker: there is a fire, or somebody hurt. */
  onDuty: 1,
} as const;

/** Between 0 and 1, and the same on every machine: no dice. */
export const luck = (id: string, t: number, salt: number): number => {
  let h = Math.imul(Math.round(t * 30) + 1, 2654435761) ^ salt;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/** They have just got their feet under them. `mayFall`: there is time for another go. True when they sway. */
export function woozy(world: World, id: string, mayFall: boolean): boolean {
  if (world.horde || (world.reels?.[id]?.until ?? -1) > world.t || luck(id, world.t, 11) >= WOOZY.some)
    return false;
  const way = luck(id, world.t, 12) * Math.PI * 2;
  const at = world.t + WOOZY.wait;
  const secs = /^(fire|medic):/.test(id) ? WOOZY.onDuty : WOOZY.secs;
  (world.reels ??= {})[id] = {
    at,
    until: at + secs,
    secs,
    vx: Math.sin(way) * 0.55,
    vz: Math.cos(way) * 0.55,
    sway: true,
    ...(mayFall && luck(id, world.t, 13) < WOOZY.again ? { again: true as const } : {}),
  };
  return true;
}

/** On their feet and swaying: whatever has them kneel or cower can wait. */
export const swaying = (world: World, id: string): boolean => {
  const r = world.reels?.[id];
  return !!r?.sway && r.until > world.t;
};
