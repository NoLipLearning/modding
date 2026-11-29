import { IncidentSchema, type Incident } from './schemas';

/**
 * Beat sheets: the owner writes down a public incident video second by second in a plain
 * Markdown file (see docs/beat-sheet-template.md), and this turns it into a draft incident
 * template. Whatever the sheet can't say is filled with the usual defaults and listed in
 * `notes`; whatever is wrong is listed in `errors` (the incident schema's own checks included).
 */
export type BeatSheetResult = {
  /** The draft incident, as plain JSON (check `errors` before using it). */
  incident: Record<string, unknown>;
  /** Defaults that were filled in, and timeline rows that only became notes. */
  notes: string[];
  /** Problems to fix in the sheet. Empty when the draft is a valid incident. */
  errors: string[];
};

/** The objectives a sheet can name by keyword ("- contact: Make contact with the driver"). */
const STANDARD: Record<string, (text: string, arg?: string) => Record<string, unknown>> = {
  contact: (text) => ({
    id: 'contact',
    text,
    done: {
      any: [
        { event: 'cmd', where: { group: 'order' } },
        { event: 'cmd', where: { group: 'talk' } },
      ],
    },
  }),
  custody: (text) => ({
    id: 'custody',
    text,
    done: { event: 'cuffed' },
    failed: {
      any: [
        { event: 'escaped' },
        { event: 'down', where: { dead: true } },
        { event: 'bledOut' },
        { event: 'officerDown' },
      ],
    },
  }),
  search: (text) => ({
    id: 'search',
    text,
    optional: true,
    done: { event: 'search' },
    failed: {
      any: [{ event: 'escaped' }, { event: 'down', where: { dead: true } }, { event: 'officerDown' }],
    },
  }),
  clear: (text, arg) => ({
    id: 'clear',
    text,
    optional: true,
    done: { event: 'roomCleared', count: Number(arg ?? 1) },
    failed: { event: 'officerDown' },
  }),
  /** `victim kara`: get that bystander out, without hurting them. */
  victim: (text, arg) => ({
    id: `victim-${arg ?? ''}`,
    text,
    done: { event: 'civilianLeft', where: { id: arg } },
    failed: { event: 'civilianHit', where: { id: arg } },
  }),
  home: (text) => ({ id: 'home', text, done: { event: 'end' }, failed: { event: 'officerDown' } }),
};

const SUSPECT_LINES = new Set([
  'agit',
  'gunOut',
  'reach',
  'recording',
  'stall',
  'refuse',
  'yelled',
  'calmOk',
  'calmMeh',
  'explainOk',
  'explainNo',
]);

const yes = (v: string | undefined) => !!v && /^(yes|true|y)$/i.test(v.trim());
const unquote = (s: string) => s.trim().replace(/^["“](.*)["”]$/, '$1');

/** "6-11" or "6" → [6, 11] / [6, 6]. */
function range(v: string): [number, number] | null {
  const m = /^\s*(\d+(?:\.\d+)?)\s*(?:-\s*(\d+(?:\.\d+)?))?\s*$/.exec(v);
  if (!m) return null;
  const a = Number(m[1]);
  return [a, m[2] ? Number(m[2]) : a];
}

/** "fight 40, comply 35, flee 25" → odds that sum to 1. Percentages or fractions both work. */
function odds(v: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of v.matchAll(/([a-zA-Z]+)\s+(\d+(?:\.\d+)?)/g)) out[m[1]!] = Number(m[2]);
  const sum = Object.values(out).reduce((a, b) => a + b, 0);
  if (sum > 1.5) for (const k of Object.keys(out)) out[k] = out[k]! / 100;
  return out;
}

/** "m:ss", "1:05" or plain seconds → seconds. */
function seconds(v: string): number | null {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*s?\s*$/.exec(v);
  return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null;
}

/** Splits the sheet into its header (before the first `##`) and named sections. */
function sections(md: string): { head: string[]; parts: Map<string, string[]> } {
  const head: string[] = [];
  const parts = new Map<string, string[]>();
  let cur: string[] = head;
  for (const raw of md.split(/\r?\n/)) {
    const line = raw.trimEnd();
    const h = /^##\s+(.+)$/.exec(line);
    if (h) {
      cur = [];
      parts.set(h[1]!.trim().toLowerCase(), cur);
    } else cur.push(line);
  }
  return { head, parts };
}

const items = (lines: readonly string[] = []) =>
  lines.map((l) => /^\s*[-*]\s+(.+)$/.exec(l)?.[1]?.trim()).filter((x): x is string => !!x);

export function parseBeatSheet(md: string): BeatSheetResult {
  const notes: string[] = [];
  const errors: string[] = [];
  // Anything above a "---" line is the template's own instructions.
  const body = md.split(/^---\s*$/m);
  const { head, parts } = sections(body[body.length - 1]!);
  const title = head
    .map((l) => /^#\s+(.+)$/.exec(l)?.[1])
    .find(Boolean)
    ?.trim();
  const kv = new Map<string, string>();
  for (const l of head) {
    const m = /^([a-zA-Z][\w ]*?)\s*:\s*(.+)$/.exec(l);
    if (m) kv.set(m[1]!.trim().toLowerCase(), m[2]!.trim());
  }
  const need = (k: string) => {
    const v = kv.get(k);
    if (!v) errors.push(`missing "${k}:" line at the top`);
    return v ?? '';
  };
  if (!title) errors.push('missing the "# Title" line');

  const id = need('id');
  const exit = range(kv.get('suspect exits') ?? '0');
  const onFoot = kv.has('on foot') ? yes(kv.get('on foot')) : true;
  const driver: Record<string, unknown> = {
    exitAfter: exit ?? [0, 0],
    seat: kv.get('suspect start') ?? (onFoot ? 'suspectStart' : 'driverSeat'),
    label: kv.get('suspect') ?? 'Suspect',
  };
  if (onFoot) driver.onFoot = true;
  if (kv.has('flees to')) driver.fleeTo = kv.get('flees to');
  if (yes(kv.get('on sight'))) driver.onSight = true;
  if (kv.has('escape radio')) driver.escapeRadio = unquote(kv.get('escape radio')!);

  const intents = odds(kv.get('odds') ?? '');
  if (!kv.has('odds')) {
    notes.push('No "odds:" line: the suspect fights, complies or flees a third of the time each.');
    Object.assign(intents, { fight: 1 / 3, comply: 1 / 3, flee: 1 / 3 });
  }
  const total = ['fight', 'comply', 'flee'].reduce((a, k) => a + (intents[k] ?? NaN), 0);
  if (!(Math.abs(total - 1) < 1e-6)) errors.push('odds: give fight, comply and flee, adding up to 100');
  const weapon = (kv.get('weapon') ?? 'gun').toLowerCase();
  if (weapon !== 'gun' && weapon !== 'knife') errors.push(`weapon must be gun or knife, not "${weapon}"`);

  const twists = (kv.get('twists') ?? '')
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => {
      // "pullAway 30 fight flee" or "stall 25 all"
      const [tid, pct, ...who] = t.split(/\s+/);
      const all = !who.length || who.includes('all');
      return {
        id: tid,
        odds: Number(pct) > 1 ? Number(pct) / 100 : Number(pct),
        intents: all ? ['fight', 'comply', 'flee'] : who,
      };
    });

  const rows = items(parts.get('briefing')).map((l) => {
    const m = /^([^:]+):\s*(.+)$/.exec(l);
    if (!m) errors.push(`briefing line "${l}" needs a "Key: value" form`);
    return { k: m?.[1]?.trim() ?? l, v: m?.[2]?.trim() ?? '' };
  });

  // The timeline: | time | who | what |
  const dispatch: { at: number; text: string }[] = [];
  const triggers: Record<string, unknown>[] = [];
  const lines: Record<string, string[]> = {};
  const beats: Record<string, unknown>[] = [];
  for (const l of parts.get('timeline') ?? []) {
    const cells = l.split('|').map((c) => c.trim());
    if (cells.length < 4 || /^-+$/.test(cells[1] ?? '') || /^(t|time)$/i.test(cells[1] ?? '')) continue;
    const [, at, who, what] = cells as [string, string, string, string];
    const t = seconds(at);
    if (t === null) {
      errors.push(`timeline time "${at}" isn't seconds or m:ss`);
      continue;
    }
    const kind = who.toLowerCase();
    if (kind === 'dispatch') dispatch.push({ at: t, text: unquote(what) });
    else if (kind === 'radio')
      triggers.push({
        id: `radio-${Math.round(t)}`,
        when: { all: [{ after: t }, { not: { event: 'end' } }] },
        do: [{ radio: unquote(what) }],
      });
    else if (kind === 'reach')
      beats.push({
        id: 'reach',
        after: [Math.max(0, t - 2), t + 3],
        requires: { states: ['standing', 'hands_up'], maxCompliance: 70 },
      });
    else if (kind.startsWith('suspect')) {
      const moment = who.split(/\s+/)[1] ?? 'agit';
      if (!SUSPECT_LINES.has(moment))
        errors.push(`"${who}": the suspect's moments are ${[...SUSPECT_LINES].join(', ')}`);
      else (lines[moment] ??= []).push(unquote(what));
    } else notes.push(`${at} ${who}: ${what} (a note only; script it by hand if it should happen in game)`);
  }
  if (!dispatch.length) errors.push('the timeline needs at least one "dispatch" row');
  if (!beats.length) notes.push('No "reach" row: the suspect never reaches for anything on his own.');

  const civilians = items(parts.get('people')).map((l) => {
    // "kara | Kara | victimStart | hallExit | calm 35 freeze 35 panic 30 | freeze"
    const [cid, name, start, out, o, as] = l.split('|').map((x) => x.trim());
    if (!cid || !name || !start || !out || !o || !as) errors.push(`people line "${l}" needs six parts`);
    return { id: cid, name, start, exit: out, odds: odds(o ?? ''), asHappened: as };
  });

  const objectives = items(parts.get('objectives')).map((l) => {
    // "contact: Make contact with the driver" or "victim kara: Get Kara out"
    const m = /^(\w+)(?:\s+(\S+))?\s*:\s*(.+)$/.exec(l);
    const make = m && STANDARD[m[1]!];
    if (!make) {
      errors.push(`objective "${l}" must start with one of: ${Object.keys(STANDARD).join(', ')}`);
      return null;
    }
    return make(m[3]!.trim(), m[2]);
  });
  if (!objectives.length) notes.push('No objectives: the HUD shows none and the review grades none.');

  const grading = gradingFrom(items(parts.get('grading')), errors);

  const incident: Record<string, unknown> = {
    id,
    title: title ?? '',
    mission: Number(kv.get('mission') ?? 99),
    site: { kind: need('kind') },
    ...(kv.has('clock') ? { clock: kv.get('clock') } : {}),
    level: need('level'),
    briefing: { rows, caption: kv.get('caption') ?? title ?? '' },
    roles: { driver },
    intents,
    asHappened: { intent: kv.get('as happened') ?? 'fight', twists: [] },
    ...(twists.length ? { twists, maxTwists: Number(kv.get('max twists') ?? 1) } : {}),
    beats,
    reachItem: { fight: weapon, comply: 'phone', flee: 'phone' },
    dispatch,
    ...(Object.keys(lines).length ? { lines } : {}),
    ...(civilians.length ? { civilians } : {}),
    ...(objectives.length ? { objectives: objectives.filter(Boolean) } : {}),
    ...(triggers.length ? { triggers } : {}),
    ...(grading ? { grading } : {}),
    intro: unquote(kv.get('intro') ?? ''),
  };
  if (!kv.has('intro')) errors.push('missing "intro:" line (the incident video\'s opening narration)');
  if (!kv.has('mission')) notes.push('No "mission:" number: it sorts last on the menu (99).');
  if (!Object.keys(lines).length) notes.push("No suspect lines: he says the traffic stop's lines.");
  const parsed = IncidentSchema.safeParse(incident);
  if (!parsed.success)
    for (const i of parsed.error.issues) errors.push(`${i.path.join('.') || 'incident'}: ${i.message}`);
  return { incident, notes, errors: [...new Set(errors)] };
}

/**
 * The optional "## Grading" section: `skip: search, weapons`, `endings: cuffed, aided`,
 * `wording: explained = Explained why you were there`, `bonus: cmd id=ems | Called E.M.S. | 4`
 * (an event, an optional field=value, the review line, the points; `penalty:` works the same,
 * and `absent` after the event means "when it never happened").
 */
function gradingFrom(lines: string[], errors: string[]): Record<string, unknown> | undefined {
  const g: Record<string, unknown> = {};
  const list = (v: string) => v.split(/[\s,]+/).filter(Boolean);
  for (const l of lines) {
    const m = /^(skip|endings|wording|bonus|penalty)\s*:\s*(.+)$/.exec(l);
    if (!m) {
      errors.push(`grading line "${l}" must start with skip, endings, wording, bonus or penalty`);
      continue;
    }
    const [, key, val] = m as unknown as [string, string, string];
    if (key === 'skip')
      g.procedure = { ...(g.procedure as object), ...Object.fromEntries(list(val).map((k) => [k, false])) };
    else if (key === 'endings') g.goodEndings = list(val);
    else if (key === 'wording') {
      const w = /^(\w+)\s*=\s*(.+)$/.exec(val);
      if (w) g.wording = { ...(g.wording as object), [w[1]!]: w[2]!.trim() };
      else errors.push(`grading wording "${val}" needs "item = text"`);
    } else {
      const [what, text, pts] = val.split('|').map((x) => x.trim());
      const [event, ...rest] = list(what ?? '');
      const n = Number(pts);
      if (!event || !text || !Number.isFinite(n)) {
        errors.push(`grading ${key} "${val}" needs "event | text | points"`);
        continue;
      }
      const where = Object.fromEntries(
        rest.filter((r) => r.includes('=')).map((r) => r.split('=') as [string, string]),
      );
      g.extras ??= [] as unknown[];
      (g.extras as unknown[]).push({
        event,
        ...(Object.keys(where).length ? { where } : {}),
        ...(rest.includes('absent') ? { absent: true } : {}),
        text,
        pts: key === 'penalty' ? -Math.abs(n) : Math.abs(n),
      });
    }
  }
  return Object.keys(g).length ? g : undefined;
}

/** The draft as an incident, once it has no errors. */
export function incidentFromBeatSheet(md: string): Incident {
  const r = parseBeatSheet(md);
  if (r.errors.length) throw new Error(r.errors.join('\n'));
  return IncidentSchema.parse(r.incident);
}
