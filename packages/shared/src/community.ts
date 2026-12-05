/**
 * Community calls (plan D6): call files players drop into the desktop app's `calls` folder. Data only:
 * each file is JSON checked exactly like a built-in call, plus a few limits. A file that fails is
 * listed with a plain reason and skipped; it can never break the game. Community calls get ids of
 * their own (`community:<id>`) so they can't replace a built-in call, and the game keeps them out of
 * rank and the Daily.
 */
import { IncidentSchema, type Incident } from './schemas';
import { missingPoints, type Catalog } from './catalog';

/** Biggest call file read, and most files listed. */
export const CALL_FILE_MAX = 256 * 1024;
export const CALL_FILES_MAX = 50;
/** Community calls are numbered from here, after every built-in mission. */
export const COMMUNITY_MISSION_BASE = 9000;
export const COMMUNITY_PREFIX = 'community:';

export type CommunityCall =
  { file: string; ok: true; incident: Incident } | { file: string; ok: false; reason: string };

export const isCommunity = (id: string) => id.startsWith(COMMUNITY_PREFIX);

/** Checks one file's text against the catalog. `n` numbers it among the community calls. */
export function checkCallFile(file: string, text: string, catalog: Catalog, n = 0): CommunityCall {
  const bad = (reason: string): CommunityCall => ({ file, ok: false, reason });
  if (text.length > CALL_FILE_MAX) return bad('The file is too big (over 256 KB).');
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return bad(`It is not valid JSON: ${String((e as Error).message).slice(0, 120)}`);
  }
  const parsed = IncidentSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0]!;
    return bad(`"${i.path.join('.') || 'the file'}": ${i.message}`);
  }
  const inc = parsed.data;
  if (inc.tutorial) return bad('Community calls cannot be tutorials.');
  const level = catalog.levels[inc.level];
  if (!level) return bad(`It needs the place "${inc.level}", which the game doesn't have.`);
  if (level.sites?.length && !level.sites.some((s) => s.kinds.includes(inc.site.kind)))
    return bad(`The place "${inc.level}" has no site of kind "${inc.site.kind}".`);
  const missing = missingPoints(level, inc);
  if (missing.length) return bad(`It uses points the place doesn't have: ${missing.join(', ')}.`);
  const { case: _case, ...rest } = inc;
  return {
    file,
    ok: true,
    incident: {
      ...rest,
      id: `${COMMUNITY_PREFIX}${inc.id}`,
      mission: COMMUNITY_MISSION_BASE + n,
      title: inc.title.slice(0, 80),
    },
  };
}

/** Every file in the folder, checked; ids made unique; at most CALL_FILES_MAX. */
export function checkCallFiles(files: { file: string; text: string }[], catalog: Catalog): CommunityCall[] {
  const out: CommunityCall[] = [];
  const ids = new Set<string>();
  for (const f of files.slice(0, CALL_FILES_MAX)) {
    const c = checkCallFile(f.file, f.text, catalog, out.length + 1);
    if (c.ok && ids.has(c.incident.id)) {
      out.push({
        file: f.file,
        ok: false,
        reason: `Another file already has the id "${c.incident.id.slice(COMMUNITY_PREFIX.length)}".`,
      });
      continue;
    }
    if (c.ok) ids.add(c.incident.id);
    out.push(c);
  }
  return out;
}
