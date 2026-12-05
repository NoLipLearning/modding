/**
 * The patrol car's radio station (plan S6): KPLD, "the station that's legally required to be on".
 * What it plays follows the shift clock and seed alone, so two officers in the same car (or two
 * players in co-op) hear the same song or ad at the same moment. Switching it on drops you into
 * whatever is playing; nothing is rolled.
 */

/** One block: this many seconds of a song, then an ad. */
export const RADIO_BLOCK_S = 60;
export const RADIO_SONG_S = 44;
/** The station's songs (files sfx/radio_<name>.m4a, made by tools/make-radio-music.py). */
export const RADIO_SONGS = ['lounge', 'oldies'] as const;
export type RadioSong = (typeof RADIO_SONGS)[number];

/** The ads, read by the narrator's voice. Fictional businesses only. */
export const RADIO_ADS: readonly (readonly string[])[] = [
  [
    "Honest Dale's Used Cars. Every car has a story, and Dale will not be telling it.",
    "No credit? No problem. No brakes? We'll talk. Honest Dale's, on Route 9.",
  ],
  [
    'The Alibi Inn. Wherever you were tonight, you were here with us.',
    'Two-for-one wings until close, and our bartender saw nothing. The Alibi Inn.',
  ],
  [
    'Arrested? Accused? Merely nearby? Call Gary Pruitt, Attorney at Law.',
    'Gary Pruitt. He went to a law school. One eight hundred, not guilty.',
  ],
  [
    'A message from the Maple Ridge Homeowners Association. Your lawn is too long. We have measured it.',
    'The HOA. Watching, so you can relax. Please do not relax on the lawn.',
  ],
  [
    'This is KPLD, the station that is legally required to be on in this vehicle.',
    'Proud sponsor of the Paid Leave PD. Drive safe, or at least drive away.',
  ],
];

/** Every ad line, for the voice listing. */
export const RADIO_AD_LINES: readonly string[] = RADIO_ADS.flat();

export type RadioNow =
  | { kind: 'song'; song: RadioSong; block: number; at: number }
  | { kind: 'ad'; ad: number; block: number; at: number };

/** What the station is playing `t` seconds into the shift: a song (and how far in) or an ad. */
export function radioAt(seed: number, t: number): RadioNow {
  const block = Math.floor(Math.max(0, t) / RADIO_BLOCK_S);
  const at = Math.max(0, t) - block * RADIO_BLOCK_S;
  const mix = Math.abs((seed * 31 + block * 17) | 0);
  if (at < RADIO_SONG_S) return { kind: 'song', song: RADIO_SONGS[mix % RADIO_SONGS.length]!, block, at };
  return { kind: 'ad', ad: mix % RADIO_ADS.length, block, at: at - RADIO_SONG_S };
}
