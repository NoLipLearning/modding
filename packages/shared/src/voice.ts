/** Who speaks a line; each has its own AI voice and its own folder of clips. */
export const VOICE_IDS = ['dispatch', 'officer', 'driver', 'civilian', 'narrator', 'medic'] as const;
export type VoiceId = (typeof VOICE_IDS)[number];

/** Lower case, punctuation gone, single spaces: "GET OUT!" and "Get out." are the same line. */
export const normalizeLine = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * The file name (without extension) of a spoken line: its first words, so a person can find it,
 * plus a short hash of the whole line so two lines never share a file.
 * E.g. "Show me your hands!" → "show-me-your-hands-1a2b3c".
 */
export function lineKey(text: string): string {
  const n = normalizeLine(text);
  let h = 2166136261;
  for (let i = 0; i < n.length; i++) h = Math.imul(h ^ n.charCodeAt(i), 16777619);
  const slug = n.split(' ').slice(0, 6).join('-').slice(0, 40).replace(/-+$/, '') || 'line';
  return `${slug}-${(h >>> 0).toString(16).padStart(8, '0').slice(0, 6)}`;
}

/** The file name of take `n` of a line said more than once in a scene: "now-1a2b3c-t2". The first is the line's own. */
export const takeKey = (key: string, n = 1): string => (n > 1 ? `${key}-t${n}` : key);

/**
 * How long a line with no recorded clip is taken to last: its words at a talking pace, plus a
 * breath. The sim schedules by this until the line is voiced and the length table has the real one.
 */
export function estimateLineSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return Math.round(Math.max(0.9, words / 2.7 + 0.35) * 100) / 100;
}
