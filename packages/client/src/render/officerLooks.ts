import type { HumanColors } from './humanView';

const BLUES = { top: 0x1b2234, bottom: 0x1b2234, vest: true, gloves: true };

/**
 * One officer for every seat in co-op, so friends can tell each other apart from across a street: another
 * build and outline first, then another face. The first is the officer from before. The second seat is also
 * Unit 14 when somebody alone calls for backup.
 */
export const OFFICER_LOOKS: readonly HumanColors[] = [
  { ...BLUES, skin: 0xc59374, hair: 0x2a2018 },
  { ...BLUES, skin: 0x5c3a26, hair: 0x14110f, build: 'heavy', hat: 'cap', hairdo: 'buzz' },
  { ...BLUES, skin: 0xe0b896, hair: 0xb8b4a8, build: 'slim', old: true, glasses: true, top: 0x5f7f9c },
  { ...BLUES, skin: 0xd1a07e, hair: 0x8a4a22, build: 'stocky', hairdo: 'curly' },
  { ...BLUES, skin: 0x8a5a3c, hair: 0x14110f, hat: 'beanie', top: 0x5f7f9c },
];

/** What the officer in seat `i` looks like (nobody's seat, a watcher's: the first). */
export const officerLook = (i: number): HumanColors =>
  OFFICER_LOOKS[Math.max(0, i) % OFFICER_LOOKS.length] ?? OFFICER_LOOKS[0]!;
