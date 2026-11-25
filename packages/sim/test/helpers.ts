import { IncidentSchema, LevelSchema } from '@ci/shared';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { createWorld, emptyInput, step, type PlayerInput, type World, type WorldOpts } from '../src/index';

export const level = LevelSchema.parse(levelJson);
export const incident = IncidentSchema.parse(incidentJson);

export function makeWorld(opts: Partial<WorldOpts> = {}): World {
  return createWorld(level, incident, { seed: 1, driverMode: 'comply', ...opts });
}

/** Advance `seconds` of sim time feeding the same input every tick. */
export function run(world: World, seconds: number, input: Partial<PlayerInput> = {}): void {
  const n = Math.round(seconds * 30);
  for (let i = 0; i < n; i++) step(world, { ...emptyInput(world), ...input });
}
