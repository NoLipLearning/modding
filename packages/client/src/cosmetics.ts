import { RANKS } from '@ci/sim';
import type { Cosmetics } from './saves';

/**
 * What ranks unlock: uniform colourways, patrol-car liveries and gear. All of it is chosen on this
 * computer and drawn on this computer: nothing here goes over the co-op connection, and the sim
 * knows nothing of it (so replays and lockstep are untouched).
 */

export type Uniform = {
  id: string;
  name: string;
  blurb: string;
  /** Rank index needed. */
  rank: number;
  /** Shirt and trouser colour of the box body, and the sleeve seen in first person. */
  top: number;
  bottom: number;
  sleeve: number;
  /** CSS colours for the locker picture. */
  shirt: string;
  trim: string;
};

export const UNIFORMS: readonly Uniform[] = [
  {
    id: 'navy',
    name: 'Standard Issue Navy',
    blurb: 'Hides stains. All of them.',
    rank: 0,
    top: 0x1b2234,
    bottom: 0x1b2234,
    sleeve: 0x203a96,
    shirt: '#1d2a52',
    trim: '#f2b61c',
  },
  {
    id: 'powder',
    name: 'Sunday Best Powder Blue',
    blurb: 'For press conferences and funerals. Same energy.',
    rank: 2,
    top: 0x5f86bd,
    bottom: 0x2a3a5c,
    sleeve: 0x6a92cc,
    shirt: '#6f97d0',
    trim: '#ffffff',
  },
  {
    id: 'tactical',
    name: 'Tactical Black (Looks Scary, Is Not)',
    blurb: 'Eleven pockets. Ten of them empty.',
    rank: 4,
    top: 0x17181c,
    bottom: 0x17181c,
    sleeve: 0x2a2c33,
    shirt: '#25272e',
    trim: '#8b8f99',
  },
  {
    id: 'gold',
    name: 'Gold-Plated Dress Uniform',
    blurb: 'Paid for by the very same surplus.',
    rank: 7,
    top: 0x8a6a1c,
    bottom: 0x2a2208,
    sleeve: 0xc99a1c,
    shirt: '#c9a02a',
    trim: '#fff1b0',
  },
];

export type Livery = {
  id: string;
  name: string;
  blurb: string;
  rank: number;
  /** Body and door paint, and the picture on the doors. */
  paint: number;
  door: number;
  /** CSS colours of the door picture. */
  ground: string;
  ink: string;
  accent: string;
  badge: string;
  /** Door lettering: department, second line, tag line; rear door motto lines and footer. */
  name1: string;
  name2: string;
  tag: string;
  motto: [string, string];
  footer: string;
};

export const LIVERIES: readonly Livery[] = [
  {
    id: 'classic',
    name: 'Classic Black and White',
    blurb: 'Serving. Snoozing.',
    rank: 0,
    paint: 0x101216,
    door: 0xf2f3f6,
    ground: '#ffffff',
    ink: '#10131c',
    accent: '#1a3f9a',
    badge: '#f2b61c',
    name1: 'PAID LEAVE',
    name2: 'POLICE DEPT.',
    tag: 'SERVING  •  SNOOZING',
    motto: ['To Protect', 'and Pause'],
    footer: 'EMERGENCIES: PLEASE HOLD',
  },
  {
    id: 'retro',
    name: 'Retro Pursuit',
    blurb: '1974 called. It would like its budget back.',
    rank: 3,
    paint: 0x8a5a2b,
    door: 0xe9dcc0,
    ground: '#eadfc4',
    ink: '#3a2410',
    accent: '#c2561d',
    badge: '#c2561d',
    name1: 'PAID LEAVE',
    name2: 'SHERIFF-ISH',
    tag: 'EST. 1974  •  NAP TIME',
    motto: ['Keep Calm', 'and Cruise On'],
    footer: 'NO SIREN BEFORE NOON',
  },
  {
    id: 'gold',
    name: 'Gold-Plated Budget Surplus',
    blurb: 'Money left in the account. It had to go somewhere.',
    rank: 6,
    paint: 0xd1a42a,
    door: 0xf4dc84,
    ground: '#f6e39a',
    ink: '#2c1d00',
    accent: '#7a5200',
    badge: '#ffffff',
    name1: 'PAID LEAVE',
    name2: 'GOLD EDITION',
    tag: 'USE IT OR LOSE IT',
    motto: ['To Protect', 'and Plate'],
    footer: 'FUNDED BY LEFTOVER BUDGET',
  },
  {
    id: 'unmarked',
    name: 'Undercover (Obviously)',
    blurb: 'Nobody will suspect a thing.',
    rank: 8,
    paint: 0x6c7075,
    door: 0x80858b,
    ground: '#848990',
    ink: '#101216',
    accent: '#101216',
    badge: '#d8dce2',
    name1: 'NOT A',
    name2: 'POLICE CAR',
    tag: 'DEFINITELY A SEDAN',
    motto: ['Nothing to', 'see here'],
    footer: 'PLEASE IGNORE THE LIGHT BAR',
  },
];

/** Gear the ranks hand out. `ready` false means the rank is reserved but the gear is not built yet. */
export type GearUnlock = { id: string; name: string; blurb: string; rank: number; ready: boolean };
export const PEPPER_RANK = 1;
export const GEAR_UNLOCKS: readonly GearUnlock[] = [
  {
    id: 'pepper',
    name: 'Pepper Spray',
    blurb: 'Short-range, three bursts, everyone cries. Key 4 or the gear wheel.',
    rank: PEPPER_RANK,
    ready: true,
  },
  // Long guns live in the patrol car's trunk (H at the back of the car). Each is ready once it can
  // fire (plan 08, L3 to L5); until then the rank is reserved and the trunk keeps it.
  {
    id: 'beanbag',
    name: 'Bean-Bag Shotgun',
    blurb: 'Less-lethal, more-lethal-than-advertised. In the trunk.',
    // Rank 0: a brand-new player at the trunk always has something to take (playtest, Dec 7).
    rank: 0,
    ready: true,
  },
  {
    id: 'shotgun',
    name: 'Shotgun',
    blurb: 'Close range, one pump, a lot of paperwork. In the trunk.',
    rank: 2,
    ready: true,
  },
  {
    id: 'rifle',
    name: 'Patrol Rifle',
    blurb: 'Goes through doors, and then the paperwork goes through you. In the trunk.',
    rank: 4,
    ready: true,
  },
];

export const uniformOf = (id: string): Uniform => UNIFORMS.find((u) => u.id === id) ?? UNIFORMS[0]!;
export const liveryOf = (id: string): Livery => LIVERIES.find((l) => l.id === id) ?? LIVERIES[0]!;

/** The rank the player holds now (set by the app whenever XP changes), for gating gear. */
let rankNow = 0;
export const setRankNow = (rank: number) => (rankNow = rank);
export const pepperUnlocked = (): boolean => rankNow >= PEPPER_RANK;
/** Whether the locker lets this officer take a long gun from the trunk: built, and rank enough. */
export const longGunUnlocked = (id: string): boolean => {
  const u = GEAR_UNLOCKS.find((g) => g.id === id);
  return !!u && u.ready && rankNow >= u.rank;
};

/** The cosmetics the player may actually wear: anything not yet unlocked falls back to the standard. */
export function wearable(c: Cosmetics, rank: number): Cosmetics {
  const u = uniformOf(c.uniform);
  const l = liveryOf(c.livery);
  return {
    uniform: u.rank <= rank ? u.id : UNIFORMS[0]!.id,
    livery: l.rank <= rank ? l.id : LIVERIES[0]!.id,
  };
}

/** "Rank 3 · Senior Officer of Record" for a lock label. */
export const rankLabel = (rank: number): string => `Rank ${rank + 1} · ${RANKS[rank]?.title ?? ''}`;
