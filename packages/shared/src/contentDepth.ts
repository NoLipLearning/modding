import type { Incident } from './schemas';

/**
 * How deep one call is, measured against the depth rules in the places-and-calls plan (stage 1):
 * at least 3 endings the review names differently, at least 2 twists, all four moods possible,
 * and no line said twice inside one call. Read off the call's data, so it is an estimate of what
 * can happen, not a record of play.
 */
export type CallDepth = {
  id: string;
  title: string;
  /** The call this one builds on (call generator), if any. */
  base?: string;
  site: string;
  when: string[];
  /** A story call for the case board. */
  isCase: boolean;
  twists: string[];
  endings: string[];
  /** Moods the suspect can turn up in: all four when rolled, one when the call pins it. */
  moods: string[];
  /** Lines this call says more than once. */
  repeats: string[];
  /** Every line text the call can say (dispatch, suspect, questions, bystanders). */
  lines: string[];
  /** Rules this call is under, in plain words. Empty when it meets the bar. */
  under: string[];
};

export const MOODS = ['calm', 'nervous', 'drunk', 'hostile'] as const;
/** Calls whose whole premise is the mood (a drunk call), so a pinned mood is the point, not a gap. */
const MOOD_IS_THE_CALL = new Set(['drunk-disorderly']);
export const DEPTH_BAR = { endings: 3, twists: 2, moods: MOODS.length } as const;

/** Every line text the call can say. Template lines ({first}) are kept as written. */
export function callLines(inc: Incident): string[] {
  const out: string[] = [];
  for (const d of inc.dispatch) out.push(d.text);
  for (const arr of Object.values(inc.lines ?? {})) if (arr) out.push(...arr);
  for (const c of inc.civilians ?? []) out.push(...(c.say ?? []));
  const s = inc.story;
  if (s) {
    for (const q of s.questions) out.push(...q.truth, ...(q.lie ?? []));
    for (const w of Object.values(s.witnesses ?? {})) out.push(...w);
  }
  return out;
}

/** The ending names the review can give this call. */
export function callEndings(inc: Incident): string[] {
  if (inc.case) return inc.case.endings.map((e) => e.name);
  const out = new Set<string>(['In custody']);
  const d = inc.roles.driver;
  const good = new Set(inc.grading?.goodEndings ?? []);
  const anyFlee = inc.intents.flee > 0 || (inc.roles.extras ?? []).some((e) => (e.intents?.flee ?? 0) > 0);
  const anyFight = inc.intents.fight > 0 || (inc.roles.extras ?? []).some((e) => (e.intents?.fight ?? 0) > 0);
  if (anyFlee) out.add('Suspect fled');
  if (anyFight && inc.reachItem.fight !== 'phone') out.add('Use of force');
  if (good.has('talked')) out.add('Talked down');
  // Someone who starts out needing help can end two ways the review names apart: aid given on
  // scene with E.M.S. on the way, or taken away by E.M.S.
  if (d.startsDown || d.slumped) out.add('Medical aid on scene').add('Taken to hospital');
  else if (good.has('aided') || good.has('ems')) out.add('Medical');
  if (good.has('warned')) out.add('Warning issued');
  if (good.has('ticketed')) out.add('Citation issued');
  return [...out];
}

export function callDepth(inc: Incident & { base?: string }): CallDepth {
  const lines = callLines(inc);
  const seen = new Map<string, number>();
  // A template line ({claim}) says something different each time, so only plain lines count.
  for (const l of lines) if (!l.includes('{')) seen.set(l, (seen.get(l) ?? 0) + 1);
  const repeats = [...seen].filter(([, n]) => n > 1).map(([l]) => l);
  const twists = (inc.twists ?? []).map((t) => t.id);
  const endings = callEndings(inc);
  const pinned = inc.roles.driver.temper;
  const moods = pinned ? [pinned] : [...MOODS];
  const under: string[] = [];
  if (endings.length < DEPTH_BAR.endings)
    under.push(`${endings.length} endings (needs ${DEPTH_BAR.endings})`);
  if (twists.length < DEPTH_BAR.twists) under.push(`${twists.length} twists (needs ${DEPTH_BAR.twists})`);
  // A story call sets its suspect's mood on purpose, so the mood rule is for ordinary calls (and
  // not for a call that is about the mood, or one with its own written conversation, which was
  // written for one person: there the choices and the scene's branches are what changes).
  if (!inc.case && !inc.scenes?.length && !MOOD_IS_THE_CALL.has(inc.id) && moods.length < DEPTH_BAR.moods)
    under.push(`mood pinned to ${moods.join(', ')}`);
  if (repeats.length) under.push(`${repeats.length} repeated line${repeats.length > 1 ? 's' : ''}`);
  return {
    id: inc.id,
    title: inc.title,
    base: inc.base,
    site: inc.site.kind,
    when: inc.when ? [...inc.when] : [],
    isCase: !!inc.case,
    twists,
    endings,
    moods,
    repeats,
    lines,
    under,
  };
}
