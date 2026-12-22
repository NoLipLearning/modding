import { z } from 'zod';
import { SceneSchema, CivilianSchema, type Incident } from './schemas';

/**
 * The call generator. A new kind of call doesn't need a whole incident file: it names an existing
 * call to build on (`base`) and gives only what is different, its premise. The base brings the
 * working parts (the place and its points, how the suspect moves, the beats, the objectives' checks)
 * and the situation brings the story (title, dispatch, briefing, the suspect's lines and story, who
 * else is there and what they say). Every run then rolls its own suspect, mood, ending and twists
 * from the seed, and a shared pool of walk-on bystanders turns up at random on any call.
 *
 * How a situation is laid over its base:
 * - plain objects are merged key by key (so `roles.driver.label` changes only the label);
 * - arrays are replaced whole (dispatch, twists, briefing rows), and so are `story`, `lines`,
 *   `commandText` and `radioText` (a premise's words never mix with the base call's) and any
 *   `odds`, `intents` or `look` (odds have to add up to 1 on their own);
 * - `civilians`, `objectives` and `triggers` may instead be given as `{ id: change }`, which changes
 *   the ones with that id (a partial object is merged in, `null` removes it, a new id is added);
 * - `null` anywhere removes that key (`"brawlWith": null` makes the bar call a call with no fight).
 *
 * Situation files live in content/incidents/ next to ordinary calls and are told apart by `base`.
 */

/** A new call made from an existing one: its id, the call it builds on, its mission number, and the changes. */
export const SituationSchema = z
  .object({
    id: z.string(),
    base: z.string(),
    mission: z.number().int().positive(),
  })
  .passthrough();
export type Situation = z.infer<typeof SituationSchema>;

/** A bystander who can turn up on any call: a civilian without a place (they come in where the call's others leave). */
export const WalkOnSchema = CivilianSchema.omit({ start: true, exit: true, twist: true }).extend({
  chance: z.number().min(0).max(1),
  gag: z.string(),
  /** Conversations they bring with them (see scene.ts), after the call's own. */
  scenes: z.array(SceneSchema).optional(),
});
export type WalkOn = z.infer<typeof WalkOnSchema>;
/** The file with the shared walk-ons (content/incidents/walk-ons.json). */
export const WalkOnPoolSchema = z.object({
  walkOns: z.array(WalkOnSchema).min(1),
  /** Calls too dangerous for a chat: people still wander in, but without their conversations. */
  tense: z.array(z.string()).optional(),
  /** Scenes that several calls share, such as what a man in cuffs asks about the cell. Named calls only. */
  arrests: z.array(z.object({ calls: z.array(z.string()).min(1), scene: SceneSchema }).strict()).optional(),
});
export type SharedScene = NonNullable<z.infer<typeof WalkOnPoolSchema>['arrests']>[number];

/** The call with the shared scenes written for it, after its own. */
export const withSharedScenes = (inc: Incident, shared: readonly SharedScene[]): Incident => {
  const add = shared.filter((x) => x.calls.includes(inc.id)).map((x) => clone(x.scene));
  return add.length ? { ...inc, scenes: [...(inc.scenes ?? []), ...add] } : inc;
};

/** Is this content file a situation (built on another call) rather than a whole call? */
export const isSituation = (raw: unknown): boolean =>
  !!raw && typeof raw === 'object' && typeof (raw as Record<string, unknown>).base === 'string';
/** Is this content file the shared walk-on pool? */
export const isWalkOnPool = (raw: unknown): boolean =>
  !!raw && typeof raw === 'object' && Array.isArray((raw as Record<string, unknown>).walkOns);

/** Keys whose arrays of `{ id }` can be changed one id at a time. */
const BY_ID = new Set(['civilians', 'objectives', 'triggers']);
/** Keys a situation replaces whole when it gives them (its own words, never mixed with the base's). */
const WHOLE = new Set(['story', 'lines', 'commandText', 'radioText']);
/** Keys replaced whole wherever they are: odds that must add up to 1, and looks. */
const WHOLE_ANYWHERE = new Set(['odds', 'intents', 'look']);
/** What a situation never takes from its base: the tutorial, the case file and its own id. */
const NOT_INHERITED = ['tutorial', 'case', 'endings', 'id', 'mission', 'from', 'scenes', 'real'];

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function merge(base: unknown, patch: unknown): unknown {
  if (patch === undefined) return clone(base);
  if (!isObj(patch) || !isObj(base)) return clone(patch);
  const out: Obj = clone(base);
  for (const [k, v] of Object.entries(patch)) {
    if (v === null) delete out[k];
    else out[k] = WHOLE_ANYWHERE.has(k) ? clone(v) : merge(out[k], v);
  }
  return out;
}

function mergeById(list: unknown, patch: unknown, where: string): unknown {
  if (!isObj(patch)) return clone(patch);
  const out = (Array.isArray(list) ? clone(list) : []) as Obj[];
  for (const [id, change] of Object.entries(patch)) {
    const i = out.findIndex((x) => x.id === id);
    if (change === null) {
      if (i < 0) throw new Error(`${where}: there is no "${id}" to remove`);
      out.splice(i, 1);
    } else if (i >= 0) out[i] = merge(out[i], change) as Obj;
    else out.push({ id, ...(change as Obj) });
  }
  return out;
}

/** The situation laid over its base, as plain JSON (parse it with IncidentSchema to check it). */
export function assembleSituation(base: Incident, situation: Situation): Obj {
  const out: Obj = clone(base) as unknown as Obj;
  for (const k of NOT_INHERITED) delete out[k];
  const { base: _b, ...changes } = situation as Obj;
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) delete out[k];
    else if (BY_ID.has(k)) out[k] = mergeById(out[k], v, `${situation.id}.${k}`);
    else if (WHOLE.has(k) || WHOLE_ANYWHERE.has(k)) out[k] = clone(v);
    else out[k] = merge(out[k], v);
  }
  out.id = situation.id;
  out.mission = situation.mission;
  out.from = base.from ?? base.id;
  return out;
}

/**
 * Adds the shared walk-ons to a call, listed last so the call's own people keep their rolls. They
 * come in at the exit of the call's first regular bystander; a call with nobody else there (a traffic
 * stop), the tutorial, or one that opts out with `walkOns: false` gets none.
 */
export function withWalkOns(inc: Incident, pool: readonly WalkOn[], tense: readonly string[] = []): Incident {
  if (inc.tutorial || inc.walkOns === false || !pool.length) return inc;
  const anchor = inc.civilians?.find((c) => c.chance === undefined && !c.twist)?.exit;
  if (!anchor) return inc;
  const ids = new Set(inc.civilians!.map((c) => c.id));
  const here = pool.filter((w) => !ids.has(w.id)).map((w) => clone(w));
  const add = here.map(({ scenes: _s, ...w }) => ({ ...w, start: anchor, exit: anchor }));
  const scenes = [
    ...(inc.scenes ?? []),
    ...(tense.includes(inc.id) ? [] : here.flatMap((w) => w.scenes ?? [])),
  ];
  return { ...inc, civilians: [...inc.civilians!, ...add], ...(scenes.length ? { scenes } : {}) };
}

/** The id an incident's call-specific code keys on: the call it was built from, or its own. */
export const callKey = (inc: Pick<Incident, 'id' | 'from'>): string => inc.from ?? inc.id;
