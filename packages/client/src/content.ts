import { buildCatalog, EquipmentSchema, RagdollStylesSchema, type Incident, type Level } from '@ci/shared';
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

/** The call with this id, or the first mission when the id is unknown (e.g. a stale setting). */
export function incidentById(id: string): Incident {
  return CATALOG.incidents.find((i) => i.id === id) ?? CATALOG.incidents[0]!;
}

/** A level by id. Recordings older than level ids all ran on route9. */
export function levelById(id: string | undefined): Level {
  const l = CATALOG.levels[id ?? 'route9'];
  if (!l) throw new Error(`unknown level "${id}"`);
  return l;
}
