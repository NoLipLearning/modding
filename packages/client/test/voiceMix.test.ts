import { describe, expect, test } from 'vitest';
import { IncidentSchema, levelGeometry, loadLevel } from '@ci/shared';
import { createWorld } from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import {
  callsFirst,
  FAR,
  MUFFLED_CUTOFF,
  MUFFLED_GAIN,
  NEAR,
  OPEN_CUTOFF,
  proximityGain,
  teammateMix,
  walledOff,
} from '../src/net/voiceMix';

describe('co-op voice mix', () => {
  test('full volume up close, fading with distance, silent across the scene', () => {
    expect(proximityGain(0)).toBe(1);
    expect(proximityGain(NEAR)).toBe(1);
    expect(proximityGain(8)).toBeLessThan(1);
    expect(proximityGain(8)).toBeGreaterThan(proximityGain(15));
    expect(proximityGain(FAR)).toBe(0);
    expect(proximityGain(100)).toBe(0);
  });

  test('the radio reaches you at any distance while they hold the key', () => {
    expect(teammateMix({ dist: 200, radio: true, muted: false, alive: true })).toEqual({
      prox: 0,
      radio: 1,
      cutoff: OPEN_CUTOFF,
    });
    expect(teammateMix({ dist: 1, radio: false, muted: false, alive: true })).toEqual({
      prox: 1,
      radio: 0,
      cutoff: OPEN_CUTOFF,
    });
  });

  test('a muted or downed teammate is silent', () => {
    expect(teammateMix({ dist: 1, radio: true, muted: true, alive: true })).toMatchObject({
      prox: 0,
      radio: 0,
    });
    expect(teammateMix({ dist: 1, radio: true, muted: false, alive: false })).toMatchObject({
      prox: 0,
      radio: 0,
    });
  });

  test('exactly one of each pair places the call', () => {
    expect(callsFirst('p2', 'p10')).toBe(true);
    expect(callsFirst('p10', 'p2')).toBe(false);
    expect(callsFirst('p3', 'p3')).toBe(false);
  });

  test('through a wall a teammate is quieter and muffled, but the radio is not', () => {
    const open = teammateMix({ dist: 6, radio: true, muted: false, alive: true });
    const wall = teammateMix({ dist: 6, radio: true, muted: false, alive: true, walled: true });
    expect(wall.prox).toBeCloseTo(open.prox * MUFFLED_GAIN, 6);
    expect(wall.cutoff).toBe(MUFFLED_CUTOFF);
    expect(open.cutoff).toBe(OPEN_CUTOFF);
    expect(wall.radio).toBe(1);
  });

  test('a solid thing between two officers walls them off; open ground does not', () => {
    const w = createWorld(loadLevel(levelJson), IncidentSchema.parse(incidentJson), {
      seed: 1,
      driverMode: 'comply',
    });
    const tall = levelGeometry(w.level).colliders.find(
      (c) => c.center.y - c.half.y < 1.0 && c.center.y + c.half.y > 1.7 && c.half.z > 0.6,
    );
    expect(tall).toBeDefined();
    const c = tall!;
    const a = { pos: { x: c.center.x - c.half.x - 1, z: c.center.z } };
    const b = { pos: { x: c.center.x + c.half.x + 1, z: c.center.z } };
    expect(walledOff(w, a, b)).toBe(true);
    const side = { pos: { x: c.center.x - c.half.x - 1, z: c.center.z + 0.5 } };
    expect(walledOff(w, a, side)).toBe(false);
  });
});
