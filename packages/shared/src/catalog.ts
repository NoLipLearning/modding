import { IncidentSchema, type Incident, type Level } from './schemas';
import { loadLevel, placeBuildings } from './level';
import { decorateLevel } from './decor';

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
  for (const raw of incidentFiles) {
    const inc = IncidentSchema.parse(raw);
    if (incidents.some((i) => i.id === inc.id)) throw new Error(`two incidents have the id "${inc.id}"`);
    if (incidents.some((i) => i.mission === inc.mission))
      throw new Error(`two incidents are mission ${inc.mission}`);
    const level = levels[inc.level];
    if (!level) throw new Error(`incident ${inc.id} needs level "${inc.level}", which doesn't exist`);
    if (level.sites?.length && !level.sites.some((s) => s.kinds.includes(inc.site.kind)))
      throw new Error(`level ${level.id} has no site of kind "${inc.site.kind}" for incident ${inc.id}`);
    incidents.push(inc);
  }
  incidents.sort((a, b) => a.mission - b.mission);
  return { levels, incidents };
}
