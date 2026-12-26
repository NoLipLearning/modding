import { IncidentSchema, type Condition, type Incident, type Level } from './schemas';
import {
  assembleSituation,
  isSituation,
  isWalkOnPool,
  SituationSchema,
  WalkOnPoolSchema,
  withWalkOns,
  type WalkOn,
} from './generator';
import { loadLevel, placeBuildings } from './level';
import { decorateLevel } from './decor';
import { dressSite, stagePeople } from './stageSite';
import type { Act } from './stage';

/** Every playable call and the levels they use, checked against each other. */
export type Catalog = {
  levels: Record<string, Level>;
  /** Sorted by mission number. */
  incidents: Incident[];
};

/**
 * Parses all level and incident files and checks the links between them: ids are unique, each
 * incident's level exists, and that level can host the call (a site of the incident's kind, or
 * no sites at all, in which case the level's own points are used). Throws on the first problem.
 */
export function buildCatalog(levelFiles: unknown[], incidentFiles: unknown[]): Catalog {
  const levels: Record<string, Level> = {};
  for (const raw of levelFiles) {
    const l = loadLevel(raw);
    if (levels[l.id]) throw new Error(`two levels have the id "${l.id}"`);
    levels[l.id] = l;
  }
  // Buildings placed from other levels are copied in once every file is known.
  const raw = { ...levels };
  for (const id of Object.keys(levels)) levels[id] = decorateLevel(placeBuildings(raw[id]!, raw));
  const incidents: Incident[] = [];
  const situations = [];
  const walkOns: WalkOn[] = [];
  const add = (inc: Incident) => {
    if (incidents.some((i) => i.id === inc.id)) throw new Error(`two incidents have the id "${inc.id}"`);
    if (incidents.some((i) => i.mission === inc.mission))
      throw new Error(`two incidents are mission ${inc.mission}`);
    const level = levels[inc.level];
    if (!level) throw new Error(`incident ${inc.id} needs level "${inc.level}", which doesn't exist`);
    if (level.sites?.length && !level.sites.some((s) => s.kinds.includes(inc.site.kind)))
      throw new Error(`level ${level.id} has no site of kind "${inc.site.kind}" for incident ${inc.id}`);
    const missing = missingPoints(level, inc);
    if (missing.length)
      throw new Error(`incident ${inc.id} uses points its places don't have: ${missing.join(', ')}`);
    checkStage(level, inc);
    incidents.push(inc);
  };
  for (const raw of incidentFiles) {
    if (isWalkOnPool(raw)) walkOns.push(...WalkOnPoolSchema.parse(raw).walkOns);
    else if (isSituation(raw)) situations.push(SituationSchema.parse(raw));
    else add(IncidentSchema.parse(raw));
  }
  // New calls built on other calls (the call generator); one may build on another.
  let left = situations;
  while (left.length) {
    const next = left.filter((s) => !incidents.some((i) => i.id === s.base));
    if (next.length === left.length)
      throw new Error(`call ${left[0]!.id} builds on "${left[0]!.base}", which doesn't exist`);
    for (const s of left.filter((x) => !next.includes(x))) {
      const parsed = IncidentSchema.safeParse(
        assembleSituation(
          incidents.find((i) => i.id === s.base)!,
          s,
        ),
      );
      if (!parsed.success)
        throw new Error(
          `call ${s.id}: ${parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
        );
      add(parsed.data);
    }
    left = next;
  }
  for (let i = 0; i < incidents.length; i++) incidents[i] = withWalkOns(incidents[i]!, walkOns);
  incidents.sort((a, b) => a.mission - b.mission);
  return { levels, incidents };
}

/** A call's stage must fit every place it can happen, and its acts must name people and pieces it has. */
function checkStage(level: Level, inc: Incident): void {
  const people = stagePeople(inc);
  // The call's own pieces, and those that are part of the place (a bank's vault).
  const pieces = new Set(
    [...(inc.stage?.pieces ?? []), ...level.props.filter((p) => p.kind === 'set')].flatMap((p) => p.id ?? []),
  );
  const wrong = (what: string) => new Error(`incident ${inc.id}: ${what}`);
  for (const who of Object.keys(inc.stage?.people ?? {}))
    if (!people.includes(who)) throw wrong(`its stage places "${who}", who isn't on the call`);
  const sites = (level.sites ?? []).filter((s) => s.kinds.includes(inc.site.kind));
  for (const s of sites) dressSite(level, s, inc);
  const target = (t: string) =>
    t === 'officer' ||
    people.includes(t) ||
    pieces.has(t) ||
    sites.every((s) => s.points?.[t] || level.points[t] || s.adds?.props?.some((p) => p.id === t));
  for (const [who, p] of Object.entries(inc.stage?.people ?? {}))
    if (p.to && !target(p.to)) throw wrong(`${who} faces "${p.to}", which isn't there`);
  const check = (where: string, steps: readonly object[]) => {
    for (const a of steps) {
      if ('place' in a) {
        const { place, look } = a as { place: Record<string, string>; look?: string };
        for (const [who, to] of Object.entries(place)) {
          if (who !== 'officer' && !people.includes(who)) throw wrong(`${where}: nobody is called "${who}"`);
          if (!target(to)) throw wrong(`${where}: there is no "${to}"`);
        }
        if (look && !target(look)) throw wrong(`${where}: there is no "${look}"`);
      }
      if (!('act' in a)) continue;
      const act = a.act as Act;
      if ('piece' in act) {
        if (!pieces.has(act.piece)) throw wrong(`${where} changes "${act.piece}", which isn't there`);
      } else if (!people.includes(act.who)) throw wrong(`${where}: nobody is called "${act.who}"`);
      else if (act.to && !target(act.to)) throw wrong(`${where}: there is no "${act.to}"`);
    }
  };
  for (const who of Object.keys(inc.pain ?? {}))
    if (!people.includes(who) && !(inc.personalities && who.startsWith('type:')))
      throw wrong(`pain lines for "${who}", who isn't there`);
  for (const t of inc.triggers ?? []) check(`trigger ${t.id}`, t.do);
  for (const s of inc.scenes ?? []) for (const n of s.nodes) check(`scene ${s.id}, part ${n.id}`, n.steps);
  const versions = (inc.story?.cast ?? []).map((c) => c.id);
  for (const v of [
    ...(inc.stage?.pieces ?? []).flatMap((p) => p.version ?? []),
    ...Object.values(inc.stage?.people ?? {}).flatMap((p) => Object.keys(p.versions ?? {})),
  ])
    if (!versions.includes(v)) throw wrong(`its stage needs version "${v}", which its story doesn't have`);
}

/** Every level point a call names (where people start, run to and leave by, and `near` checks). */
export function pointsUsed(inc: Incident): string[] {
  const out = new Set<string>();
  const r = inc.roles;
  for (const p of [r.driver.seat, r.driver.fleeTo, r.officer?.start]) if (p) out.add(p);
  for (const e of r.extras ?? []) for (const p of [e.start, e.fleeTo]) if (p) out.add(p);
  for (const c of inc.civilians ?? []) out.add(c.start).add(c.exit);
  const walk = (c: Condition | undefined): void => {
    if (!c) return;
    if ('near' in c) out.add(c.near);
    if ('all' in c) c.all.forEach(walk);
    if ('any' in c) c.any.forEach(walk);
    if ('not' in c) walk(c.not);
  };
  for (const o of inc.objectives ?? []) {
    walk(o.done);
    walk(o.failed);
  }
  for (const t of inc.triggers ?? []) walk(t.when);
  return [...out];
}

/** Points a call names that some place it can run at doesn't have (a site's own points, then the level's). */
export function missingPoints(level: Level, inc: Incident): string[] {
  const sites = (level.sites ?? []).filter((s) => s.kinds.includes(inc.site.kind));
  const places = sites.length ? sites.map((s) => s.points ?? {}) : [{}];
  // A piece of the call's own scene is a place too.
  const pieces = (inc.stage?.pieces ?? []).map((p) => p.id);
  return pointsUsed(inc)
    .filter((p) => !pieces.includes(p))
    .filter((p) => places.some((own) => !own[p] && !level.points[p]));
}
