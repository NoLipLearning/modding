import type { Build, Hat, Outfit, Sex } from '@ci/shared';
import type { Look } from './looks';

/**
 * The comic cast (plan 13 step 3): stock characters defined only by what they do and say, never
 * by race or sex. Skin, hair and face stay rolled freely, so anyone can turn up as any type.
 */
export type CastId =
  'sovereign' | 'hoa' | 'crypto' | 'pastor' | 'streamer' | 'gymbro' | 'wedding' | 'grandma';

export type CastType = {
  id: CastId;
  /** What dispatch or the menu calls them. */
  name: string;
  /** Clothes that sell the type at a glance (colours: [tops, bottoms]). */
  wear: { outfit: Outfit; hat?: Hat; build?: Build; glasses?: boolean; tops: number[]; bottoms: number[] };
  /** A type whose name says man or woman; the rest can be either (a horde rolls it, a suspect is a man). */
  sex?: Sex;
  /** Shouted when squaring up or winding a punch. */
  swing: string[];
  /** Said when a punch lands on them. */
  hurt: string[];
  /** Horde chatter. */
  taunt: string[];
};

export const CAST: readonly CastType[] = [
  {
    id: 'sovereign',
    name: 'Sovereign citizen',
    wear: { outfit: 'polo', glasses: true, tops: [0xe8e0b0, 0xffffff], bottoms: [0xc8b48a] },
    swing: ['I do not consent to this punch!', 'I am traveling, not fighting!'],
    hurt: ['That is assault under maritime law!', 'Am I being detained?!'],
    taunt: [
      'I do not recognize your jurisdiction!',
      'Gold fringe on that flag, pig!',
      'Read me my rights! All of them!',
    ],
  },
  {
    id: 'hoa',
    name: 'HOA president',
    wear: { outfit: 'cardigan', glasses: true, tops: [0x9a8a6a, 0x5a3a3a], bottoms: [0x4a3d2c] },
    swing: ["That's a violation!", "You're getting a letter!"],
    hurt: ['I will see you at the next meeting!', 'My lawn!'],
    taunt: ['Your cruiser is parked on the grass!', "My HOA won't save you!", 'Bylaw seven, officer!'],
  },
  {
    id: 'crypto',
    name: 'Crypto guy',
    wear: { outfit: 'hoodie', hat: 'beanie', tops: [0x1c1c20, 0x2d3138], bottoms: [0x24262c] },
    swing: ['Have fun staying poor!', 'Diamond hands!'],
    hurt: ['My portfolio!', "That's a rug pull!"],
    taunt: ['Buy the dip, pig!', 'This punch is an NFT!', 'Wagmi!'],
  },
  {
    id: 'pastor',
    name: 'Youth pastor with a secret',
    wear: { outfit: 'polo', tops: [0xa8d0e8, 0x9ad0a0], bottoms: [0x2b3552] },
    swing: ['The Lord is my cornerman!', 'Forgive me for this!'],
    hurt: ["Don't check my phone!", 'Turning the other cheek!'],
    taunt: ['Nothing to see in my van!', "Let's keep this between us!", 'Jesus had a temper too!'],
  },
  {
    id: 'streamer',
    name: 'Livestreamer',
    wear: { outfit: 'jogger', hat: 'cap', tops: [0xd23a3a, 0x2f7ad0, 0xf0a020], bottoms: [0x24262c] },
    swing: ['Chat, watch this!', 'Smash that like button!'],
    hurt: ["Chat, he's assaulting me!", 'Clip it! Clip it!'],
    taunt: ["We're live, officer!", 'Say hi to chat!', 'This is going viral!'],
  },
  {
    id: 'gymbro',
    name: 'Gym bro',
    sex: 'm',
    wear: { outfit: 'tank', build: 'stocky', tops: [0xd8d0b8, 0x30a060], bottoms: [0x5a5a60] },
    swing: ['Never skip arm day!', 'Lightweight, baby!'],
    hurt: ['My gains!', "Not the face, I've got a shoot!"],
    taunt: ['Do you even lift, officer?', "It's chest day!", 'Pre-workout kicking in!'],
  },
  {
    id: 'wedding',
    name: 'Drunk wedding guest',
    sex: 'm',
    wear: { outfit: 'suit', tops: [0x23262e, 0x2a3450], bottoms: [0x23262e, 0x2a3450] },
    swing: ['I object!', 'This is for the open bar!'],
    hurt: ['I gave a toast for this?!', "You're not invited!"],
    taunt: ['Speak now or forever hold your peace!', 'Somebody get the DJ!', "I'm the best man!"],
  },
  {
    id: 'grandma',
    name: 'Grandmother with a shotgun',
    sex: 'f',
    wear: { outfit: 'robe', glasses: true, build: 'slim', tops: [0xe8a0b8, 0x8a5a8a], bottoms: [0x5a5a60] },
    swing: ["I raised six kids, I'll raise you!", 'Get off my porch!'],
    hurt: ['My hip!', "I'm calling your mother!"],
    taunt: ['Back in my day we hit harder!', 'Eat your vegetables, pig!', "I've got cookies and a grudge!"],
  },
];

/** A hash roll in [0,1) that never touches the run's own dice. */
function hashRoll(seed: number, who: string): number {
  let h = (seed ^ 0x85ebca6b) >>> 0;
  for (let i = 0; i < who.length; i++) h = Math.imul(h ^ who.charCodeAt(i), 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489909) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** How often a call's suspect is one of the cast instead of an ordinary person. */
export const CAST_CHANCE = 0.4;

/**
 * Who someone is cast as this run, or null for an ordinary person. Horde slots `h<n>` always get a
 * type (in turn, so a wave is a mix); the main suspect sometimes does. Fresh each seed.
 */
export function castFor(seed: number, who: string): CastType | null {
  const m = /^h(\d+)$/.exec(who);
  if (m) return CAST[(Number(m[1]) + Math.floor(hashRoll(seed, 'horde') * CAST.length)) % CAST.length]!;
  if (who !== 'driver') return null;
  if (hashRoll(seed, 'cast?') >= CAST_CHANCE) return null;
  const t = CAST[Math.floor(hashRoll(seed, 'cast') * CAST.length)]!;
  // Every rolled suspect is a man with a man's own voice, so the grandmother only turns up in the horde.
  return t.sex === 'f' ? null : t;
}

/** A rolled look dressed as a cast type: clothes change, skin and hair stay as rolled. */
export function dressAs(look: Look, t: CastType, seed: number, who: string): Look {
  const r = hashRoll(seed, `wear:${who}`);
  const w = t.wear;
  const out: Look = {
    ...look,
    outfit: w.outfit,
    top: w.tops[Math.floor(r * w.tops.length)]!,
    bottom: w.bottoms[Math.floor(((r * 7) % 1) * w.bottoms.length)]!,
  };
  if (w.hat) out.hat = w.hat;
  else delete out.hat;
  if (w.build) out.build = w.build;
  if (w.glasses) out.glasses = true;
  if (t.sex) out.sex = t.sex;
  return out;
}

/** Every new cast line, for the next voice run. */
export const CAST_LINES: readonly string[] = CAST.flatMap((t) => [...t.swing, ...t.hurt, ...t.taunt]);
