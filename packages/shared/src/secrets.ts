/**
 * Town secrets: the jokes hidden around the patrol map. Finding one changes nothing in play; it is
 * a line on the "Town secrets" list in the personnel file, kept per player like rank.
 *
 * `look` secrets count as found when you look straight at them from close by for a second; the
 * `do` ones need something done there and arrive in a later step (they are listed, not yet built).
 * Only built secrets count towards the total shown, so the list never asks for the impossible.
 */
export type TownSecret = {
  id: string;
  /** Number on the list (the town plan's numbering). */
  n: number;
  name: string;
  how: 'look' | 'do';
  /** Where to look (x, z on the patrol map) and from how far away (m). */
  at?: { x: number; z: number };
  r?: number;
  /** In the town now. */
  built: boolean;
};

const look = (n: number, id: string, name: string, x: number, z: number, r = 9): TownSecret => ({
  id,
  n,
  name,
  how: 'look',
  at: { x, z },
  r,
  built: true,
});
const later = (n: number, id: string, name: string, how: 'look' | 'do' = 'do'): TownSecret => ({
  id,
  n,
  name,
  how,
  built: false,
});

export const TOWN_SECRETS: readonly TownSecret[] = [
  look(1, 'ghost-sign', 'Ghost sign', 24.5, -89, 16),
  look(2, 'zero-days', 'Zero days', 20.2, -89),
  look(3, 'regret', 'Regret', 10.6, -10.8, 12),
  look(4, 'maybe-out', 'In and maybe out', 34.2, -73.5),
  later(5, 'ali-i-inn', 'Ali I Inn', 'look'),
  look(6, 'no-vacancy', 'No vacancy, some vacancy', 60.2, -43.5),
  later(7, 'still-for-lease', 'Still for lease', 'look'),
  look(8, 'the-pines', 'The pines', -64, -53),
  look(9, 'flamingo', 'Flamingo census', 66, 24),
  look(10, 'self-reported', 'Self-reported', 77.6, 36.2),
  look(11, 'budget-rip', 'Budget, RIP', 76.2, 80.5, 6),
  look(12, 'word-of-the-day', 'Word of the day', 62, 70, 12),
  look(13, 'water-tower', 'Water tower', -30, 100, 45),
  later(14, 'unit-14-was-here', 'Unit 14 was here', 'look'),
  later(15, 'eventually', 'Eventually', 'look'),
  look(16, 'reviews', 'Reviews', -9.5, 22, 7),
  look(17, 'free-cursed', 'Free, cursed', 68.1, -31.5),
  later(18, 'under-the-pier', 'Something under the pier', 'look'),
  later(19, 'bottle', 'Message in a bottle', 'look'),
  later(20, 'bell', 'Bell', 'look'),
  later(21, 'the-cat', 'The cat', 'look'),
  look(22, 'initials', 'Initials', -23.5, 30, 7),
  later(23, 'googly', 'Googly', 'look'),
  later(24, 'evidence-return', 'Evidence return'),
  later(25, 'chiefs-spot', "The Chief's spot"),
  later(26, 'open-for-you', 'Open for you'),
  later(27, 'crime-scene', 'Sir, this is a crime scene'),
  later(28, 'tube-man-down', 'Tube man down'),
  later(29, 'brownout', 'Brownout'),
  later(30, 'occupied', 'Occupied'),
  later(31, 'unit-13', 'Unit 13'),
  later(32, 'founders-rest', "Founder's rest"),
  later(33, 'train', 'Train'),
  later(34, 'paid-leave-unofficial', 'Paid leave, unofficial'),
  later(35, 'pet-the-cat', 'Pet the cat'),
  later(36, 'the-ducks', 'The ducks'),
];

/** How far off straight ahead (radians) a secret can be and still count as looked at. */
export const SECRET_LOOK_CONE = 0.32;
/** Seconds of looking that find it. */
export const SECRET_LOOK_TIME = 1;

/**
 * Which `look` secret (not in `found`) the camera at (x, z), facing the direction (dx, dz), is
 * looking straight at, if any.
 */
export function secretInView(
  x: number,
  z: number,
  dx: number,
  dz: number,
  found: ReadonlySet<string>,
): TownSecret | null {
  const len = Math.hypot(dx, dz) || 1;
  for (const s of TOWN_SECRETS) {
    if (!s.built || s.how !== 'look' || !s.at || found.has(s.id)) continue;
    const ox = s.at.x - x;
    const oz = s.at.z - z;
    const d = Math.hypot(ox, oz);
    if (d > (s.r ?? 9)) continue;
    // Standing on top of it counts; otherwise it has to be near the middle of the view.
    if (d < 1.5) return s;
    const cos = (ox * dx + oz * dz) / (d * len);
    if (cos >= Math.cos(SECRET_LOOK_CONE)) return s;
  }
  return null;
}
