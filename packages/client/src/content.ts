import { IncidentSchema, LevelSchema } from '@ci/shared';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';

export const LEVEL = LevelSchema.parse(levelJson);
export const INCIDENT = IncidentSchema.parse(incidentJson);
