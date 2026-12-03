import {
  buildCatalog,
  EquipmentSchema,
  loadLevel,
  placeBuildings,
  decorateLevel,
  RagdollStylesSchema,
  type Incident,
  type Level,
} from '@ci/shared';
import { casesOf } from '@ci/sim';
import ragdollJson from '../../../content/physics/ragdoll.json';
import equipmentJson from '../../../content/equipment/default.json';

/** Every level and incident file in content/, bundled at build time and checked against each other. */
const levelFiles = import.meta.glob<unknown>('../../../content/levels/*.json', {
  eager: true,
  import: 'default',
});
const incidentFiles = import.meta.glob<unknown>('../../../content/incidents/*.json', {
  eager: true,
  import: 'default',
});

export const CATALOG = buildCatalog(Object.values(levelFiles), Object.values(incidentFiles));
export const RAGDOLL_STYLES = RagdollStylesSchema.parse(ragdollJson);
export const EQUIPMENT = EquipmentSchema.parse(equipmentJson);

/** The tutorial call (content/incidents/ride-along.json). It is kept off the call list and out of patrol shifts. */
export const RIDE_ALONG_ID = 'ride-along';
/** Every call a player can pick: the catalog without the tutorial and the case-board story calls. */
export const PLAY_INCIDENTS = CATALOG.incidents.filter((i) => !i.tutorial && !i.case);

/** The call with this id, or the first mission when the id is unknown (e.g. a stale setting). */
export function incidentById(id: string): Incident {
  return CATALOG.incidents.find((i) => i.id === id) ?? CATALOG.incidents[0]!;
}

/** Each level file as written, before other levels' buildings are placed in (what the editor edits). */
export const RAW_LEVELS: Record<string, Level> = Object.fromEntries(
  Object.values(levelFiles).map((f) => {
    const l = loadLevel(f);
    return [l.id, l];
  }),
);

/** A level being tried out from the editor, played in place of its file until cleared. */
let tryOut: Level | null = null;

/** Plays `raw` (an edited level file) in place of the level with its id; null goes back to the files. */
export function setTryOut(raw: Level | null): void {
  tryOut = raw ? decorateLevel(placeBuildings(raw, { ...RAW_LEVELS, [raw.id]: raw })) : null;
}

/** A level by id. Recordings older than level ids all ran on route9. */
export function levelById(id: string | undefined): Level {
  const key = id ?? 'route9';
  if (tryOut?.id === key) return tryOut;
  const l = CATALOG.levels[key];
  if (!l) throw new Error(`unknown level "${id}"`);
  return l;
}

/** The six story calls of the case board, in board order. */
export const CASE_INCIDENTS = casesOf(CATALOG.incidents);
