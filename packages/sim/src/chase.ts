import type { World } from './types';

/**
 * The Spike Strip mission ("Pursuit run"): a short shift that is only the spike-strip pursuit and
 * the crash it ends in, then the driver. When it is over, the run earns one named ending from how
 * the chase went: what the strip got, and what the car went into. Pure: nothing here rolls dice.
 */

/** What the chase left behind, read off the patrol map once the pursuit is over. */
export type ChaseFacts = {
  /** spiked: the runner went over a strip. missed: it got past. unanswered: nobody took the call. */
  outcome: 'spiked' | 'missed' | 'unanswered';
  /** The crash target's id and name ('' when it never hit anything). */
  target: string;
  name: string;
  /** A strip got one of ours (a patrol car), or some innocent car in traffic. */
  copSpiked: boolean;
  civSpiked: boolean;
  /** What was being chased ("a stolen ice cream van"). */
  what: string;
};

export type ChaseEnding = { id: string; name: string; text: string };

const RUNNER = 'runner';

/** Reads the pursuit's facts off the patrol world (call once the pursuit is over). */
export function chaseFacts(w: World, from = 0): ChaseFacts {
  const p = w.pursuit;
  let copSpiked = false;
  let civSpiked = false;
  let target = '';
  let name = '';
  for (const e of w.events) {
    if (e.t < from) continue;
    if (e.type === 'spiked' && e.id !== RUNNER) {
      if (e.police) copSpiked = true;
      else civSpiked = true;
    }
    if (e.type === 'crash') {
      target = e.target;
      name = e.name;
    }
  }
  return {
    outcome: p?.outcome ?? 'unanswered',
    target,
    name,
    copSpiked,
    civSpiked,
    what: p?.what ?? 'a car',
  };
}

/** Every ending the mission has, in the order they are checked (the first that fits wins). */
export const CHASE_ENDINGS: readonly (ChaseEnding & { fits: (f: ChaseFacts) => boolean })[] = [
  {
    id: 'friendly',
    name: 'Friendly Tyres',
    text: 'You spiked one of our own cars. Fleet services has opened a file with your name on it, and a smaller, angrier file inside that one.',
    fits: (f) => f.copSpiked,
  },
  {
    id: 'collateral',
    name: 'Collateral Minivan',
    text: 'Your strip got a civilian. They were not fleeing. They are now not going anywhere at all. The department will send a fruit basket, and an invoice for the fruit basket.',
    fits: (f) => f.civSpiked,
  },
  {
    id: 'unanswered',
    name: 'Not My Department',
    text: 'You never picked up the radio. The chase ended in a building anyway. Nobody can prove you heard it.',
    fits: (f) => f.outcome === 'unanswered',
  },
  {
    id: 'wall',
    name: 'Pursuit Terminated (By a Wall)',
    text: 'He drove straight past your strip and stopped himself in {name}. The building is getting a commendation. You are getting a talk.',
    fits: (f) => f.outcome === 'missed',
  },
  {
    id: 'donuts',
    name: 'Drive-Thru',
    text: 'He went through the front of Probable Cause Donuts. Unit 14 secured the scene, and then the crullers.',
    fits: (f) => f.target === 'donuts',
  },
  {
    id: 'station',
    name: 'Self-Surrender',
    text: 'He crashed into the police station. Technically he turned himself in. The desk sergeant has asked him to take a number.',
    fits: (f) => f.target === 'pd',
  },
  {
    id: 'tradein',
    name: 'Trade-In',
    text: "He ended up inside Honest Dale's. Dale has already offered him a great deal on a windshield.",
    fits: (f) => f.target.startsWith('dale'),
  },
  {
    id: 'bail',
    name: 'Convenient Location',
    text: 'He crashed into In & Out Bail Bonds. Paperwork has never been this fast.',
    fits: (f) => f.target === 'bail',
  },
  {
    id: 'motel',
    name: 'Late Check-In',
    text: 'He checked into the Alibi Inn through the wall. The night clerk charged him for the room anyway.',
    fits: (f) => f.target.startsWith('motel'),
  },
  {
    id: 'sign',
    name: 'Act of God',
    text: 'He hit {name}. The pastor says it was a sign. It was, in fact, the sign.',
    fits: (f) => f.target === 'church-sign' || f.target === 'statue',
  },
  {
    id: 'house',
    name: 'Uninvited Guest',
    text: "He parked in somebody's living room. The homeowner says it's the most anyone has used that room in years.",
    fits: (f) => f.target.startsWith('house'),
  },
  {
    id: 'textbook',
    name: 'Textbook Stop',
    text: 'Strip down, tyres gone, car in {name}. The training video will use this. Your face will be blurred. His will not.',
    fits: () => true,
  },
];

/** The ending a finished chase earned. */
export function chaseEnding(f: ChaseFacts): ChaseEnding {
  const e = CHASE_ENDINGS.find((x) => x.fits(f))!;
  const name = f.name || 'the scenery';
  const text = e.text.replaceAll('{name}', name);
  return { id: e.id, name: e.name, text: text.charAt(0).toUpperCase() + text.slice(1) };
}
