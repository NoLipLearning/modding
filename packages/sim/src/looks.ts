import { castFor, dressAs } from './cast';
import { WALK_ON_WARDROBE, WARDROBE, ownTop } from './wardrobe';
import {
  HAT_WORDS,
  OUTFIT_WORDS,
  type Build,
  type Hairdo,
  type Hat,
  type Incident,
  type Outfit,
  type Sex,
} from '@ci/shared';

/**
 * How a person looks: colours, plus (plan C8) a build, an outfit and the things that can come off.
 * The wear fields are optional: a look without them is a plain tee and jeans on an average build.
 */
export type Look = {
  skin: number;
  top: number;
  bottom: number;
  hair: number;
  outfit?: Outfit;
  build?: Build;
  hat?: Hat;
  glasses?: boolean;
  hairdo?: Hairdo;
  old?: boolean;
  barefoot?: boolean;
  /** Man or woman (Eric, Dec 20): body shape, voice and grunts. Missing reads as a man. */
  sex?: Sex;
};

/**
 * Skin tones, light to deep. The brown and deep end is listed more than once so Black and brown
 * people turn up often in every role (callers, victims, bystanders, suspects), not as a rarity.
 */
const SKINS = [
  0xf0c8a8, 0xe0b896, 0xd1a07e, 0xc59374, 0xa8775a, 0x9a6a4a, 0x8a5a3c, 0x7a4e34, 0x6e4630, 0x5c3a26,
  0x4f3222, 0x3d2618, 0x8a5a3c, 0x6e4630, 0x4f3222, 0x5c3a26,
];
const TOPS = [
  0x2d3138, 0x6b2a2a, 0x2f5d7a, 0x8a7a52, 0x3e5a36, 0x5a2a5a, 0xb8b4a8, 0x1c1c20, 0x8a3a2a, 0x2a4a6e,
  0xa08a3a, 0x4a4e56,
];
const BOTTOMS = [0x2b3552, 0x24262c, 0x3a3a44, 0x4a3d2c, 0x5a5a60, 0x1d2230, 0x3c4a5a];
const HAIRS = [0x14110f, 0x0f0c0a, 0x3b2618, 0x8a6a3a, 0x5a3a22, 0x9a9a96, 0x2a2018];

/** A small hash-based dice roller: looks never draw on the run's own dice, so nothing else changes. */
function dice(seed: number, salt: string): () => number {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619) >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often each build and outfit comes up (out of the sum). */
const BUILD_ODDS: readonly [Build, number][] = [
  ['average', 40],
  ['slim', 20],
  ['heavy', 25],
  ['stocky', 15],
];
const OUTFIT_ODDS: readonly [Outfit, number][] = [
  ['tee', 22],
  ['hoodie', 12],
  ['tank', 8],
  ['polo', 8],
  ['jogger', 7],
  ['cardigan', 6],
  ['hivis', 6],
  ['apron', 6],
  ['robe', 6],
  ['suit', 6],
  ['biker', 5],
  ['bartender', 4],
];
/** An outfit's own colours: [tops, bottoms] to pick from, or null to keep the rolled colours. */
const SCHEMES: Partial<Record<Outfit, [readonly number[], readonly number[]]>> = {
  bartender: [[0xe8e6e0], [0x18181c]],
  tank: [
    [0xd8d0b8, 0xe4e0d4],
    [0x2b3552, 0x5a5a60, 0x3c4a5a],
  ],
  jogger: [
    [0xd23a3a, 0x2f7ad0, 0x30a060, 0xf0a020],
    [0x24262c, 0x5a5a60],
  ],
  polo: [
    [0xa8d0e8, 0xf0c8d0, 0xe8e0b0, 0xffffff, 0x9ad0a0],
    [0xc8b48a, 0x2b3552],
  ],
  robe: [
    [0xe8a0b8, 0x7aa0d8, 0xe8e0d0, 0x8a5a8a],
    [0x1d2230, 0x5a5a60],
  ],
  suit: [
    [0x23262e, 0x2a3450, 0x3a3a40],
    [0x23262e, 0x2a3450, 0x3a3a40],
  ],
  cardigan: [
    [0x8a6a4a, 0x6a5a48, 0x9a8a6a, 0x5a3a3a],
    [0x4a3d2c, 0x5a5a60],
  ],
  biker: [
    [0x1c1c20, 0x2d3138],
    [0x2b3552, 0x1d2230],
  ],
};
/** The chance of each hat with an outfit (the rest: a cap now and then). */
const HAT_FOR: Partial<Record<Outfit, [Hat, number]>> = {
  jogger: ['cap', 0.5],
  polo: ['visor', 0.6],
  hivis: ['hardhat', 0.5],
  tank: ['cap', 0.35],
  hoodie: ['beanie', 0.25],
};

/** How many of the rolled bystanders, callers and walkers are women. */
export const WOMEN = 0.5;

/** A look rolled from the run's seed for one person (`who` tells them apart). */
export function rollLook(seed: number, who: string): Look {
  const r = dice(seed, who);
  const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]!;
  const look: Look = { skin: pick(SKINS), top: pick(TOPS), bottom: pick(BOTTOMS), hair: pick(HAIRS) };
  // Drawn after the colours, so the colours a seed gave before outfits existed stay the same.
  const odds = <T>(list: readonly [T, number][]) => {
    let x = r() * list.reduce((a, [, w]) => a + w, 0);
    for (const [v, w] of list) if ((x -= w) < 0) return v;
    return list[0]![0];
  };
  look.build = odds(BUILD_ODDS);
  look.outfit = odds(OUTFIT_ODDS);
  const scheme = SCHEMES[look.outfit];
  const top = pick(scheme?.[0] ?? [look.top]);
  const bottom = pick(scheme?.[1] ?? [look.bottom]);
  look.top = top;
  look.bottom = bottom;
  const [hat, chance] = HAT_FOR[look.outfit] ?? ['cap', 0.12];
  const roll = r();
  if (roll < chance) look.hat = hat;
  else if (roll > 0.97) look.hat = 'headlamp';
  const specs = look.outfit === 'suit' || look.outfit === 'cardigan' ? 0.45 : 0.2;
  if (r() < specs) look.glasses = true;
  // Drawn last, so every look a seed gave before men and women existed stays the same.
  look.sex = r() < WOMEN ? 'f' : 'm';
  return look;
}

/**
 * Passers-by, dressed by hand (Eric, Dec 25: "more variety that fits"). Rolled ones never got a hairdo, grey
 * hair or half the clothes, and two could come round the corner alike. Everyone on the street is somebody.
 */
// prettier-ignore
const STREET: Record<Sex, readonly Omit<Look, 'skin' | 'sex'>[]> = {
  f: [
    { outfit: 'quilted', top: 0xd0452f, bottom: 0x2b3552, hair: 0x9a9a96, hairdo: 'set', old: true, build: 'heavy' },
    { outfit: 'jogger', top: 0x2f9ad0, bottom: 0x24262c, hair: 0x3b2618, hairdo: 'bun', hat: 'visor', build: 'slim' },
    { outfit: 'cardigan', top: 0xd8b04a, bottom: 0x4a3d2c, hair: 0x14110f, hairdo: 'curly', glasses: true },
    { outfit: 'sweatshirt', top: 0xe88ab0, bottom: 0x3c4a5a, hair: 0x8a6a3a, hairdo: 'long' },
    { outfit: 'suit', top: 0x3a5a4a, bottom: 0x3a5a4a, hair: 0x2a2018, hairdo: 'bob', glasses: true },
    { outfit: 'workwear', top: 0xc87a30, bottom: 0x2d3138, hair: 0x5a3a22, hairdo: 'bun', build: 'stocky' },
    { outfit: 'tank', top: 0x7a4ab0, bottom: 0x5a5a60, hair: 0x0f0c0a, hairdo: 'curly', build: 'heavy' },
    { outfit: 'western', top: 0xb8433a, bottom: 0x2b3552, hair: 0xb8b4a8, hairdo: 'long', old: true },
  ],
  m: [
    { outfit: 'cardigan', top: 0x5a7a5a, bottom: 0x5a5a60, hair: 0xb8b4a8, hairdo: 'bald', old: true, glasses: true },
    { outfit: 'sweatshirt', top: 0xe07a2a, bottom: 0x24262c, hair: 0x14110f, hairdo: 'curly', build: 'heavy' },
    { outfit: 'western', top: 0x3f6fb5, bottom: 0x4a3d2c, hair: 0x8a6a3a, hairdo: 'crop', build: 'slim' },
    { outfit: 'workwear', top: 0x8a7a52, bottom: 0x2b3552, hair: 0x3b2618, hairdo: 'short', hat: 'hardhat', build: 'stocky' },
    { outfit: 'suit', top: 0x6a5a78, bottom: 0x6a5a78, hair: 0x2a2018, hairdo: 'crop', glasses: true },
    { outfit: 'hoodie', top: 0x2fa39a, bottom: 0x3a3a44, hair: 0x5a3a22, hairdo: 'long', hat: 'beanie', build: 'slim' },
    { outfit: 'quilted', top: 0xa03a3a, bottom: 0x4a4e56, hair: 0x9a9a96, hairdo: 'short', old: true, build: 'heavy' },
    { outfit: 'polo', top: 0xe8e0b0, bottom: 0xc8b48a, hair: 0x0f0c0a, hairdo: 'buzz', hat: 'visor' },
  ],
};

/** What passer-by number `n` wears: the next one along for a man or a woman, so nobody meets their double. */
export function streetLook(n: number): Look {
  const own = (i: number) => rollLook(i * 7919 + 13, 'walker');
  const { skin, sex = 'm' } = own(n);
  let before = 0;
  for (let i = 0; i < n; i++) if (own(i).sex === sex) before++;
  const list = STREET[sex];
  const look: Look = { ...list[before % list.length]!, skin, sex };
  // A crowd of more than sixteen: the second time round, in another top.
  if (before >= list.length) ownTop(look, [look.top, ...list.map((l) => l.top)]);
  return look;
}

/** The three at the roadworks (`WORKERS` in `roadwork.ts`): the same vest and hat, nothing else the same. */
const WORK: readonly Look[] = [
  { outfit: 'hivis', top: 0xf07a1c, bottom: 0x2b3552, skin: 0xc68a5c, hair: 0x1a120d, hairdo: 'buzz', hat: 'hardhat', build: 'stocky', sex: 'm' },
  { outfit: 'hivis', top: 0xc8e02a, bottom: 0x6a5a40, skin: 0xe8b48c, hair: 0x7a4a24, hairdo: 'bald', hat: 'beanie', build: 'slim', sex: 'm' },
  { outfit: 'hivis', top: 0xf07a1c, bottom: 0x4a4e48, skin: 0xe0a880, hair: 0x9a9a98, hairdo: 'short', hat: 'hardhat', glasses: true, sex: 'm' },
]; // prettier-ignore
export const workLook = (job: number): Look => ({ ...WORK[job % WORK.length]! });

/** How dispatch would describe a look's clothes ("hoodie, red cap"). */
export function describeWear(l: Look): string {
  const out = [OUTFIT_WORDS[l.outfit ?? 'tee']];
  if (l.hat) out.push(HAT_WORDS[l.hat]);
  if (l.glasses) out.push('glasses');
  return out.join(', ');
}

/** Light skin (the skinned character pack has a light and a dark texture). */
export const lightSkin = (l: Look): boolean => ((l.skin >> 16) & 0xff) > 0xb0;

/**
 * How everyone on a call looks this run: the content's own look where it sets one (a suspect the
 * dispatcher described, a named bystander), else rolled from the seed, so each run brings new faces.
 */
export function callLooks(
  incident: Incident,
  seed: number,
): { driver: Look; civilians: Look[]; extras: Look[] } {
  // A call that pins the suspect's colours but names no outfit is describing plain clothes:
  // keep the dispatcher honest and leave the outfit's add-ons off.
  const pinned = incident.roles.driver.look;
  const rolled = rollLook(seed, 'driver');
  if (pinned && (pinned.top !== undefined || pinned.bottom !== undefined) && !pinned.outfit)
    rolled.outfit = 'tee';
  // A call that names the hairdo wants it seen: a rolled cap would sink into it, all but the brim.
  if (pinned?.hairdo) delete rolled.hat;
  // The comic cast (plan 13): dress the suspect as one unless the call pins his clothes.
  const cast = castFor(seed, 'driver');
  // Every written call's suspect is a "he" (the dispatcher says "Male, forty-one"), so suspects are men
  // unless the call or their cast type says otherwise (the grandmother with a shotgun).
  rolled.sex = 'm';
  const driver = cast && !pinned ? dressAs(rolled, cast, seed, 'driver') : { ...rolled, ...pinned };
  // Dressed by hand (wardrobe.ts), and nobody may turn up in somebody else's top.
  const dressed = incident.real ? {} : (WARDROBE[incident.id] ?? {});
  /** Who gives way when two tops match: the later group changes. The suspect the call describes never does. */
  const groups: [fixed: Look[], written: Look[], rolled: Look[], walkOns: Look[]] = [[], [], [], []];
  const mine = (look: Look, wear: Partial<Look> | undefined, group: 0 | 1 | 2 | 3): Look => {
    const out = { ...look, ...wear };
    if (wear && look.hat && !wear.hat) delete out.hat;
    groups[group].push(out);
    return out;
  };
  const dressedDriver = mine(driver, undefined, pinned?.top !== undefined || (!!cast && !pinned) ? 0 : 2);
  const extras = (incident.roles.extras ?? []).map((x, i) =>
    mine(
      { ...(x.look ?? rollLook(seed, `extra:${i}`)), sex: x.look?.sex ?? 'm' },
      dressed[`extra${i + 1}`],
      x.look || dressed[`extra${i + 1}`] ? 1 : 2,
    ),
  );
  const civilians = (incident.civilians ?? []).map((c) => {
    // Horde slots copy one bystander's look; the cast dresses each one fresh.
    const t = castFor(seed, c.id);
    const own = rollLook(seed, `civ:${c.id}`);
    if (t) return mine(dressAs(own, t, seed, c.id), undefined, 0);
    // A written bystander keeps their clothes; one the call didn't name a sex for gets a rolled one.
    const sex = c.sex ?? c.look?.sex ?? own.sex;
    const wear = dressed[c.id] ?? (incident.real || c.look ? undefined : WALK_ON_WARDROBE[c.id]);
    return mine(
      c.look ? { ...c.look, sex } : { ...own, sex },
      wear,
      WALK_ON_WARDROBE[c.id] ? 3 : c.look || wear ? 1 : 2,
    );
  });
  if (!incident.real) {
    const worn = groups[0].map((l) => l.top);
    for (const l of [...groups[1], ...groups[2]]) {
      ownTop(l, worn);
      worn.push(l.top);
    }
    // Two walk-ons in one call are rare, so they only keep clear of the people who belong there.
    for (const l of groups[3]) ownTop(l, worn);
  }
  return { driver: dressedDriver, civilians, extras };
}

/**
 * The call's people and their looks in the order they stand in a picture of it: whoever is there first, as the
 * world has them, then the rest. A picture knows people only by their place in line, and most walk-ons don't
 * turn up: drawn in the order of the file, the stoner had the lawyer's body.
 */
export function inPictureOrder<D extends { id: string }, L>(
  defs: readonly D[] | undefined,
  looks: readonly L[],
  there: readonly { id: string }[] | undefined,
): { defs: D[]; looks: L[] } {
  const all = (defs ?? []).map((d, i) => ({ d, look: looks[i]! }));
  const first = (there ?? []).flatMap((c) => all.find((x) => x.d.id === c.id) ?? []);
  const line = [...first, ...all.filter((x) => !first.includes(x))];
  return { defs: line.map((x) => x.d), looks: line.map((x) => x.look) };
}
