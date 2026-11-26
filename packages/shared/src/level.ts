import { LEVEL_VERSION, LevelSchema, type Level } from './schemas';

/**
 * Reads a level file of any known version and returns it at the current version.
 * Throws with the zod message if the file is invalid.
 */
export function loadLevel(raw: unknown): Level {
  const obj = { ...(raw as Record<string, unknown>) };
  // Version 0 (no `version` field) has the same shape; it just gains the tag.
  if (obj.version === undefined) obj.version = LEVEL_VERSION;
  return LevelSchema.parse(obj);
}

const round = (v: number) => {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? 0 : r;
};

/**
 * Writes a level the way every tool should: validated, keys in schema order, numbers rounded
 * to 6 decimals, one-space indent. Saving a loaded file gives the same text back, so an editor
 * can round-trip files without noisy diffs.
 */
export function saveLevel(level: Level): string {
  const clean = LevelSchema.parse({ ...level, version: LEVEL_VERSION });
  return `${JSON.stringify(clean, (_k, v: unknown) => (typeof v === 'number' ? round(v) : v), 1)}\n`;
}
