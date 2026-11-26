import { EquipmentSchema, IncidentSchema, LevelSchema, RagdollStylesSchema } from '@ci/shared';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import ragdollJson from '../../../content/physics/ragdoll.json';
import equipmentJson from '../../../content/equipment/default.json';

export const LEVEL = LevelSchema.parse(levelJson);
export const INCIDENT = IncidentSchema.parse(incidentJson);
export const RAGDOLL_STYLES = RagdollStylesSchema.parse(ragdollJson);
export const EQUIPMENT = EquipmentSchema.parse(equipmentJson);
