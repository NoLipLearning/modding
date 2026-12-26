import content from '../../../../content/dialogue/heard.json' with { type: 'json' };
import type { World } from '../types';
import { hashSeed } from '../modifiers';

/**
 * People heard what you did (Eric, Dec 25): "Are you the one that tased the guy at the donut place?",
 * from somebody at a later call of the same shift. He asks between two choices of the talk, the player
 * answers, he has a word about it and the talk goes on. Nothing is carried into the next shift.
 */
export type Deed = keyof typeof content.asks;
/** What the officers did at an earlier call, and which call it was (`n`: which of the shift's, two can be alike). */
export type HeardOf = { deed: Deed; call: string; n?: number };

/** How many times in one shift somebody brings it up. */
export const HEARD_MAX = 2;
/** How long the question stands before he drops it (seconds). */
export const HEARD_OPEN_S = 12;
/**
 * Where in a call's talk he can bring it up: parts whose choices start something new, so it never comes
 * between a question and its answer. A call that is about somebody's life has none.
 */
const SPOTS: Partial<Record<string, string[]>> = content.spots;
export const heardSpot = (world: World, node: string): boolean => !!SPOTS[world.incident.id]?.includes(node);

/**
 * The worst thing the players did (or had done to them) at a call, if anybody would talk about it. What the
 * backup officer did or got is not on them, and the lines all say "that guy".
 */
export function deedOf(world: World): Deed | undefined {
  const ours = new Set(world.cars.filter((c) => c.police && !c.ai).map((c) => c.id));
  const ev = world.events.filter((e) => !world.officers[('oi' in e && e.oi) || 0]?.ai);
  const { roles, civilians } = world.incident;
  const guy = (id = 'driver', si?: number) =>
    (id === 'driver'
      ? si || roles.driver.look?.sex
      : civilians?.map((c) => (c.id === id ? (c.sex ?? c.look?.sex) : '')).join('')) !== 'f';
  if (
    ev.some(
      (e) =>
        e.type === 'shot' &&
        e.by === 'officer' &&
        (e.hit?.kind === 'driver' ? guy('driver', e.si) : e.hit?.kind === 'civilian' && guy(e.hit.id)),
    )
  )
    return 'shot';
  if (ev.some((e) => e.type === 'carHit' && e.kind === 'hit' && ours.has(e.car) && guy(e.who))) return 'car';
  if (ev.some((e) => e.type === 'k9' && e.result === 'grab' && guy())) return 'dog';
  if (
    ev.some(
      (e) =>
        (e.type === 'tased' || (e.type === 'taser' && e.hit && !e.critter)) &&
        guy('driver', 'si' in e ? e.si : 0),
    )
  )
    return 'tased';
  if (ev.some((e) => e.type === 'spray' && e.hit && guy('driver', e.si))) return 'sprayed';
  if (ev.some((e) => e.type === 'officerDown' || e.type === 'officerFell')) return 'hurt';
  return undefined;
}

const pick = <T>(list: readonly T[], key: string): T => list[hashSeed(key) % list.length]!;

/** What he asks, in this call: the place by name when he knows it. */
export function heardAsk(world: World): string | undefined {
  const h = world.opts.heardOf;
  if (!h) return undefined;
  const places: Partial<Record<Deed, { calls: string[]; say: string }[]>> = content.places;
  return (
    places[h.deed]?.find((p) => p.calls.includes(h.call))?.say ??
    pick(content.asks[h.deed], `${world.seed}/heard`)
  );
}
export const HEARD_ANSWERS: readonly {
  label: string;
  say: string;
  fear?: number;
  anger?: number;
  replies: string[];
  /** Which of the replies also fit when it was the officer who got hurt. None: the answer isn't offered. */
  hurt: number[];
}[] = content.answers;
/** What he can say back to an answer: about an officer who got hurt, only some of it fits. */
export const heardReplies = (world: World, a: number): readonly string[] => {
  const { replies, hurt } = HEARD_ANSWERS[a]!;
  return world.opts.heardOf?.deed === 'hurt' ? hurt.map((i) => replies[i]!) : replies;
};
export const heardReply = (world: World, a: number): string =>
  pick(heardReplies(world, a), `${world.seed}/heard/${a}`);

/** Everything they and the officer can say about it, for the voices. */
export const HEARD_LINES = {
  driver: [
    ...Object.values(content.asks).flat(),
    ...Object.values(content.places).flatMap((l) => l.map((p) => p.say)),
    ...HEARD_ANSWERS.flatMap((a) => a.replies),
  ],
  officer: HEARD_ANSWERS.map((a) => a.say),
};
