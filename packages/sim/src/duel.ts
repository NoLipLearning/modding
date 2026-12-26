import { crewSize, onDuty } from './crew';
import { hashSeed } from './modifiers';
import type { World } from './types';

/**
 * Rock, paper, scissors between the officers on a call (`duel` on a scene's fork, docs/scenes.md): somebody has to
 * do it, and it is settled the way it would be. Everybody picks unseen. With three or four the losing hands play on
 * until one of them is left. Friends decide it between them, so nothing here is luck until they keep drawing.
 */
export const DUEL = {
  /** Somebody who doesn't pick in this long has his fist out, which is a rock (s). */
  wait: 12,
  /** The hands are looked at this long before anything else happens (s). */
  show: 2.6,
  /** After this many draws in a row one of them simply lost. */
  draws: 4,
} as const;

export type Duel = {
  /** The officers still in it, and what they have picked. */
  still: number[];
  picks: Record<string, number>;
  since: number;
  draws: number;
  /** How many times they have shown their hands, so that nobody says the same thing twice. */
  round: number;
};

const here = (w: World): number[] => onDuty(w).map((o) => w.officers.indexOf(o));
/** There is somebody to play against. */
export const canDuel = (w: World): boolean => crewSize(w) > 1 && here(w).length > 1;

export function openDuel(w: World): Duel {
  const s = w.scene!;
  s.duel ??= { still: here(w), picks: {}, since: w.t, draws: 0, round: 0 };
  if (s.duel.since < 0) s.duel.since = w.t;
  return s.duel;
}

/** This officer has a hand to pick. */
export const mayPick = (w: World, oi: number): boolean => {
  const d = w.scene?.duel;
  return !d || (d.still.includes(oi) && d.picks[oi] === undefined);
};

/** The hands that lost: rock (0) to paper (1), paper to scissors (2), scissors to rock. None when it is a draw. */
export function losing(hands: readonly number[]): number | undefined {
  const kinds = [...new Set(hands)];
  if (kinds.length !== 2) return undefined;
  const [a, b] = kinds as [number, number];
  return (a + 1) % 3 === b ? a : b;
}

/** Once everybody has picked: shows the hands. `lost` when one is left, `tie` when they go again. */
export function settleDuel(world: World): 'lost' | 'tie' | undefined {
  const d = openDuel(world);
  const on = here(world);
  // Somebody left in the middle of it: the others carry on.
  d.still = d.still.filter((i) => on.includes(i));
  if (!d.still.length) d.still = on;
  const late = world.t - d.since > DUEL.wait;
  if (d.still.length > 1 && !late && d.still.some((i) => d.picks[i] === undefined)) return undefined;
  const hands = world.officers.map((_o, i) => (d.still.includes(i) ? (d.picks[i] ?? 0) : -1));
  const worst = losing(d.still.map((i) => hands[i]!));
  if (worst === undefined) d.draws++;
  else {
    d.still = d.still.filter((i) => hands[i] === worst);
    d.draws = 0;
  }
  // Nobody is playing: one of them simply lost.
  if (!Object.keys(d.picks).length) d.draws = DUEL.draws;
  if (d.draws >= DUEL.draws)
    d.still = [d.still[hashSeed(`duel:${world.seed}:${world.tick}`) % d.still.length]!];
  d.picks = {};
  d.round++;
  d.since = -1;
  const loser = d.still.length === 1 ? d.still[0]! : undefined;
  const still = [...d.still];
  world.events.push({
    t: world.t,
    type: 'duel',
    shown: hands,
    still,
    ...(loser === undefined ? {} : { loser }),
  });
  if (loser === undefined) return 'tie';
  delete world.scene!.duel;
  world.scene!.loser = loser;
  return 'lost';
}

/** The officer who has to do it, while he is there to do it. */
export const lostDuel = (w: World): number | undefined => {
  const oi = w.scene?.loser;
  return oi !== undefined && here(w).includes(oi) ? oi : undefined;
};
