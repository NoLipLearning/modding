import { describe, expect, test } from 'vitest';
import level from '../../../content/levels/route9.json';
import incident from '../../../content/incidents/traffic-stop.json';
import { IncidentSchema, LevelSchema } from '../src/index';

describe('content files', () => {
  test('route9 level parses and has the required points', () => {
    const parsed = LevelSchema.parse(level);
    for (const p of ['playerStart', 'driverSeat', 'driverStand', 'driverDoor']) {
      expect(parsed.points[p], p).toBeDefined();
    }
  });

  test('traffic-stop incident parses and intent odds sum to 1', () => {
    const parsed = IncidentSchema.parse(incident);
    const sum = parsed.intents.fight + parsed.intents.comply + parsed.intents.flee;
    expect(Math.abs(sum - 1)).toBeLessThan(1e-6);
    expect(parsed.asHappened.intent).toBe('fight');
  });

  test('a level missing playerStart is rejected', () => {
    const broken = JSON.parse(JSON.stringify(level)) as { points: Record<string, unknown> };
    delete broken.points.playerStart;
    expect(LevelSchema.safeParse(broken).success).toBe(false);
  });

  test('intent odds that do not sum to 1 are rejected', () => {
    const broken = JSON.parse(JSON.stringify(incident)) as { intents: { fight: number } };
    broken.intents.fight = 0.9;
    expect(IncidentSchema.safeParse(broken).success).toBe(false);
  });
});
